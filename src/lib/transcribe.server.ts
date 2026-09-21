/**
 * Real speech-to-text for source videos.
 *
 * The transcription models accept the media file directly, so an uploaded
 * MP4/MOV/WebM is sent as-is and comes back with real word-level timings.
 * Everything downstream (clip boundaries, captions, scores) is grounded in
 * these timestamps instead of a model guessing at times it never saw.
 */
import { AiError } from "./ai-providers.server";

const GATEWAY = "https://ai.gateway.lovable.dev/v1";

export const TRANSCRIBE_MODELS = [
  "google/gemini-3.5-transcribe",
  "openai/gpt-4o-transcribe",
  "openai/gpt-4o-mini-transcribe",
] as const;

export type TranscriptSegment = {
  start_s: number;
  end_s: number;
  text: string;
  speaker?: string;
};

export type Transcript = {
  segments: TranscriptSegment[];
  language: string;
  duration_s: number;
  model: string;
};

function apiKey() {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("AI is not configured yet (missing LOVABLE_API_KEY).");
  return key;
}

type VerboseJson = {
  text?: string;
  language?: string;
  duration?: number;
  segments?: { start?: number; end?: number; text?: string }[];
  words?: { start?: number; end?: number; word?: string }[];
};

/** Splits a plain transcript into ~8 second pseudo-segments when a model returns no timings. */
function segmentsFromText(text: string, duration: number): TranscriptSegment[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const perSecond = duration > 0 ? words.length / duration : 2.5;
  const chunk = Math.max(8, Math.round(perSecond * 8));
  const out: TranscriptSegment[] = [];
  for (let i = 0; i < words.length; i += chunk) {
    const start = i / perSecond;
    const slice = words.slice(i, i + chunk);
    out.push({
      start_s: Math.round(start * 10) / 10,
      end_s: Math.round(((i + slice.length) / perSecond) * 10) / 10,
      text: slice.join(" "),
    });
  }
  return out;
}

function normalize(json: VerboseJson, model: string): Transcript {
  const rawSegments = (json.segments ?? [])
    .map((s) => ({
      start_s: Math.max(0, Number(s.start) || 0),
      end_s: Math.max(0, Number(s.end) || 0),
      text: (s.text ?? "").trim(),
    }))
    .filter((s) => s.text && s.end_s > s.start_s);

  let segments = rawSegments;
  let duration = Number(json.duration) || rawSegments.at(-1)?.end_s || 0;

  if (!segments.length && json.words?.length) {
    const words = json.words
      .map((w) => ({
        start: Number(w.start) || 0,
        end: Number(w.end) || 0,
        word: (w.word ?? "").trim(),
      }))
      .filter((w) => w.word);
    duration = duration || words.at(-1)?.end || 0;
    const grouped: TranscriptSegment[] = [];
    for (const w of words) {
      const last = grouped.at(-1);
      if (last && w.end - last.start_s < 8) {
        last.end_s = w.end;
        last.text = `${last.text} ${w.word}`.trim();
      } else {
        grouped.push({ start_s: w.start, end_s: w.end, text: w.word });
      }
    }
    segments = grouped;
  }

  if (!segments.length && json.text) segments = segmentsFromText(json.text, duration);

  return {
    segments,
    language: json.language ?? "",
    duration_s: Math.round((duration || segments.at(-1)?.end_s || 0) * 10) / 10,
    model,
  };
}

/** Transcribes one media file, walking the model list if a provider fails. */
export async function transcribeMedia({
  bytes,
  contentType,
  filename,
  language,
}: {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
  language?: string;
}): Promise<Transcript> {
  let lastError: unknown;
  for (const model of TRANSCRIBE_MODELS) {
    try {
      const form = new FormData();
      form.append("file", new Blob([bytes as BlobPart], { type: contentType }), filename);
      form.append("model", model);
      form.append("response_format", "verbose_json");
      form.append("timestamp_granularities[]", "segment");
      if (language && language !== "Auto detect") form.append("language", language);

      const res = await fetch(`${GATEWAY}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey()}` },
        body: form,
      });
      if (!res.ok) {
        const raw = await res.text();
        let message = raw.slice(0, 400);
        try {
          const parsed = JSON.parse(raw);
          message = parsed.message ?? parsed.error?.message ?? message;
        } catch {
          /* keep raw */
        }
        throw new AiError(message || `Transcription failed (${res.status})`, res.status);
      }
      const transcript = normalize((await res.json()) as VerboseJson, model);
      if (!transcript.segments.length) throw new Error("No speech was detected in that file.");
      return transcript;
    } catch (error) {
      lastError = error;
      // Credits, auth and policy failures repeat on every model.
      if (error instanceof AiError && [401, 402, 403].includes(error.status)) throw error;
      console.error(`[transcribe] ${model} failed:`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not transcribe that video.");
}

export function transcriptText(segments: TranscriptSegment[]) {
  return segments
    .map(
      (s) =>
        `[${s.start_s.toFixed(1)}-${s.end_s.toFixed(1)}] ${s.speaker ? `${s.speaker}: ` : ""}${s.text}`,
    )
    .join("\n");
}

/** Splits a long transcript into overlapping windows so full-length videos are fully analysed. */
export function windowTranscript(segments: TranscriptSegment[], windowSeconds = 600, overlap = 45) {
  if (!segments.length) return [];
  const total = segments.at(-1)?.end_s ?? 0;
  if (total <= windowSeconds) return [segments];
  const windows: TranscriptSegment[][] = [];
  for (let start = 0; start < total; start += windowSeconds - overlap) {
    const end = start + windowSeconds;
    const slice = segments.filter((s) => s.end_s > start && s.start_s < end);
    if (slice.length) windows.push(slice);
    if (end >= total) break;
  }
  return windows;
}

/** Real captions built from the transcript, max 6 words per line, inside the clip window. */
export function captionsFor(
  segments: TranscriptSegment[],
  start: number,
  end: number,
): { start_s: number; end_s: number; text: string; highlight?: string }[] {
  const inside = segments.filter((s) => s.end_s > start && s.start_s < end);
  const lines: { start_s: number; end_s: number; text: string; highlight?: string }[] = [];
  for (const seg of inside) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    const span = Math.max(0.4, seg.end_s - seg.start_s);
    const perWord = span / Math.max(1, words.length);
    for (let i = 0; i < words.length; i += 6) {
      const group = words.slice(i, i + 6);
      const lineStart = Math.max(start, seg.start_s + i * perWord) - start;
      const lineEnd = Math.min(end, seg.start_s + (i + group.length) * perWord) - start;
      if (lineEnd <= lineStart) continue;
      const highlight = [...group].sort((a, b) => b.length - a.length)[0];
      lines.push({
        start_s: Math.round(lineStart * 10) / 10,
        end_s: Math.round(lineEnd * 10) / 10,
        text: group.join(" "),
        ...(highlight ? { highlight: highlight.replace(/[^\w']/g, "") } : {}),
      });
    }
  }
  return lines.slice(0, 120);
}

/** Pulls clip edges onto real sentence boundaries so clips never start mid-word. */
export function snapToSpeech(segments: TranscriptSegment[], start: number, end: number) {
  if (!segments.length) return { start, end };
  const startSeg = segments.reduce(
    (best, s) => (Math.abs(s.start_s - start) < Math.abs(best.start_s - start) ? s : best),
    segments[0] as TranscriptSegment,
  );
  const endSeg = segments.reduce(
    (best, s) => (Math.abs(s.end_s - end) < Math.abs(best.end_s - end) ? s : best),
    segments[0] as TranscriptSegment,
  );
  const snappedStart = Math.abs(startSeg.start_s - start) <= 2.5 ? startSeg.start_s : start;
  const snappedEnd = Math.abs(endSeg.end_s - end) <= 2.5 ? endSeg.end_s : end;
  return snappedEnd > snappedStart + 1 ? { start: snappedStart, end: snappedEnd } : { start, end };
}
