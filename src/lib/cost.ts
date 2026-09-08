/**
 * Estimated credit cost of a render.
 *
 * The provider bills video by the second at a rate that depends on the model and
 * the resolution. We read those rates live from the AI gateway model listing
 * (see pricing.functions.ts) and fall back to the table below when the listing
 * cannot be reached. Costs are always presented as estimates.
 */

/** Rough conversion between gateway usage in USD and credits shown to the user. */
export const CREDIT_USD = 0.01;

export type Rates = Record<string, Partial<Record<string, number>>>;

/** USD per second of finished video, used when the live listing is unavailable. */
export const FALLBACK_RATES: Rates = {
  "google/gemini-omni-1.1-flash": { "360p": 0.033, "720p": 0.1, "1080p": 0.2, "4k": 0.3 },
  "google/veo-3.1-lite": { "720p": 0.05, "1080p": 0.08 },
  "google/veo-3.1-fast": { "720p": 0.1, "1080p": 0.12, "4k": 0.3 },
  "google/veo-3.1": { "720p": 0.4, "1080p": 0.4, "4k": 0.6 },
};

const DEFAULT_MODEL = "google/gemini-omni-1.1-flash";
/** Scene length used when a stored video has no recorded duration. */
const DEFAULT_SCENE_SECONDS = 6;

export function ratePerSecond(rates: Rates, model: string | null, resolution: string | null) {
  const table = rates[model ?? DEFAULT_MODEL] ?? FALLBACK_RATES[DEFAULT_MODEL] ?? {};
  const res = resolution ?? "720p";
  const known = table[res];
  if (known && known > 0) return known;
  const base = table["720p"] ?? 0.1;
  if (res === "360p") return base / 3;
  if (res === "1080p") return base * 2;
  if (res === "4k") return base * 3;
  return base;
}

export type CostInput = {
  model?: string | null;
  resolution?: string | null;
  /** Total seconds of finished video, when it was recorded. */
  seconds?: number | null;
  /** Number of rendered scenes, used to estimate length when seconds are missing. */
  scenes?: number | null;
};

export type CostEstimate = { credits: number; usd: number; seconds: number; exact: boolean };

/** Estimates what one finished video cost to render. */
export function estimateCost(input: CostInput, rates: Rates = FALLBACK_RATES): CostEstimate {
  const exact = typeof input.seconds === "number" && input.seconds > 0;
  const seconds = exact
    ? (input.seconds as number)
    : Math.max(1, (input.scenes ?? 1) * DEFAULT_SCENE_SECONDS);
  const usd = seconds * ratePerSecond(rates, input.model ?? null, input.resolution ?? null);
  return { credits: usd / CREDIT_USD, usd, seconds, exact };
}

/** Reads the cost inputs a finished video stored on its library entry. */
export function costFromMeta(meta: unknown): CostInput | null {
  const m = meta as Record<string, unknown> | null;
  if (!m) return null;
  const has = m["resolution"] ?? m["scenes"] ?? m["seconds"];
  if (has === undefined) return null;
  return {
    model: typeof m["model"] === "string" ? m["model"] : null,
    resolution: typeof m["resolution"] === "string" ? m["resolution"] : null,
    seconds: typeof m["seconds"] === "number" ? m["seconds"] : null,
    scenes: typeof m["scenes"] === "number" ? m["scenes"] : null,
  };
}

export function formatCredits(credits: number) {
  if (credits >= 10) return `${Math.round(credits)}`;
  if (credits >= 1) return credits.toFixed(1);
  return credits.toFixed(2);
}
