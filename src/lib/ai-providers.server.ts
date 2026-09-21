/**
 * AI Provider Manager.
 *
 * Every capability (text, image, video, voice, analysis) is declared as an
 * ordered list of providers. Calls walk the list and fall through to the next
 * provider when one fails, so no single AI service can take the platform down.
 * Admin-configurable priority lives in PROVIDERS below.
 */

const GATEWAY = "https://ai.gateway.lovable.dev/v1";

export type Capability = "text" | "image" | "video" | "voice" | "analysis";

export type ProviderEntry = {
  id: string;
  vendor: "OpenAI" | "Google" | "Other";
  model: string;
  /** Cheap draft tier used for previews before the user approves the concept. */
  draft?: boolean;
};

export const PROVIDERS: Record<Capability, ProviderEntry[]> = {
  text: [
    { id: "openai-primary", vendor: "OpenAI", model: "openai/gpt-5.6-terra" },
    { id: "gemini-fallback", vendor: "Google", model: "google/gemini-3.8-flash" },
    { id: "openai-cheap", vendor: "OpenAI", model: "openai/gpt-5.6-luna", draft: true },
  ],
  analysis: [
    { id: "gemini-video", vendor: "Google", model: "google/gemini-3.8-flash" },
    { id: "gemini-pro", vendor: "Google", model: "google/gemini-3.1-pro-preview" },
  ],
  image: [
    { id: "gemini-image-fast", vendor: "Google", model: "google/gemini-3.1-flash-image", draft: true },
    { id: "gemini-image-pro", vendor: "Google", model: "google/gemini-3-pro-image" },
  ],
  video: [
    { id: "seedance-2-5", vendor: "Other", model: "bytedance/dreamina-seedance-2-5" },
    { id: "gemini-omni", vendor: "Google", model: "google/gemini-omni-1.1-flash" },
    { id: "veo-lite", vendor: "Google", model: "google/veo-3.1-lite" },
  ],
  voice: [{ id: "openai-tts", vendor: "OpenAI", model: "openai/gpt-4o-mini-tts" }],
};

function apiKey() {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("AI is not configured yet (missing LOVABLE_API_KEY).");
  return key;
}

export class AiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function gatewayFetch(path: string, body: unknown) {
  const res = await fetch(`${GATEWAY}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const raw = await res.text();
    let message = raw.slice(0, 500);
    try {
      const parsed = JSON.parse(raw);
      message = parsed.message ?? parsed.error?.message ?? message;
    } catch {
      /* keep raw */
    }
    throw new AiError(message || `AI request failed (${res.status})`, res.status);
  }
  return res;
}

/** Terminal statuses must never be retried on another provider or the same one. */
function isTerminal(error: unknown) {
  return error instanceof AiError && [400, 401, 402, 403].includes(error.status);
}

async function withFallback<T>(
  capability: Capability,
  run: (provider: ProviderEntry) => Promise<T>,
  opts: { preferDraft?: boolean | undefined } = {},
): Promise<{ result: T; provider: ProviderEntry }> {
  const list = [
    ...(capability === "video"
      ? PROVIDERS.video.filter(
          (p) => !p.model.startsWith("bytedance/") || !!process.env["ARK_API_KEY"],
        )
      : PROVIDERS[capability]),
  ].sort((a, b) =>
    opts.preferDraft ? Number(!!b.draft) - Number(!!a.draft) : 0,
  );
  let lastError: unknown;
  for (const provider of list) {
    try {
      return { result: await run(provider), provider };
    } catch (error) {
      lastError = error;
      // Credit, auth and bad-request failures repeat on every provider.
      if (error instanceof AiError && [401, 402, 403].includes(error.status)) throw error;
      if (isTerminal(error) && list.indexOf(provider) === list.length - 1) throw error;
      console.error(`[ai] ${capability} provider ${provider.id} failed:`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`All ${capability} providers failed`);
}

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "video_url"; video_url: { url: string } };

/** Chat text generation with JSON parsing and provider fallback. */
export async function generateJson<T>({
  system,
  content,
  capability = "text",
  preferDraft,
}: {
  system: string;
  content: string | ContentBlock[];
  capability?: Capability;
  preferDraft?: boolean;
}): Promise<{ data: T; provider: ProviderEntry }> {
  const { result, provider } = await withFallback<T>(
    capability,
    async (p) => {
      const res = await gatewayFetch("/chat/completions", {
        model: p.model,
        ...(p.model.startsWith("openai/gpt-5.6") ? { reasoning_effort: "none" } : {}),
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
        response_format: { type: "json_object" },
      });
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = json.choices?.[0]?.message?.content ?? "";
      return parseJson<T>(text);
    },
    { preferDraft },
  );
  return { data: result, provider };
}

function parseJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error("The AI response could not be read. Try generating again.");
  }
}

/** Image generation. Returns raw bytes plus the provider that served it. */
export async function generateImage({
  prompt,
  draft = true,
}: {
  prompt: string;
  draft?: boolean;
}): Promise<{ bytes: Uint8Array; contentType: string; provider: ProviderEntry }> {
  const { result, provider } = await withFallback(
    "image",
    async (p) => {
      const res = await gatewayFetch("/images/generations", {
        model: p.model,
        messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
        modalities: ["image", "text"],
      });
      const json = (await res.json()) as {
        data?: { b64_json?: string; url?: string }[];
        choices?: { message?: { images?: { image_url?: { url?: string } }[] } }[];
      };
      const b64 = json.data?.[0]?.b64_json;
      if (b64) return { bytes: decodeBase64(b64), contentType: "image/png" };
      const url = json.data?.[0]?.url ?? json.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (!url) throw new Error("Image provider returned no image");
      if (url.startsWith("data:")) {
        const [head, data] = url.split(",");
        return {
          bytes: decodeBase64(data ?? ""),
          contentType: head?.slice(5).split(";")[0] || "image/png",
        };
      }
      const fetched = await fetch(url);
      return {
        bytes: new Uint8Array(await fetched.arrayBuffer()),
        contentType: fetched.headers.get("content-type") ?? "image/png",
      };
    },
    { preferDraft: draft },
  );
  return { ...result, provider };
}

/** Text to speech. Returns MP3 bytes. */
export async function generateSpeech({
  text,
  voice,
}: {
  text: string;
  voice: string;
}): Promise<{ bytes: Uint8Array; provider: ProviderEntry }> {
  const { result, provider } = await withFallback("voice", async (p) => {
    const res = await gatewayFetch("/audio/speech", {
      model: p.model,
      input: text,
      voice,
      response_format: "mp3",
    });
    return new Uint8Array(await res.arrayBuffer());
  });
  return { bytes: result, provider };
}

/** Starts an async video generation job. Returns the gateway job id. */
export async function startVideoJob({
  prompt,
  seconds = 8,
  resolution = "720p",
  aspectRatio = "9:16",
}: {
  prompt: string;
  seconds?: number;
  resolution?: "360p" | "720p" | "1080p";
  aspectRatio?: "16:9" | "9:16";
}): Promise<{ id: string; provider: ProviderEntry }> {
  const { result, provider } = await withFallback("video", async (p) => {
    if (p.model.startsWith("bytedance/")) {
      const { startSeedanceJob, seedanceEnabled } = await import("./seedance.server");
      if (!seedanceEnabled()) throw new Error("Seedance is not connected yet.");
      return startSeedanceJob({ prompt, seconds, resolution, aspectRatio });
    }
    const body = p.model.includes("omni")
      ? {
          model: p.model,
          input: prompt,
          response_format: {
            type: "video",
            resolution,
            duration: `${seconds}s`,
            aspect_ratio: aspectRatio,
          },
        }
      : {
          model: p.model,
          instances: [{ prompt }],
          parameters: {
            durationSeconds: 8,
            resolution: resolution === "360p" ? "720p" : resolution,
            sampleCount: 1,
            aspectRatio,
            generateAudio: true,
          },
        };
    const res = await gatewayFetch("/videos", body);
    const json = (await res.json()) as { id?: string };
    if (!json.id) throw new Error("Video provider returned no job id");
    return json.id;
  });
  return { id: result, provider };
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Continues an already generated MP4 with new seconds of footage.
 * Only the latest-generation model supports this, so no provider fallback:
 * the finished job returns the FULL merged video (source + new seconds).
 */
/** Seedance is only offered once its key exists, so the list stays honest. */
export function availableVideoProviders() {
  return PROVIDERS.video.filter(
    (p) => !p.model.startsWith("bytedance/") || !!process.env["ARK_API_KEY"],
  );
}

export async function startVideoExtension({
  videoBytes,
  prompt,
  seconds = 8,
  resolution = "720p",
}: {
  videoBytes: Uint8Array;
  prompt: string;
  seconds?: number;
  resolution?: "360p" | "720p" | "1080p";
}): Promise<{ id: string; provider: ProviderEntry }> {
  const provider =
    PROVIDERS.video.find((p) => p.model.includes("omni")) ?? (PROVIDERS.video[0] as ProviderEntry);
  const res = await gatewayFetch("/videos", {
    model: provider.model,
    input: [
      { type: "text", text: prompt },
      { type: "video", data: toBase64(videoBytes), mime_type: "video/mp4" },
    ],
    response_format: { type: "video", resolution, duration: `${seconds}s` },
    generation_config: { video_config: { task: "extend" } },
  });
  const json = (await res.json()) as { id?: string };
  if (!json.id) throw new Error("Video provider returned no job id");
  return { id: json.id, provider };
}

export async function getVideoJob(id: string) {
  if (id.startsWith("seedance:")) {
    const { getSeedanceJob } = await import("./seedance.server");
    return getSeedanceJob(id);
  }
  const res = await fetch(`${GATEWAY}/videos/${id}`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!res.ok) throw new AiError(await res.text(), res.status);
  return (await res.json()) as {
    status: string;
    progress?: number;
    error?: { code?: string; message?: string };
  };
}

export async function downloadVideo(id: string) {
  if (id.startsWith("seedance:")) {
    const { downloadSeedanceVideo } = await import("./seedance.server");
    return downloadSeedanceVideo(id);
  }
  const res = await fetch(`${GATEWAY}/videos/${id}/content`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!res.ok) throw new AiError("Could not download the generated video", res.status);
  return new Uint8Array(await res.arrayBuffer());
}

export function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function providerSummary() {
  return Object.entries(PROVIDERS).map(([capability, list]) => ({
    capability,
    providers: list.map((p, i) => ({
      ...p,
      role: i === 0 ? "Primary" : `Fallback ${i}`,
    })),
  }));
}
