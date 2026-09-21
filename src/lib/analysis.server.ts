/**
 * Full-video AI analysis on top of a real transcript.
 *
 * Step 1 reads the whole transcript and describes the source.
 * Step 2 walks the transcript window by window and proposes clip candidates,
 * so a two-hour podcast is analysed end to end instead of only its first minutes.
 */
import { generateJson } from "./ai-providers.server";
import {
  captionsFor,
  snapToSpeech,
  transcriptText,
  windowTranscript,
  type TranscriptSegment,
} from "./transcribe.server";
import { settingsBrief, type ClipSettings } from "./clip-settings";

export type FactorKeys =
  | "hook"
  | "retention"
  | "emotion"
  | "story"
  | "value"
  | "pacing"
  | "visual"
  | "topic"
  | "audio"
  | "social";

export type RawCandidate = {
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
  quality?: number;
  scores?: Partial<Record<FactorKeys, number>>;
  platform_meta?: Record<string, unknown>;
  captions?: { start_s: number; end_s: number; text: string; highlight?: string }[];
};

export type SourceOverview = {
  summary: string;
  language: string;
  content_type: string;
  is_podcast: boolean;
  speech_density: "low" | "medium" | "high";
  speakers: string[];
  topics: string[];
  source_potential: number;
  recommendation: string;
};

const OVERVIEW_SYSTEM = [
  "You are the clip director of Mr Clipper. You are given the real, timestamped transcript of a whole video.",
  "Return ONLY JSON with keys: summary, language, content_type, is_podcast (boolean),",
  'speech_density ("low"|"medium"|"high"), speakers (array of labels), topics (array of 3-8 topics),',
  "source_potential (0-100, how much genuinely strong short-form material this source contains),",
  "recommendation (one sentence of honest setting advice).",
  "Be honest: a weak source must get a low source_potential.",
].join(" ");

const CANDIDATE_SYSTEM = [
  "You are the clip director of Mr Clipper. You are given a timestamped excerpt of a real transcript.",
  "Find every self-contained moment that could work as a short video. Return ONLY JSON: { candidates: [...] }.",
  "Each candidate: start_s and end_s (REAL seconds copied from the transcript timestamps — never invented),",
  "hook (scroll-stopping first line, drawn from what is actually said), hooks (2-3 alternatives), title, description,",
  "reason (why it works, or honestly why it is weak), structure (e.g. 'Hook -> Story -> Payoff'), speaker,",
  "hashtags (6-10 strings starting with #), quality (0-100 craft quality),",
  "scores: { hook, retention, emotion, story, value, pacing, visual, topic, audio, social } each 0-100 judged honestly,",
  "platform_meta: { tiktok, youtube, instagram, linkedin, facebook, x } each { title, caption, hashtags }.",
  "A candidate must start on a complete thought and end on a payoff. Do not overlap candidates inside one excerpt.",
  "Never change what a speaker meant and never claim a clip will go viral.",
].join(" ");

export async function describeSource(
  segments: TranscriptSegment[],
  durationSeconds: number,
): Promise<{ overview: SourceOverview; model: string }> {
  const text = transcriptText(segments);
  const { data, provider } = await generateJson<SourceOverview>({
    capability: "text",
    system: OVERVIEW_SYSTEM,
    content: `Video length: ${Math.round(durationSeconds)}s.\nTranscript:\n${text.slice(0, 120_000)}`,
  });
  return {
    overview: {
      summary: data.summary ?? "",
      language: data.language ?? "",
      content_type: data.content_type ?? "",
      is_podcast: !!data.is_podcast,
      speech_density: data.speech_density ?? "medium",
      speakers: Array.isArray(data.speakers) ? data.speakers : [],
      topics: Array.isArray(data.topics) ? data.topics : [],
      source_potential: Math.round(Number(data.source_potential) || 0),
      recommendation: data.recommendation ?? "",
    },
    model: provider.model,
  };
}

/** Keeps a candidate honest: inside the video, snapped to speech, with real captions. */
function groundCandidate(
  c: RawCandidate,
  segments: TranscriptSegment[],
  durationSeconds: number,
  settings: ClipSettings,
): RawCandidate | null {
  let start = Math.max(0, Number(c.start_s) || 0);
  let end = Math.min(durationSeconds || Number(c.end_s) || 0, Number(c.end_s) || 0);
  if (!(end > start)) return null;

  const snapped = snapToSpeech(segments, start, end);
  start = snapped.start;
  end = snapped.end;

  // Clamp an over-long proposal to the user's maximum rather than dropping it.
  if (end - start > settings.maxDuration * 1.2) end = start + settings.maxDuration;
  if (end - start < 2) return null;

  const captions = c.captions?.length ? c.captions : captionsFor(segments, start, end);
  const spoken = segments
    .filter((s) => s.end_s > start && s.start_s < end)
    .map((s) => s.text)
    .join(" ");
  if (!spoken.trim()) return null;

  return {
    ...c,
    start_s: Math.round(start * 10) / 10,
    end_s: Math.round(end * 10) / 10,
    hook: c.hook || spoken.split(/(?<=[.!?])\s/)[0]?.slice(0, 120) || "",
    description: c.description || spoken.slice(0, 280),
    captions,
  };
}

/** Walks the full transcript and returns every grounded candidate the AI found. */
export async function detectCandidates({
  segments,
  durationSeconds,
  settings,
  overview,
  onProgress,
}: {
  segments: TranscriptSegment[];
  durationSeconds: number;
  settings: ClipSettings;
  overview: SourceOverview;
  onProgress?: (done: number, total: number) => Promise<void> | void;
}): Promise<{ candidates: RawCandidate[]; model: string; windows: number }> {
  const windows = windowTranscript(segments);
  const perWindow =
    settings.discovery === "Maximum" ? 14 : settings.discovery === "Aggressive" ? 10 : 6;

  const all: RawCandidate[] = [];
  let model = "";

  for (let i = 0; i < windows.length; i++) {
    const win = windows[i] as TranscriptSegment[];
    const from = win[0]?.start_s ?? 0;
    const to = win.at(-1)?.end_s ?? durationSeconds;
    try {
      const { data, provider } = await generateJson<{ candidates?: RawCandidate[] }>({
        capability: "text",
        system: CANDIDATE_SYSTEM,
        content: [
          {
            type: "text",
            text: [
              `Source: ${overview.content_type || "video"}${overview.is_podcast ? " (podcast)" : ""}. Summary: ${overview.summary}`,
              `This excerpt covers ${from.toFixed(1)}s to ${to.toFixed(1)}s of a ${Math.round(durationSeconds)}s video.`,
              `Propose up to ${perWindow} candidates, each between ${settings.minDuration}s and ${settings.maxDuration}s long.`,
              settingsBrief(settings),
              "Transcript excerpt:",
              transcriptText(win),
            ].join("\n"),
          },
        ],
      });
      model = provider.model;
      for (const raw of data.candidates ?? []) {
        const grounded = groundCandidate(raw, segments, durationSeconds, settings);
        if (grounded) all.push(grounded);
      }
    } catch (error) {
      console.error(`[analysis] window ${i + 1}/${windows.length} failed:`, error);
      // One bad window must not lose the whole analysis.
      if (i === 0 && windows.length === 1) throw error;
    }
    await onProgress?.(i + 1, windows.length);
  }

  // Drop duplicates created by the overlap between windows.
  const unique: RawCandidate[] = [];
  for (const c of all.sort((a, b) => a.start_s - b.start_s)) {
    const twin = unique.find((u) => c.start_s < u.end_s - 1 && c.end_s > u.start_s + 1);
    if (!twin) unique.push(c);
  }
  return { candidates: unique, model, windows: windows.length };
}
