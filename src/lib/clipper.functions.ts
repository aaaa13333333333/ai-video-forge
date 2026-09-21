import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  computeViralScore,
  mergeSettings,
  settingsBrief,
  type ClipSettings,
  type FactorScores,
} from "@/lib/clip-settings";

type Candidate = {
  start_s: number;
  end_s: number;
  hook: string;
  hooks?: string[];
  title: string;
  description: string;
  reason: string;
  structure?: string;
  speaker?: string;
  hashtags?: string[];
  scores?: FactorScores;
  quality?: number;
  platform_meta?: Record<string, unknown>;
  captions?: { start_s: number; end_s: number; text: string; highlight?: string }[];
};

type ClipperResult = {
  summary: string;
  language: string;
  content_type?: string;
  is_podcast: boolean;
  speech_density?: string;
  source_potential?: number;
  recommendation?: string;
  speakers: string[];
  transcript: { start_s: number; end_s: number; speaker?: string; text: string }[];
  candidates?: Candidate[];
  clips?: Candidate[];
};

const SYSTEM = [
  "You are the clip director of Mr Clipper. Watch the whole supplied video before deciding anything, then return ONLY JSON.",
  "Keys: summary, language, content_type (e.g. Podcast, Interview, Tutorial, Gaming, Vlog, News),",
  'is_podcast (boolean), speech_density ("low" | "medium" | "high"), speakers (array of labels such as "Speaker 1"),',
  "source_potential (0-100, how much strong short-form material this source really contains),",
  "recommendation (one sentence of setting advice for this specific source),",
  "transcript (array of {start_s, end_s, speaker, text} covering the whole video in short segments),",
  "candidates (array of EVERY moment you considered — 8 to 20 of them, strongest first).",
  "Each candidate: start_s and end_s (real seconds in the source; a complete thought with a natural start and ending),",
  "hook (scroll-stopping opening line), hooks (array of alternative hook variations), title, description,",
  "reason (why this moment works or why it is weak), structure (e.g. 'Hook → Story → Payoff'), speaker,",
  "hashtags (6-10 strings starting with #), quality (0-100 craft quality),",
  "scores: an object with hook, retention, emotion, story, value, pacing, visual, topic, audio, social — each 0-100 and honestly judged from the content,",
  "platform_meta: per-platform text keyed by tiktok, youtube, instagram, linkedin, facebook, x (each {title, caption, hashtags}),",
  "captions (array of {start_s, end_s, text, highlight}) where text is at most 6 words and highlight is the single most important word.",
  "Be strict and honest with scores — do not give everything a high score. Timestamps must be accurate.",
  "Never claim a clip will go viral and never change what a speaker meant.",
].join(" ");

/** Word overlap between two transcript excerpts, used by the no-repetition engine. */
function similarity(a: string, b: string) {
  const setA = new Set(
    a
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3),
  );
  const setB = new Set(
    b
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3),
  );
  if (!setA.size || !setB.size) return 0;
  let shared = 0;
  setA.forEach((w) => {
    if (setB.has(w)) shared += 1;
  });
  return shared / Math.min(setA.size, setB.size);
}

function captionText(c: Candidate) {
  return (c.captions ?? []).map((x) => x.text).join(" ") || `${c.hook} ${c.description}`;
}

/**
 * Candidate filtering, viral scoring, deduplication and ranking.
 * Every user setting is enforced here, so changing a setting changes the result.
 */
export function selectClips(candidates: Candidate[], settings: ClipSettings) {
  const scored = candidates.map((c) => {
    const start = Number(c.start_s) || 0;
    const end = Number(c.end_s) || 0;
    return {
      ...c,
      start_s: start,
      end_s: end,
      duration: Math.max(0, end - start),
      viral: computeViralScore(c.scores ?? {}, settings.weights),
      quality: Math.round(Number(c.quality) || computeViralScore(c.scores ?? {}, settings.weights)),
    };
  });

  const rejected: ((typeof scored)[number] & { reject_reason: string })[] = [];
  const keep: typeof scored = [];

  const flexible = settings.lengthStrategy !== "Fixed";
  const minD = flexible ? settings.minDuration * 0.8 : settings.minDuration;
  const maxD = flexible ? settings.maxDuration * 1.2 : settings.maxDuration;

  for (const c of [...scored].sort((a, b) => b.viral - a.viral)) {
    let reason = "";
    if (c.duration < minD) reason = `Too short for your ${settings.minDuration}s minimum`;
    else if (c.duration > maxD) reason = `Longer than your ${settings.maxDuration}s maximum`;
    else if (c.quality < settings.minQuality)
      reason = `Craft quality ${c.quality} is below your ${settings.minQuality} threshold`;
    else if (c.viral < settings.minViral)
      reason = `Viral score ${c.viral} is below your ${settings.minViral} threshold`;
    else if (
      settings.speakerFocus.startsWith("Focus") &&
      c.speaker &&
      settings.speakerFocus.includes(c.speaker) === false &&
      settings.speakerFocus !== "Focus Main Speaker"
    )
      reason = `Not the speaker you asked to focus on`;
    else {
      const twin = keep.find(
        (k) =>
          similarity(captionText(k), captionText(c)) > 0.6 ||
          (c.start_s < k.end_s && c.end_s > k.start_s),
      );
      if (twin) reason = "Duplicate topic — a stronger version of this moment was kept";
    }
    if (reason) rejected.push({ ...c, reject_reason: reason });
    else keep.push(c);
  }

  const target =
    settings.clipCount === "ai"
      ? Math.min(
          keep.length,
          settings.discovery === "Maximum" ? 20 : settings.discovery === "Aggressive" ? 12 : 8,
        )
      : Number(settings.clipCount);
  const selected = keep.slice(0, Math.max(1, target));
  for (const extra of keep.slice(selected.length)) {
    rejected.push({ ...extra, reject_reason: `Ranked below your top ${selected.length} clips` });
  }
  const coverage = candidates.length
    ? Math.round(
        (1 -
          rejected.filter((r) => r.reject_reason.startsWith("Duplicate")).length /
            candidates.length) *
          100,
      )
    : 100;
  return { selected, rejected, coverage };
}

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
      // Not an error condition: return a message so the page stays usable.
      return {
        path: null,
        message:
          "Those pages can't be downloaded on your behalf. Save the video first, then upload the file.",
      };
    }

    const res = await fetch(target);
    if (!res.ok) throw new Error(`Could not fetch that link (${res.status}).`);
    const contentType = res.headers.get("content-type") ?? "";
    if (!/^video\//i.test(contentType)) {
      return {
        path: null,
        message: "That link is a web page, not a video file. Upload the video file instead.",
      };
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
    return { path, message: null as string | null };
  });

export const analyzeSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({ id: z.string().uuid(), settings: z.record(z.string(), z.unknown()).optional() })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { downloadMedia } = await import("./storage.server");
    const { transcribeMedia } = await import("./transcribe.server");
    const { describeSource, detectCandidates } = await import("./analysis.server");

    const { data: project } = await context.supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (!project) throw new Error("Project not found");
    if (!project.source_path) {
      throw new Error(
        "Upload the video file (or fetch a direct video link) first — Mr Clipper needs the real file to transcribe it.",
      );
    }

    // Settings resolve in order: platform defaults → your saved defaults → this project → this run.
    const { data: rows } = await context.supabase
      .from("clipping_settings")
      .select("project_id, is_default, settings")
      .or(`project_id.eq.${project.id},is_default.eq.true`);
    const saved = (rows ?? []).find((r) => r.is_default && !r.project_id)?.settings as
      | Partial<ClipSettings>
      | undefined;
    const perProject = (rows ?? []).find((r) => r.project_id === project.id)?.settings as
      | Partial<ClipSettings>
      | undefined;
    const settings = mergeSettings(
      saved,
      perProject,
      (data.settings ?? undefined) as Partial<ClipSettings> | undefined,
    );

    const { data: job } = await context.supabase
      .from("jobs")
      .insert({
        user_id: context.userId,
        project_id: project.id,
        type: "VIDEO_ANALYSIS",
        status: "running",
        progress: 5,
      })
      .select()
      .single();
    const setProgress = async (progress: number, stage: string) => {
      if (!job) return;
      await context.supabase
        .from("jobs")
        .update({ progress, error: null, meta: { stage } as never })
        .eq("id", job.id);
    };

    try {
      // 1. Real transcription of the real file.
      await setProgress(15, "TRANSCRIBING");
      const bytes = await downloadMedia(project.source_path);
      const ext = project.source_path.split(".").pop()?.toLowerCase() ?? "mp4";
      const contentType =
        ext === "webm" ? "video/webm" : ext === "mov" ? "video/quicktime" : "video/mp4";
      const transcript = await transcribeMedia({
        bytes,
        contentType,
        filename: `source.${ext}`,
        ...(project.language && project.language !== "Auto detect"
          ? { language: String(project.language) }
          : {}),
      });
      const duration = transcript.duration_s;

      // 2. Whole-transcript understanding.
      await setProgress(35, "ANALYZING");
      const { overview } = await describeSource(transcript.segments, duration);

      // 3. Candidate detection across the whole video, window by window.
      await setProgress(50, "FINDING_CLIPS");
      const detection = await detectCandidates({
        segments: transcript.segments,
        durationSeconds: duration,
        settings,
        overview,
        onProgress: async (done, total) =>
          setProgress(50 + Math.round((done / total) * 30), "FINDING_CLIPS"),
      });

      // 4. Scoring, filtering and ranking against the user's settings.
      await setProgress(85, "SCORING");
      const { selected, rejected, coverage } = selectClips(
        detection.candidates as Candidate[],
        settings,
      );
      if (!detection.candidates.length) {
        throw new Error(
          "No usable spoken moments were found in that video. Try a source with clearer speech.",
        );
      }

      await context.supabase.from("clips").delete().eq("project_id", project.id);
      await context.supabase.from("clip_candidates").delete().eq("project_id", project.id);

      if (selected.length) {
        await context.supabase.from("clips").insert(
          selected.map((c, idx) => ({
            user_id: context.userId,
            project_id: project.id,
            idx,
            start_s: c.start_s,
            end_s: c.end_s,
            hook: c.hook ?? "",
            title: c.title ?? "",
            description: c.description ?? "",
            reason: c.reason ?? "",
            score: c.quality,
            viral_score: c.viral,
            scores: (c.scores ?? {}) as never,
            hooks: (c.hooks ?? []) as never,
            structure: c.structure ?? null,
            speaker: c.speaker ?? null,
            platform_meta: (c.platform_meta ?? {}) as never,
            hashtags: c.hashtags ?? [],
            captions: (c.captions ?? []) as never,
          })),
        );
      }
      if (rejected.length) {
        await context.supabase.from("clip_candidates").insert(
          rejected.slice(0, 30).map((c) => ({
            user_id: context.userId,
            project_id: project.id,
            start_s: c.start_s,
            end_s: c.end_s,
            hook: c.hook ?? "",
            title: c.title ?? "",
            viral_score: c.viral,
            scores: (c.scores ?? {}) as never,
            reject_reason: c.reject_reason,
          })),
        );
      }

      await context.supabase
        .from("projects")
        .update({
          status: "Generated",
          meta: {
            ...((project.meta as Record<string, unknown>) ?? {}),
            summary: overview.summary,
            language: overview.language || transcript.language,
            content_type: overview.content_type,
            speech_density: overview.speech_density,
            topics: overview.topics,
            source_potential: overview.source_potential,
            recommendation: overview.recommendation,
            is_podcast: overview.is_podcast,
            speakers: overview.speakers,
            transcript: transcript.segments.slice(0, 1200),
            duration_s: duration,
            transcribed_with: transcript.model,
            provider: detection.model,
            analysis_windows: detection.windows,
            settings_used: settings as never,
            candidates_found: detection.candidates.length,
            clips_selected: selected.length,
            unique_coverage: coverage,
          },
        })
        .eq("id", project.id);

      await context.supabase.from("assets").insert({
        user_id: context.userId,
        project_id: project.id,
        kind: "script",
        name: `${project.title} — transcript`,
        content: transcript.segments
          .map((t) => `[${Math.round(t.start_s)}s] ${t.speaker ? `${t.speaker}: ` : ""}${t.text}`)
          .join("\n"),
        tags: ["transcript"],
        meta: { model: transcript.model, duration_s: duration, language: transcript.language },
      });

      if (job) {
        await context.supabase
          .from("jobs")
          .update({ status: "completed", progress: 100, provider: detection.model })
          .eq("id", job.id);
      }

      return {
        clips: selected.length,
        rejected: rejected.length,
        candidates: detection.candidates.length,
        coverage,
        isPodcast: overview.is_podcast,
        durationSeconds: duration,
        transcriptSegments: transcript.segments.length,
      };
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
