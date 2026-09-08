import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/** Seven days: long enough that a video keeps playing without new links. */
export const MEDIA_URL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Hands back long-lived playback links for files the signed-in user owns.
 * The browser caches these, so an already-watched video starts instantly
 * instead of being fetched and re-signed on every visit.
 */
export const signMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ paths: z.array(z.string().min(1)).max(60) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { signedUrls } = await import("./storage.server");
    // Only ever sign files inside the caller's own folder.
    const mine = data.paths.filter((p) => p.startsWith(`${context.userId}/`));
    const urls = await signedUrls(mine, MEDIA_URL_SECONDS);
    return { urls, expiresIn: MEDIA_URL_SECONDS };
  });

/** Every finished video and Short the user can open in the video studio. */
export const listStudioMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { signedUrls } = await import("./storage.server");
    const [projects, clips] = await Promise.all([
      context.supabase
        .from("projects")
        .select("id, title, video_path, created_at")
        .not("video_path", "is", null)
        .order("created_at", { ascending: false })
        .limit(60),
      context.supabase
        .from("clips")
        .select("id, title, hook, video_path, project_id, created_at")
        .not("video_path", "is", null)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    const items = [
      ...(projects.data ?? []).map((p) => ({
        id: `project-${p.id}`,
        projectId: p.id as string,
        kind: "video" as const,
        title: (p.title as string) ?? "Untitled video",
        path: p.video_path as string,
      })),
      ...(clips.data ?? []).map((c) => ({
        id: `clip-${c.id}`,
        projectId: (c.project_id as string) ?? null,
        kind: "short" as const,
        title: (c.title as string) ?? (c.hook as string) ?? "Short",
        path: c.video_path as string,
      })),
    ];

    const urls = await signedUrls(
      items.map((i) => i.path),
      MEDIA_URL_SECONDS,
    );
    return { items, urls };
  });
