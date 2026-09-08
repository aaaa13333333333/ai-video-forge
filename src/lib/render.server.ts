/**
 * Shared render engine used by the single-project renderer and by the
 * Content Factory batch queue.
 *
 * A render is a job row that advances one hop per call, so nothing runs long
 * inside a single request. Several renders can be in flight at once, but the
 * number actually talking to the video provider is capped, because the provider
 * rate-limits concurrent video jobs per project.
 *
 * Full-length output: the provider can only keep extending one continuous clip
 * up to a practical ceiling (both a payload size cap and a cumulative-length
 * cap). Past that point the render starts a fresh SEGMENT and keeps going, so a
 * script of any length renders completely. Every finished segment is stored, and
 * the segments are joined into one deliverable file at the chosen resolution.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Db = SupabaseClient<Database>;

export type Quality = "draft" | "hd" | "full";
export type Resolution = "360p" | "720p" | "1080p";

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
  /** Finished segments, in order. One entry = one continuous provider clip. */
  segments?: string[];
  /** Seconds already inside the segment currently being extended. */
  seg_seconds?: number;
};

export const MAX_SCENES = 12; // full-length scripts, rendered as chained segments
export const MAX_CONCURRENT_RENDERS = 3; // provider caps concurrent video jobs
/** Extension sends the merged clip back to the provider; keep it under the body cap. */
const EXTEND_MAX_BYTES = 40 * 1024 * 1024;
/** Practical ceiling for one continuously extended clip. */
const MAX_SEGMENT_SECONDS = 40;

export function resolutionFor(quality: string | null | undefined): Resolution {
  if (quality === "full") return "1080p";
  if (quality === "draft") return "360p";
  return "720p"; // "hd" and the legacy "final"
}

export function scenePrompt(
  scene: { visual?: string | null; camera?: string | null; narration?: string | null },
  style: string,
  first: boolean,
  brandNote?: string,
) {
  const base = [
    scene.visual ?? "A cinematic establishing shot",
    `Camera: ${scene.camera ?? "slow push in"}.`,
    `Style: ${style}. Single continuous shot, no scene cuts.`,
    brandNote ?? "",
    "No dialogue and no on-screen text. Ambient sound and light score only.",
    "Consider micro-detail, expression and timing.",
  ].filter(Boolean);
  if (!first) base.unshift("The scene continues, cutting to the next beat:");
  return base.join(" ");
}

/** Colour-grade instruction built from the project's saved Brand Kit snapshot. */
export function brandNoteFor(meta: unknown) {
  const brand = (meta as Record<string, unknown> | null)?.["brand"] as Record<
    string,
    unknown
  > | null;
  if (!brand) return undefined;
  const primary = (brand["primary_color"] as string | null) ?? null;
  const secondary = (brand["secondary_color"] as string | null) ?? null;
  if (!primary && !secondary) return undefined;
  return `Colour grade and props should harmonise with the brand palette ${primary ?? ""} ${secondary ?? ""}.`.trim();
}

/** Builds the per-scene prompt/duration plan for a create project. */
export async function buildRenderPlan({
  supabase,
  projectId,
  quality,
}: {
  supabase: Db;
  projectId: string;
  quality: string;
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
  const brandNote = brandNoteFor(project.meta);
  return {
    title: project.title as string | null,
    aspectRatio: ((project.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16") as
      "16:9" | "9:16",
    resolution: resolutionFor(quality),
    steps: list.map((s, i) => scenePrompt(s, style, i === 0, brandNote)),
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
  quality: string;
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
        segments: [],
        seg_seconds: plan.seconds[0] ?? 6,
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
  quality: string;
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
        segments: [],
        seg_seconds: 0,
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
  segments?: { path: string; url: string | null }[];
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
    const firstSeconds = (result.seconds ?? [])[0] ?? 6;
    const { id, provider } = await startVideoJob({
      prompt: steps[0] as string,
      seconds: firstSeconds,
      resolution: (result.resolution ?? "360p") as Resolution,
      aspectRatio: (project?.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16",
    });
    const { error } = await supabase
      .from("jobs")
      .update({
        status: "running",
        provider: provider.model,
        progress: 5,
        result: { ...result, gateway_id: id, step: 0, seg_seconds: firstSeconds },
      })
      .eq("id", job.id);
    if (error) throw new Error(error.message);
    return { status: "running", progress: 5, step: 0, total: steps.length || 1 };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not start this render";
    const attempts = (result.attempts ?? 0) + 1;
    const transient = /429|rate limit|already generating|5\d\d/i.test(message);
    if (transient && attempts < 20) {
      // Stay queued and try again on the next tick; never hammer the provider.
      await supabase
        .from("jobs")
        .update({ result: { ...result, attempts } })
        .eq("id", job.id);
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
  const { getVideoJob, downloadVideo, startVideoExtension, startVideoJob } =
    await import("./ai-providers.server");
  const { uploadMedia, signedUrl, signedUrls } = await import("./storage.server");

  const result = (job.result ?? {}) as RenderResult;
  const steps = result.steps ?? [];
  const step = result.step ?? 0;
  const total = steps.length || 1;
  const resolution = (result.resolution ?? "360p") as Resolution;
  const segments = result.segments ?? [];

  const describeSegments = async (paths: string[]) => {
    const urls = await signedUrls(paths);
    return paths.map((p) => ({ path: p, url: urls[p] ?? null }));
  };

  if (job.status === "completed") {
    return {
      status: "completed",
      progress: 100,
      step: total,
      total,
      url: await signedUrl(result.video_path),
      segments: await describeSegments(segments),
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

  // The clip finished by this hop is always stored, so nothing is ever lost.
  const partPath = await uploadMedia({
    userId,
    path: `renders/${job.project_id}-seg${segments.length + 1}-${step + 1}.mp4`,
    bytes,
    contentType: "video/mp4",
  });

  if (isLast) {
    const finalSegments = [...segments, partPath];
    const singleFile = finalSegments.length === 1;
    await supabase
      .from("projects")
      .update({
        video_path: finalSegments[0] as string,
        status: singleFile ? "Rendered" : "Rendered in parts",
      })
      .eq("id", job.project_id as string);
    await supabase.from("assets").insert(
      finalSegments.map((path, i) => ({
        user_id: userId,
        project_id: job.project_id,
        kind: "video",
        name: singleFile ? "Final video" : `Final video — part ${i + 1}`,
        path,
        meta: {
          provider: job.provider,
          model: "google/gemini-omni-1.1-flash",
          scenes: total,
          quality: result.quality ?? null,
          resolution,
          // Seconds of finished video, so the library can show what it cost.
          seconds: (result.seconds ?? []).reduce((sum, s) => sum + (s || 0), 0) || null,
          part: i + 1,
          parts: finalSegments.length,
        },
      })),
    );
    await supabase
      .from("jobs")
      .update({
        status: "completed",
        progress: 100,
        result: {
          ...result,
          step: total,
          video_path: finalSegments[0],
          segments: finalSegments,
        },
      })
      .eq("id", job.id);
    return {
      status: "completed",
      progress: 100,
      step: total,
      total,
      url: await signedUrl(finalSegments[0] as string),
      segments: await describeSegments(finalSegments),
    };
  }

  const nextSeconds = Math.max(3, Math.min(10, (result.seconds ?? [])[step + 1] ?? 6));
  const segSeconds = result.seg_seconds ?? 0;
  const canExtend =
    bytes.length < EXTEND_MAX_BYTES && segSeconds + nextSeconds <= MAX_SEGMENT_SECONDS;

  let nextId: string;
  let nextSegments = segments;
  let nextSegSeconds: number;
  if (canExtend) {
    const next = await startVideoExtension({
      videoBytes: bytes,
      prompt: steps[step + 1] as string,
      seconds: nextSeconds,
      resolution,
    });
    nextId = next.id;
    nextSegSeconds = segSeconds + nextSeconds;
  } else {
    // This continuous clip is as long as the provider allows: bank it and
    // start the next segment fresh, so long scripts still render fully.
    const { data: project } = await supabase
      .from("projects")
      .select("format")
      .eq("id", job.project_id as string)
      .maybeSingle();
    const next = await startVideoJob({
      prompt: steps[step + 1] as string,
      seconds: nextSeconds,
      resolution,
      aspectRatio: (project?.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16",
    });
    nextId = next.id;
    nextSegments = [...segments, partPath];
    nextSegSeconds = nextSeconds;
  }

  const progress = Math.round(((step + 1) / total) * 100);
  await supabase
    .from("jobs")
    .update({
      progress,
      result: {
        ...result,
        step: step + 1,
        gateway_id: nextId,
        merged_path: partPath,
        segments: nextSegments,
        seg_seconds: nextSegSeconds,
      },
    })
    .eq("id", job.id);

  return { status: "running", progress, step: step + 1, total };
}
