import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

type ClipperResult = {
  summary: string;
  language: string;
  is_podcast: boolean;
  speakers: string[];
  transcript: { start_s: number; end_s: number; speaker?: string; text: string }[];
  clips: {
    start_s: number;
    end_s: number;
    hook: string;
    title: string;
    description: string;
    reason: string;
    score: number;
    hashtags: string[];
    captions: { start_s: number; end_s: number; text: string; highlight?: string }[];
  }[];
};

const SYSTEM = [
  "You are the clip director of Mr Clipper. Watch the supplied video and return ONLY JSON.",
  'Keys: summary, language, is_podcast (boolean), speakers (array of labels such as "Speaker 1"),',
  "transcript (array of {start_s, end_s, speaker, text} covering the whole video in short segments),",
  "clips (array of the strongest standalone moments, 3 to 6 of them).",
  "Each clip: start_s and end_s (real seconds inside the source video, 15-60 seconds long),",
  "hook (a scroll-stopping opening line), title, description, reason (why this moment works),",
  "score (0-100 strength), hashtags (array of 6-10 strings starting with #),",
  "captions (array of {start_s, end_s, text, highlight}) where text is at most 6 words and highlight is the single most important word in that line.",
  "Timestamps must be accurate to the source video. Never claim a clip will go viral.",
].join(" ");

export const createClipperProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        title: z.string().min(1),
        sourceUrl: z.string().url().optional(),
        sourcePath: z.string().optional(),
        format: z.string().default("9:16 Vertical"),
        captionStyle: z.string().default("Mr Clipper Bold"),
        intent: z.string().default("Clip It"),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: project, error } = await context.supabase
      .from("projects")
      .insert({
        user_id: context.userId,
        kind: "clip",
        title: data.title,
        format: data.format,
        caption_style: data.captionStyle,
        source_url: data.sourceUrl ?? null,
        source_path: data.sourcePath ?? null,
        status: "Draft",
        meta: { intent: data.intent },
      })
      .select()
      .single();
    if (error || !project) throw new Error(error?.message ?? "Could not create the project");
    return { projectId: project.id as string };
  });

/** Points an existing clip project at a video file the user just uploaded from the browser. */
export const attachSourceFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), path: z.string().min(1) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    if (!data.path.startsWith(`${context.userId}/`)) throw new Error("That file is not yours.");
    const { error } = await context.supabase
      .from("projects")
      .update({ source_path: data.path })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Fetches a directly-downloadable video link (an .mp4/.mov/.webm file URL) into private
 * storage so the moments can be cut into downloadable Shorts.
 */
export const importSourceUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), url: z.string().url().optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { uploadMedia } = await import("./storage.server");

    const { data: project } = await context.supabase
      .from("projects")
      .select("id, source_url, source_path")
      .eq("id", data.id)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const target = data.url ?? project.source_url;
    if (!target) throw new Error("Add a video link first.");
    if (!/^https:\/\//i.test(target)) throw new Error("Only https links can be fetched.");
    if (/youtu\.be|youtube\.com|tiktok\.com|instagram\.com|facebook\.com/i.test(target)) {
      throw new Error(
        "Those pages can't be downloaded on your behalf. Save the video first, then upload the file.",
      );
    }

    const res = await fetch(target);
    if (!res.ok) throw new Error(`Could not fetch that link (${res.status}).`);
    const contentType = res.headers.get("content-type") ?? "";
    if (!/^video\//i.test(contentType)) {
      throw new Error("That link is a web page, not a video file. Upload the video file instead.");
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.byteLength) throw new Error("That link returned an empty file.");
    if (bytes.byteLength > 200 * 1024 * 1024) {
      throw new Error("That video is larger than 200 MB — upload the file instead.");
    }

    const ext = contentType.includes("webm")
      ? "webm"
      : contentType.includes("quicktime")
        ? "mov"
        : "mp4";
    const path = await uploadMedia({
      userId: context.userId,
      path: `sources/${data.id}-${Date.now()}.${ext}`,
      bytes,
      contentType,
    });
    await context.supabase.from("projects").update({ source_path: path }).eq("id", data.id);
    return { path };
  });

export const analyzeSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { generateJson } = await import("./ai-providers.server");
    const { signedUrl } = await import("./storage.server");

    const { data: project } = await context.supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const mediaUrl = project.source_path
      ? await signedUrl(project.source_path, 3600)
      : project.source_url;
    if (!mediaUrl) throw new Error("Add a video file or link first.");

    const { data: job } = await context.supabase
      .from("jobs")
      .insert({
        user_id: context.userId,
        project_id: project.id,
        type: "VIDEO_ANALYSIS",
        status: "running",
        progress: 10,
      })
      .select()
      .single();

    try {
      const { data: result, provider } = await generateJson<ClipperResult>({
        capability: "analysis",
        system: SYSTEM,
        content: [
          {
            type: "text",
            text: `Find the best short-form moments in this video. Target format: ${project.format}. Caption style: ${project.caption_style ?? "Mr Clipper Bold"}.`,
          },
          { type: "video_url", video_url: { url: mediaUrl } },
        ],
      });

      await context.supabase.from("clips").delete().eq("project_id", project.id);
      const clips = (result.clips ?? []).slice(0, 8);
      if (clips.length) {
        await context.supabase.from("clips").insert(
          clips.map((c, idx) => ({
            user_id: context.userId,
            project_id: project.id,
            idx,
            start_s: Number(c.start_s) || 0,
            end_s: Number(c.end_s) || 0,
            hook: c.hook ?? "",
            title: c.title ?? "",
            description: c.description ?? "",
            reason: c.reason ?? "",
            score: Math.round(Number(c.score) || 0),
            hashtags: c.hashtags ?? [],
            captions: c.captions ?? [],
          })),
        );
      }

      await context.supabase
        .from("projects")
        .update({
          status: "Generated",
          meta: {
            ...((project.meta as Record<string, unknown>) ?? {}),
            summary: result.summary ?? "",
            language: result.language ?? "",
            is_podcast: !!result.is_podcast,
            speakers: result.speakers ?? [],
            transcript: (result.transcript ?? []).slice(0, 400),
            provider: provider.model,
          },
        })
        .eq("id", project.id);

      await context.supabase.from("assets").insert({
        user_id: context.userId,
        project_id: project.id,
        kind: "script",
        name: `${project.title} — transcript`,
        content: (result.transcript ?? [])
          .map((t) => `[${Math.round(t.start_s)}s] ${t.speaker ? `${t.speaker}: ` : ""}${t.text}`)
          .join("\n"),
        tags: ["transcript"],
      });

      if (job) {
        await context.supabase
          .from("jobs")
          .update({ status: "completed", progress: 100, provider: provider.model })
          .eq("id", job.id);
      }

      return { clips: clips.length, isPodcast: !!result.is_podcast };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Analysis failed";
      if (job) {
        await context.supabase
          .from("jobs")
          .update({ status: "failed", error: message })
          .eq("id", job.id);
      }
      throw new Error(message);
    }
  });

export const generateClipThumbnail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ clipId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { generateImage } = await import("./ai-providers.server");
    const { uploadMedia, signedUrl } = await import("./storage.server");

    const { data: clip } = await context.supabase
      .from("clips")
      .select("*")
      .eq("id", data.clipId)
      .maybeSingle();
    if (!clip) throw new Error("Clip not found");

    const { bytes, contentType, provider } = await generateImage({
      prompt: `Vertical 9:16 thumbnail concept for a short video titled "${clip.title}". Subject matter: ${clip.description ?? clip.hook}. Bold lighting, high contrast, room for a headline, no text, no watermark.`,
      draft: true,
    });
    const path = await uploadMedia({
      userId: context.userId,
      path: `thumbnails/clip-${clip.id}-${Date.now()}.png`,
      bytes,
      contentType,
    });
    await context.supabase.from("clips").update({ thumbnail_path: path }).eq("id", clip.id);
    await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: clip.project_id,
      kind: "thumbnail",
      name: `${clip.title || "Clip"} — thumbnail`,
      path,
      meta: { provider: provider.model },
    });
    return { url: await signedUrl(path) };
  });
