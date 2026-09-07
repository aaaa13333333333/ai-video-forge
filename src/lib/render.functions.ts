/**
 * Final video rendering.
 *
 * Two real paths, both producing a playable, downloadable file:
 *
 * 1. AI render (server side): scene 1 is generated as an MP4, then each
 *    following scene is appended by extending the merged clip, so the finished
 *    job is ONE continuous MP4 covering the whole script. Progress is stored on
 *    a job row and advanced by browser polling, so no single request runs long.
 * 2. Exported render (browser side): the studio timeline / clipper cut is
 *    recorded in the browser (real footage + narration) and the resulting file
 *    is registered here through `attachRenderedVideo`.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

type RenderResult = {
  step?: number;
  steps?: string[];
  gateway_id?: string;
  quality?: string;
  seconds?: number[];
  merged_path?: string;
  video_path?: string;
  resolution?: string;
  batch?: string;
  attempts?: number;
  segments?: string[];
  seg_seconds?: number;
};

const QUALITY = z.enum(["draft", "hd", "full", "final"]).default("hd");

/** Starts (or restarts) the continuous AI render for a create project. */
export const startFinalRender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        projectId: z.string().uuid(),
        quality: QUALITY,
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { startRenderJob, hasActiveRender, resolutionFor } = await import("./render.server");

    if (await hasActiveRender(context.supabase, data.projectId)) {
      throw new Error("A render is already running for this video.");
    }
    const started = await startRenderJob({
      supabase: context.supabase,
      userId: context.userId,
      projectId: data.projectId,
      quality: data.quality,
    });
    return { ...started, resolution: resolutionFor(data.quality) };
  });

/** Advances the render one hop per call; returns the finished MP4 when done. */
export const pollFinalRender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ jobId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { advanceRenderJob } = await import("./render.server");

    const { data: job } = await context.supabase
      .from("jobs")
      .select("*")
      .eq("id", data.jobId)
      .maybeSingle();
    if (!job) throw new Error("Render not found");

    const outcome = await advanceRenderJob({
      supabase: context.supabase,
      userId: context.userId,
      job: job as never,
    });
    return {
      status: outcome.status,
      progress: outcome.progress,
      step: outcome.step,
      total: outcome.total,
      url: outcome.url ?? null,
      segments: outcome.segments ?? [],
      error: outcome.error,
    };
  });


/** Registers a file the browser recorded (studio export or a real clipper cut). */
export const attachRenderedVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        path: z.string().min(3),
        projectId: z.string().uuid().optional(),
        clipId: z.string().uuid().optional(),
        name: z.string().max(160).default("Exported video"),
        seconds: z.number().nonnegative().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { signedUrl } = await import("./storage.server");
    if (!data.path.startsWith(`${context.userId}/`)) throw new Error("Invalid file location.");

    if (data.clipId) {
      await context.supabase
        .from("clips")
        .update({ video_path: data.path })
        .eq("id", data.clipId)
        .eq("user_id", context.userId);
    }
    if (data.projectId && !data.clipId) {
      await context.supabase
        .from("projects")
        .update({ video_path: data.path, status: "Rendered" })
        .eq("id", data.projectId)
        .eq("user_id", context.userId);
    }

    await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: data.projectId ?? null,
      kind: "video",
      name: data.name,
      path: data.path,
      meta: { source: "browser-export", seconds: data.seconds ?? null },
    });

    return { path: data.path, url: await signedUrl(data.path) };
  });

/** Latest render state for a project, so the editor can resume polling. */
export const getRenderState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ projectId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { signedUrl, signedUrls } = await import("./storage.server");
    const { data: job } = await context.supabase
      .from("jobs")
      .select("*")
      .eq("project_id", data.projectId)
      .eq("type", "FINAL_RENDER")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: project } = await context.supabase
      .from("projects")
      .select("video_path")
      .eq("id", data.projectId)
      .maybeSingle();
    const result = (job?.result ?? {}) as RenderResult;
    const segmentPaths = result.segments ?? [];
    const segmentUrls = await signedUrls(segmentPaths);
    return {
      job: job
        ? {
            id: job.id as string,
            status: job.status as string,
            progress: (job.progress ?? 0) as number,
            error: job.error as string | null,
            step: result.step ?? 0,
            total: (result.steps ?? []).length,
            resolution: result.resolution ?? null,
            quality: result.quality ?? null,
          }
        : null,
      segments: segmentPaths.map((p) => ({ path: p, url: segmentUrls[p] ?? null })),
      url: await signedUrl(project?.video_path ?? null),
    };
  });


/**
 * Content Factory: queue a whole batch of videos for rendering at once.
 * Every video gets its own job row, so the queue survives reloads. The number
 * of renders actually talking to the provider at the same time is capped,
 * because the provider rate-limits concurrent video jobs.
 */
export const startBatchRender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        projectIds: z.array(z.string().uuid()).min(1).max(10),
        quality: z.enum(["draft", "final"]).default("draft"),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { queueRenderJob, hasActiveRender } = await import("./render.server");
    const batch = `batch-${Date.now()}`;
    const queued: string[] = [];
    const skipped: { projectId: string; reason: string }[] = [];

    for (const projectId of data.projectIds) {
      try {
        if (await hasActiveRender(context.supabase, projectId)) {
          skipped.push({ projectId, reason: "Already rendering" });
          continue;
        }
        await queueRenderJob({
          supabase: context.supabase,
          userId: context.userId,
          projectId,
          quality: data.quality,
          batch,
        });
        queued.push(projectId);
      } catch (e) {
        skipped.push({
          projectId,
          reason: e instanceof Error ? e.message : "Could not queue this video",
        });
      }
    }

    if (!queued.length && skipped.length) {
      throw new Error(skipped[0]?.reason ?? "Nothing could be queued");
    }
    return { batch, queued: queued.length, skipped };
  });

/**
 * Advances the whole batch by one hop: every running render moves forward in
 * parallel, and queued renders start as soon as a slot frees up.
 */
export const tickBatchRender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ batch: z.string().min(3).max(64) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { advanceRenderJob, activateQueuedJob, MAX_CONCURRENT_RENDERS } = await import(
      "./render.server"
    );
    const { signedUrl } = await import("./storage.server");

    const { data: jobs } = await context.supabase
      .from("jobs")
      .select("*")
      .eq("type", "FINAL_RENDER")
      .eq("user_id", context.userId)
      .eq("result->>batch", data.batch)
      .order("created_at");

    const list = jobs ?? [];
    const running = list.filter((j) => j.status === "running");
    const queued = list.filter((j) => j.status === "queued");

    // Move every in-flight render forward at the same time.
    await Promise.all(
      running.map((job) =>
        advanceRenderJob({
          supabase: context.supabase,
          userId: context.userId,
          job: job as never,
        }).catch(() => null),
      ),
    );

    // Then fill any free provider slots with queued renders.
    const { data: stillRunning } = await context.supabase
      .from("jobs")
      .select("id")
      .eq("type", "FINAL_RENDER")
      .eq("user_id", context.userId)
      .eq("result->>batch", data.batch)
      .eq("status", "running");
    const slots = Math.max(0, MAX_CONCURRENT_RENDERS - (stillRunning?.length ?? 0));
    if (slots > 0 && queued.length) {
      await Promise.all(
        queued.slice(0, slots).map((job) =>
          activateQueuedJob({ supabase: context.supabase, job: job as never }).catch(() => null),
        ),
      );
    }

    // Report the queue back to the UI.
    const { data: fresh } = await context.supabase
      .from("jobs")
      .select("*, projects(title, video_path)")
      .eq("type", "FINAL_RENDER")
      .eq("user_id", context.userId)
      .eq("result->>batch", data.batch)
      .order("created_at");

    const items = await Promise.all(
      (fresh ?? []).map(async (job) => {
        const result = (job.result ?? {}) as RenderResult;
        const project = job.projects as { title: string | null; video_path: string | null } | null;
        return {
          jobId: job.id as string,
          projectId: job.project_id as string,
          title: project?.title ?? "Untitled video",
          status: job.status as string,
          progress: (job.progress ?? 0) as number,
          step: result.step ?? 0,
          total: (result.steps ?? []).length,
          error: job.error as string | null,
          url: job.status === "completed" ? await signedUrl(project?.video_path ?? null) : null,
        };
      }),
    );

    const done = items.every((i) => i.status === "completed" || i.status === "failed");
    return { items, done };
  });

/** Latest batch queue for this user, so the factory page can resume after a reload. */
export const getRenderQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ batch: z.string().min(3).max(64).optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { signedUrl } = await import("./storage.server");
    let batch = data.batch ?? null;
    if (!batch) {
      const { data: latest } = await context.supabase
        .from("jobs")
        .select("result")
        .eq("type", "FINAL_RENDER")
        .eq("user_id", context.userId)
        .not("result->>batch", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      batch = ((latest?.result ?? {}) as RenderResult).batch ?? null;
    }
    if (!batch) return { batch: null, items: [], done: true };

    const { data: jobs } = await context.supabase
      .from("jobs")
      .select("*, projects(title, video_path)")
      .eq("type", "FINAL_RENDER")
      .eq("user_id", context.userId)
      .eq("result->>batch", batch)
      .order("created_at");

    const items = await Promise.all(
      (jobs ?? []).map(async (job) => {
        const result = (job.result ?? {}) as RenderResult;
        const project = job.projects as { title: string | null; video_path: string | null } | null;
        return {
          jobId: job.id as string,
          projectId: job.project_id as string,
          title: project?.title ?? "Untitled video",
          status: job.status as string,
          progress: (job.progress ?? 0) as number,
          step: result.step ?? 0,
          total: (result.steps ?? []).length,
          error: job.error as string | null,
          url: job.status === "completed" ? await signedUrl(project?.video_path ?? null) : null,
        };
      }),
    );
    return { batch, items, done: items.every((i) => i.status === "completed" || i.status === "failed") };
  });
