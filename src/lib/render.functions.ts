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
};

const MAX_SCENES = 5; // ~40s cumulative is the model's practical ceiling

function scenePrompt(
  scene: { visual?: string | null; camera?: string | null; narration?: string | null },
  style: string,
  first: boolean,
) {
  const base = [
    scene.visual ?? "A cinematic establishing shot",
    `Camera: ${scene.camera ?? "slow push in"}.`,
    `Style: ${style}. Single continuous shot, no scene cuts.`,
    "No dialogue and no on-screen text. Ambient sound and light score only.",
    "Consider micro-detail, expression and timing.",
  ];
  if (!first) base.unshift("The scene continues, cutting to the next beat:");
  return base.join(" ");
}

/** Starts (or restarts) the continuous AI render for a create project. */
export const startFinalRender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        projectId: z.string().uuid(),
        quality: z.enum(["draft", "final"]).default("draft"),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { startVideoJob } = await import("./ai-providers.server");

    const { data: project } = await context.supabase
      .from("projects")
      .select("*")
      .eq("id", data.projectId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");
    if (project.kind !== "create") throw new Error("Only AI Video Maker projects can be rendered.");

    const { data: scenes } = await context.supabase
      .from("scenes")
      .select("*")
      .eq("project_id", data.projectId)
      .order("idx");
    const list = (scenes ?? []).slice(0, MAX_SCENES);
    if (!list.length) throw new Error("Generate the scenes first, then render.");

    const { data: running } = await context.supabase
      .from("jobs")
      .select("id")
      .eq("project_id", data.projectId)
      .eq("type", "FINAL_RENDER")
      .in("status", ["queued", "running"])
      .limit(1);
    if (running?.length) throw new Error("A render is already running for this video.");

    const style = project.style ?? "cinematic";
    const steps = list.map((s, i) => scenePrompt(s, style, i === 0));
    const seconds = list.map((s) => {
      const raw = Math.round(Number(s.end_s) - Number(s.start_s));
      return Math.max(4, Math.min(8, Number.isFinite(raw) && raw > 0 ? raw : 6));
    });
    const resolution = data.quality === "draft" ? "360p" : "720p";

    const { id, provider } = await startVideoJob({
      prompt: steps[0] as string,
      seconds: seconds[0] as number,
      resolution: resolution as "360p" | "720p",
      aspectRatio: (project.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16",
    });

    const { data: job, error } = await context.supabase
      .from("jobs")
      .insert({
        user_id: context.userId,
        project_id: data.projectId,
        type: "FINAL_RENDER",
        status: "running",
        provider: provider.model,
        progress: 5,
        result: { step: 0, steps, seconds, gateway_id: id, quality: data.quality, resolution },
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    return { jobId: job.id as string, totalSteps: steps.length, provider: provider.model };
  });

/** Advances the render one hop per call; returns the finished MP4 when done. */
export const pollFinalRender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ jobId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { getVideoJob, downloadVideo, startVideoExtension } = await import(
      "./ai-providers.server"
    );
    const { uploadMedia, signedUrl } = await import("./storage.server");

    const { data: job } = await context.supabase
      .from("jobs")
      .select("*")
      .eq("id", data.jobId)
      .maybeSingle();
    if (!job) throw new Error("Render not found");
    const result = (job.result ?? {}) as RenderResult;
    const steps = result.steps ?? [];
    const step = result.step ?? 0;
    const total = steps.length || 1;

    if (job.status === "completed") {
      return {
        status: "completed" as const,
        url: await signedUrl(result.video_path),
        step: total,
        total,
      };
    }
    if (job.status === "failed") {
      return { status: "failed" as const, error: job.error ?? "Render failed", step, total };
    }

    const remote = await getVideoJob(result.gateway_id as string);
    if (remote.status === "failed") {
      const message = remote.error?.message ?? "Render failed";
      await context.supabase.from("jobs").update({ status: "failed", error: message }).eq("id", job.id);
      return { status: "failed" as const, error: message, step, total };
    }
    if (remote.status !== "completed") {
      const progress = Math.round(((step + (remote.progress ?? 0) / 100) / total) * 100);
      await context.supabase.from("jobs").update({ progress }).eq("id", job.id);
      return { status: "running" as const, progress, step, total };
    }

    const bytes = await downloadVideo(result.gateway_id as string);
    const isLast = step + 1 >= total;

    if (isLast) {
      const path = await uploadMedia({
        userId: context.userId,
        path: `renders/${job.project_id}-${Date.now()}.mp4`,
        bytes,
        contentType: "video/mp4",
      });
      await context.supabase
        .from("projects")
        .update({ video_path: path, status: "Rendered" })
        .eq("id", job.project_id as string);
      await context.supabase.from("assets").insert({
        user_id: context.userId,
        project_id: job.project_id,
        kind: "video",
        name: "Final video",
        path,
        meta: { provider: job.provider, scenes: total, quality: result.quality },
      });
      await context.supabase
        .from("jobs")
        .update({
          status: "completed",
          progress: 100,
          result: { ...result, step: total, video_path: path },
        })
        .eq("id", job.id);
      return { status: "completed" as const, url: await signedUrl(path), step: total, total };
    }

    // Keep the merged intermediate so a failed hop can be resumed, then extend it.
    const mergedPath = await uploadMedia({
      userId: context.userId,
      path: `renders/${job.project_id}-part${step + 1}.mp4`,
      bytes,
      contentType: "video/mp4",
    });
    const nextSeconds = (result.seconds ?? [])[step + 1] ?? 6;
    const next = await startVideoExtension({
      videoBytes: bytes,
      prompt: steps[step + 1] as string,
      seconds: Math.max(3, Math.min(10, nextSeconds)),
      resolution: (result.resolution ?? "360p") as "360p" | "720p",
    });
    await context.supabase
      .from("jobs")
      .update({
        progress: Math.round(((step + 1) / total) * 100),
        result: { ...result, step: step + 1, gateway_id: next.id, merged_path: mergedPath },
      })
      .eq("id", job.id);

    return {
      status: "running" as const,
      progress: Math.round(((step + 1) / total) * 100),
      step: step + 1,
      total,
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
    const { signedUrl } = await import("./storage.server");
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
    return {
      job: job
        ? {
            id: job.id as string,
            status: job.status as string,
            progress: (job.progress ?? 0) as number,
            error: job.error as string | null,
            step: result.step ?? 0,
            total: (result.steps ?? []).length,
          }
        : null,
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
