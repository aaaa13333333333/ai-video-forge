import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PROJECT = z.object({ projectId: z.string().uuid() });

function flatHashtags(meta: unknown): string[] {
  const tags = (meta as { hashtags?: Record<string, string[]> } | null)?.hashtags ?? {};
  const all = Object.values(tags).flat();
  return Array.from(new Set(all.filter((t) => typeof t === "string" && t.trim()))).slice(0, 12);
}

function safeOrigin(origin: string) {
  const url = new URL(origin);
  if (url.protocol !== "https:" && url.hostname !== "localhost") {
    throw new Error("Publishing needs a secure address.");
  }
  return url.origin;
}

/**
 * Everything the publish panel needs: the finished video, thumbnail, and the
 * caption, title, description and hashtags already written for this video.
 */
export const getPublishPack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { projectId: string; clipId?: string }) =>
    PROJECT.extend({ clipId: z.string().uuid().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.projectId)
      .maybeSingle();
    if (error || !project) throw new Error("That video could not be found.");

    const { data: clips } = await supabase
      .from("clips")
      .select("id, idx, title, description, hashtags, hook, video_path, thumbnail_path")
      .eq("project_id", data.projectId)
      .order("idx");

    const clip = data.clipId ? (clips ?? []).find((c) => c.id === data.clipId) : null;

    const meta = project.meta as {
      titles?: string[];
      descriptions?: Record<string, string>;
    } | null;
    const title = clip?.title || meta?.titles?.[0] || project.title;
    const description =
      clip?.description || meta?.descriptions?.["tiktok"] || project.hook || project.script || "";
    const hashtags = clip?.hashtags?.length ? clip.hashtags : flatHashtags(project.meta);
    const videoPath = clip?.video_path ?? project.video_path;
    const thumbPath = clip?.thumbnail_path ?? null;

    const { signedUrl } = await import("./storage.server");
    const { tiktokConfigured } = await import("./publish.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account } = await supabaseAdmin
      .from("social_accounts")
      .select("username, created_at")
      .eq("user_id", userId)
      .eq("provider", "tiktok")
      .maybeSingle();

    const { data: history } = await supabase
      .from("publish_posts")
      .select("id, platform, status, url, created_at, error, external_id")
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false })
      .limit(10);

    const caption = [clip?.hook || project.hook || title, hashtags.join(" ")]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 2200);

    return {
      title,
      description,
      hashtags,
      caption,
      videoUrl: await signedUrl(videoPath, 7200),
      thumbnailUrl: await signedUrl(thumbPath, 7200),
      hasVideo: !!videoPath,
      clips: (clips ?? []).map((c) => ({
        id: c.id,
        label: c.title || `Short ${c.idx + 1}`,
        hasVideo: !!c.video_path,
      })),
      tiktok: {
        available: tiktokConfigured(),
        connected: !!account,
        username: account?.username ?? null,
      },
      history: history ?? [],
    };
  });

/** Starts connecting the signed-in person's own TikTok account. */
export const startTikTokConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { origin: string; projectId?: string }) =>
    z.object({ origin: z.string().url(), projectId: z.string().uuid().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const origin = safeOrigin(data.origin);
    const { tiktokAuthUrl } = await import("./publish.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const { error } = await supabaseAdmin.from("oauth_states").insert({
      state,
      user_id: context.userId,
      provider: "tiktok",
      project_id: data.projectId ?? null,
    });
    if (error) throw new Error(error.message);
    return {
      url: tiktokAuthUrl({ redirectUri: `${origin}/api/public/tiktok/callback`, state }),
    };
  });

export const disconnectTikTok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("social_accounts")
      .delete()
      .eq("user_id", context.userId)
      .eq("provider", "tiktok");
    return { connected: false };
  });

/** Uploads the finished video to the person's own TikTok account. */
export const publishTikTok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { projectId: string; clipId?: string; caption: string; privacy?: string }) =>
      PROJECT.extend({
        clipId: z.string().uuid().optional(),
        caption: z.string().min(1).max(2200),
        privacy: z.string().max(40).optional(),
      }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project } = await supabase
      .from("projects")
      .select("id, video_path")
      .eq("id", data.projectId)
      .maybeSingle();
    if (!project) throw new Error("That video could not be found.");

    let videoPath = project.video_path;
    if (data.clipId) {
      const { data: clip } = await supabase
        .from("clips")
        .select("video_path")
        .eq("id", data.clipId)
        .maybeSingle();
      videoPath = clip?.video_path ?? null;
    }
    if (!videoPath) throw new Error("Export the finished video first, then publish it.");

    const { downloadMedia } = await import("./storage.server");
    const { publishToTikTok, tiktokCreatorInfo } = await import("./publish.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let mode: "direct" | "draft" = "draft";
    let privacy = data.privacy;
    try {
      const info = await tiktokCreatorInfo(userId);
      const options = info.privacy_level_options ?? [];
      if (options.length) {
        mode = "direct";
        privacy = privacy && options.includes(privacy) ? privacy : options[0];
      }
    } catch (err) {
      console.error("TikTok creator info unavailable, sending as a draft instead:", err);
    }

    const { data: row, error: rowError } = await supabaseAdmin
      .from("publish_posts")
      .insert({
        user_id: userId,
        project_id: data.projectId,
        clip_id: data.clipId ?? null,
        platform: "tiktok",
        status: "uploading",
        caption: data.caption,
      })
      .select()
      .single();
    if (rowError || !row) throw new Error(rowError?.message ?? "Could not start publishing.");

    try {
      const bytes = await downloadMedia(videoPath);
      const { publishId } = await publishToTikTok({
        userId,
        bytes,
        caption: data.caption,
        privacy,
        mode,
      });
      await supabaseAdmin
        .from("publish_posts")
        .update({
          status: mode === "direct" ? "processing" : "sent_to_drafts",
          external_id: publishId,
        })
        .eq("id", row.id);
      return { postId: row.id, publishId, mode };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await supabaseAdmin
        .from("publish_posts")
        .update({ status: "failed", error: message })
        .eq("id", row.id);
      throw new Error(message);
    }
  });

/** Checks how a TikTok upload is doing. */
export const checkTikTokStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { postId: string }) =>
    z.object({ postId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("publish_posts")
      .select("*")
      .eq("id", data.postId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!row?.external_id) throw new Error("That publish could not be found.");

    const { tiktokPublishStatus } = await import("./publish.server");
    const result = await tiktokPublishStatus({
      userId: context.userId,
      publishId: row.external_id,
    });
    const postId = result.publicaly_available_post_id?.[0];
    const status =
      result.status === "PUBLISH_COMPLETE"
        ? "published"
        : result.status === "FAILED"
          ? "failed"
          : (row.status as string);
    const url = postId ? `https://www.tiktok.com/video/${postId}` : row.url;
    await supabaseAdmin
      .from("publish_posts")
      .update({ status, url, error: result.fail_reason ?? null })
      .eq("id", row.id);
    return { status, url, raw: result.status ?? null };
  });
