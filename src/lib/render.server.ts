/**
 * Shared render engine used by the single-project renderer and by the
 * Content Factory batch queue.
 *
 * A render is a job row that advances one hop per call, so nothing runs long
 * inside a single request. Several renders can be in flight at once, but the
 * number actually talking to the video provider is capped, because the provider
 * rate-limits concurrent video jobs per project.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Db = SupabaseClient<Database>;

export type RenderResult = {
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

export const MAX_SCENES = 5; // ~40s cumulative is the model's practical ceiling
export const MAX_CONCURRENT_RENDERS = 3; // provider caps concurrent video jobs

export function scenePrompt(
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

/** Builds the per-scene prompt/duration plan for a create project. */
export async function buildRenderPlan({
  supabase,
  projectId,
  quality,
}: {
  supabase: Db;
  projectId: string;
  quality: "draft" | "final";
}) {
  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) throw new Error("Project not found");
  if (project.kind !== "create") throw new Error("Only AI Video Maker projects can be rendered.");

  const { data: scenes } = await supabase
    .from("scenes")
    .select("*")
    .eq("project_id", projectId)
    .order("idx");
  const list = (scenes ?? []).slice(0, MAX_SCENES);
  if (!list.length) throw new Error("Generate the scenes first, then render.");

  const style = project.style ?? "cinematic";
  return {
    title: project.title as string | null,
    aspectRatio: ((project.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16") as
      | "16:9"
      | "9:16",
    resolution: (quality === "draft" ? "360p" : "720p") as "360p" | "720p",
    steps: list.map((s, i) => scenePrompt(s, style, i === 0)),
    seconds: list.map((s) => {
      const raw = Math.round(Number(s.end_s) - Number(s.start_s));
      return Math.max(4, Math.min(8, Number.isFinite(raw) && raw > 0 ? raw : 6));
    }),
  };
}

export async function hasActiveRender(supabase: Db, projectId: string) {
  const { data } = await supabase
    .from("jobs")
    .select("id")
    .eq("project_id", projectId)
    .eq("type", "FINAL_RENDER")
    .in("status", ["queued", "running"])
    .limit(1);
  return !!data?.length;
}

/** Creates the job row and immediately starts the first provider call. */
export async function startRenderJob({
  supabase,
  userId,
  projectId,
  quality,
  batch,
}: {
  supabase: Db;
  userId: string;
  projectId: string;
  quality: "draft" | "final";
  batch?: string;
}) {
  const { startVideoJob } = await import("./ai-providers.server");
  const plan = await buildRenderPlan({ supabase, projectId, quality });

  const { id, provider } = await startVideoJob({
    prompt: plan.steps[0] as string,
    seconds: plan.seconds[0] as number,
    resolution: plan.resolution,
    aspectRatio: plan.aspectRatio,
  });

  const { data: job, error } = await supabase
    .from("jobs")
    .insert({
      user_id: userId,
      project_id: projectId,
      type: "FINAL_RENDER",
      status: "running",
      provider: provider.model,
      progress: 5,
      result: {
        step: 0,
        steps: plan.steps,
        seconds: plan.seconds,
        gateway_id: id,
        quality,
        resolution: plan.resolution,
        ...(batch ? { batch } : {}),
      },
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  return { jobId: job.id as string, totalSteps: plan.steps.length, provider: provider.model };
}

/** Queues a render without touching the provider yet (batch mode). */
export async function queueRenderJob({
  supabase,
  userId,
  projectId,
  quality,
  batch,
}: {
  supabase: Db;
  userId: string;
  projectId: string;
  quality: "draft" | "final";
  batch: string;
}) {
  const plan = await buildRenderPlan({ supabase, projectId, quality });
  const { data: job, error } = await supabase
    .from("jobs")
    .insert({
      user_id: userId,
      project_id: projectId,
      type: "FINAL_RENDER",
      status: "queued",
      progress: 0,
      result: {
        step: 0,
        steps: plan.steps,
        seconds: plan.seconds,
        quality,
        resolution: plan.resolution,
        batch,
      },
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { jobId: job.id as string, totalSteps: plan.steps.length };
}

export type AdvanceOutcome = {
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  step: number;
  total: number;
  url?: string | null;
  error?: string;
};

/** Starts the provider call for a queued job (used by the batch scheduler). */
export async function activateQueuedJob({
  supabase,
  job,
}: {
  supabase: Db;
  job: { id: string; project_id: string | null; result: unknown };
}): Promise<AdvanceOutcome> {
  const { startVideoJob } = await import("./ai-providers.server");
  const result = (job.result ?? {}) as RenderResult;
  const steps = result.steps ?? [];
  try {
    const { data: project } = await supabase
      .from("projects")
      .select("format")
      .eq("id", job.project_id as string)
      .maybeSingle();
    const { id, provider } = await startVideoJob({
      prompt: steps[0] as string,
      seconds: (result.seconds ?? [])[0] ?? 6,
      resolution: (result.resolution ?? "360p") as "360p" | "720p",
      aspectRatio: (project?.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16",
    });
    await supabase
      .from("jobs")
      .update({
        status: "running",
        provider: provider.model,
        progress: 5,
        result: { ...result, gateway_id: id, step: 0 },
      })
      .eq("id", job.id);
    return { status: "running", progress: 5, step: 0, total: steps.length || 1 };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not start this render";
    const attempts = (result.attempts ?? 0) + 1;
    const transient = /429|rate limit|already generating|5\d\d/i.test(message);
    if (transient && attempts < 20) {
      // Stay queued and try again on the next tick; never hammer the provider.
      await supabase.from("jobs").update({ result: { ...result, attempts } }).eq("id", job.id);
      return { status: "queued", progress: 0, step: 0, total: steps.length || 1 };
    }
    await supabase.from("jobs").update({ status: "failed", error: message }).eq("id", job.id);
    return { status: "failed", progress: 0, step: 0, total: steps.length || 1, error: message };
  }
}

/** Advances one running render by a single hop. */
export async function advanceRenderJob({
  supabase,
  userId,
  job,
}: {
  supabase: Db;
  userId: string;
  job: {
    id: string;
    project_id: string | null;
    status: string;
    error: string | null;
    provider: string | null;
    result: unknown;
  };
}): Promise<AdvanceOutcome> {
  const { getVideoJob, downloadVideo, startVideoExtension } = await import("./ai-providers.server");
  const { uploadMedia, signedUrl } = await import("./storage.server");

  const result = (job.result ?? {}) as RenderResult;
  const steps = result.steps ?? [];
  const step = result.step ?? 0;
  const total = steps.length || 1;

  if (job.status === "completed") {
    return {
      status: "completed",
      progress: 100,
      step: total,
      total,
      url: await signedUrl(result.video_path),
    };
  }
  if (job.status === "failed") {
    return { status: "failed", progress: 0, step, total, error: job.error ?? "Render failed" };
  }
  if (job.status === "queued" || !result.gateway_id) {
    return { status: "queued", progress: 0, step, total };
  }

  const remote = await getVideoJob(result.gateway_id);
  if (remote.status === "failed") {
    const message = remote.error?.message ?? "Render failed";
    await supabase.from("jobs").update({ status: "failed", error: message }).eq("id", job.id);
    return { status: "failed", progress: 0, step, total, error: message };
  }
  if (remote.status !== "completed") {
    const progress = Math.round(((step + (remote.progress ?? 0) / 100) / total) * 100);
    await supabase.from("jobs").update({ progress }).eq("id", job.id);
    return { status: "running", progress, step, total };
  }

  const bytes = await downloadVideo(result.gateway_id);
  const isLast = step + 1 >= total;

  if (isLast) {
    const path = await uploadMedia({
      userId,
      path: `renders/${job.project_id}-${Date.now()}.mp4`,
      bytes,
      contentType: "video/mp4",
    });
    await supabase
      .from("projects")
      .update({ video_path: path, status: "Rendered" })
      .eq("id", job.project_id as string);
    await supabase.from("assets").insert({
      user_id: userId,
      project_id: job.project_id,
      kind: "video",
      name: "Final video",
      path,
      meta: { provider: job.provider, scenes: total, quality: result.quality ?? null },
    });
    await supabase
      .from("jobs")
      .update({
        status: "completed",
        progress: 100,
        result: { ...result, step: total, video_path: path },
      })
      .eq("id", job.id);
    return { status: "completed", progress: 100, step: total, total, url: await signedUrl(path) };
  }

  // Keep the merged intermediate so a failed hop can be resumed, then extend it.
  const mergedPath = await uploadMedia({
    userId,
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
  const progress = Math.round(((step + 1) / total) * 100);
  await supabase
    .from("jobs")
    .update({
      progress,
      result: { ...result, step: step + 1, gateway_id: next.id, merged_path: mergedPath },
    })
    .eq("id", job.id);

  return { status: "running", progress, step: step + 1, total };
}
