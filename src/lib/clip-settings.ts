/**
 * Clipping settings — the single source of truth for the whole clipping pipeline.
 *
 * These values are saved per creator (defaults), per project (overrides) and per
 * preset, and are consumed by the AI analysis prompt, the candidate filter, the
 * viral-score engine and the renderer. Anything the AI can decide accepts "AI Auto".
 */

export const AI_AUTO = "AI Auto";

export type ScoreFactor =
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

export const FACTOR_LABELS: Record<ScoreFactor, string> = {
  hook: "Hook strength",
  retention: "Retention potential",
  emotion: "Emotional impact",
  story: "Story quality",
  value: "Value density",
  pacing: "Pacing",
  visual: "Visual engagement",
  topic: "Topic relevance",
  audio: "Audio & transcript quality",
  social: "Social suitability",
};

/** AI-balanced default weighting. Always sums to exactly 100. */
export const DEFAULT_WEIGHTS: Record<ScoreFactor, number> = {
  hook: 20,
  retention: 20,
  emotion: 10,
  story: 10,
  value: 10,
  pacing: 10,
  visual: 5,
  topic: 5,
  audio: 5,
  social: 5,
};

export type ClipSettings = {
  mode: string;
  automation: string;
  discovery: string;
  clipCount: number | "ai";
  minQuality: number;
  minViral: number;
  minDuration: number;
  maxDuration: number;
  lengthStrategy: string;
  structures: string[];
  hookStrength: string;
  hookPosition: string;
  hookAngles: string[];
  hookVariations: number;
  pacing: string;
  removeDead: string;
  removeRepetition: string;
  removeFillers: string;
  priorities: string[];
  instruction: string;
  speakerFocus: string;
  ratio: string;
  captions: string;
  captionAnimation: string;
  highlightWords: string;
  broll: string;
  audioEnhance: string;
  silence: string;
  enhancement: string;
  transitions: string;
  effects: string;
  speed: string;
  platforms: string[];
  quality: string;
  useBrandKit: boolean;
  weights: Record<ScoreFactor, number>;
};

export const DEFAULT_SETTINGS: ClipSettings = {
  mode: AI_AUTO,
  automation: "Auto-Pilot",
  discovery: AI_AUTO,
  clipCount: "ai",
  minQuality: 60,
  minViral: 70,
  minDuration: 15,
  maxDuration: 60,
  lengthStrategy: "AI Optimized",
  structures: [AI_AUTO],
  hookStrength: AI_AUTO,
  hookPosition: "AI Decides",
  hookAngles: ["Curiosity", "Emotion", "Bold Statement"],
  hookVariations: 3,
  pacing: AI_AUTO,
  removeDead: AI_AUTO,
  removeRepetition: AI_AUTO,
  removeFillers: AI_AUTO,
  priorities: [],
  instruction: "",
  speakerFocus: AI_AUTO,
  ratio: "9:16",
  captions: "Dynamic",
  captionAnimation: "Word-by-word",
  highlightWords: AI_AUTO,
  broll: AI_AUTO,
  audioEnhance: AI_AUTO,
  silence: AI_AUTO,
  enhancement: "Natural",
  transitions: AI_AUTO,
  effects: "Minimal",
  speed: AI_AUTO,
  platforms: ["TikTok", "YouTube Shorts", "Instagram Reels"],
  quality: "High Quality",
  useBrandKit: true,
  weights: { ...DEFAULT_WEIGHTS },
};

export const CLIP_MODES = [
  AI_AUTO,
  "Viral",
  "Podcast",
  "Educational",
  "Comedy",
  "Business",
  "Gaming",
  "Interview",
  "News",
  "Finance",
  "Storytelling",
  "Custom",
] as const;

export const PRIORITIES = [
  "Funny moments",
  "Emotional moments",
  "Surprising moments",
  "Controversial moments",
  "Educational insights",
  "Strong opinions",
  "Stories",
  "Life lessons",
  "Business advice",
  "Money insights",
  "Inspirational moments",
  "Debates",
  "Reactions",
  "Punchlines",
  "Questions & answers",
  "Product mentions",
  "Tutorial moments",
] as const;

export const STRUCTURES = [
  AI_AUTO,
  "Strong Hook → Value",
  "Hook → Story → Payoff",
  "Question → Answer",
  "Problem → Solution",
  "Setup → Punchline",
  "Storytelling",
  "Educational",
  "Emotional",
  "Controversial",
  "Motivational",
  "Opinion",
  "Tutorial",
  "Interview",
] as const;

export const PRESETS: { name: string; emoji: string; settings: Partial<ClipSettings> }[] = [
  {
    name: "Viral TikTok",
    emoji: "🔥",
    settings: {
      mode: "Viral",
      minDuration: 15,
      maxDuration: 45,
      ratio: "9:16",
      captions: "Viral",
      pacing: "Fast",
      hookStrength: "High",
      minViral: 80,
      platforms: ["TikTok"],
    },
  },
  {
    name: "Podcast Shorts",
    emoji: "🎙",
    settings: {
      mode: "Podcast",
      minDuration: 30,
      maxDuration: 60,
      captions: "Dynamic",
      speakerFocus: "Detect All Speakers",
      silence: "Medium",
      structures: ["Question → Answer", "Strong Hook → Value"],
    },
  },
  {
    name: "Educational",
    emoji: "📚",
    settings: {
      mode: "Educational",
      minDuration: 45,
      maxDuration: 90,
      captions: "Standard",
      pacing: "Natural",
      effects: "None",
      structures: ["Educational", "Problem → Solution"],
      weights: { ...DEFAULT_WEIGHTS, value: 20, hook: 15, emotion: 5 },
    },
  },
  {
    name: "Comedy",
    emoji: "😂",
    settings: {
      mode: "Comedy",
      minDuration: 15,
      maxDuration: 45,
      pacing: "Fast",
      structures: ["Setup → Punchline"],
      priorities: ["Funny moments", "Punchlines", "Reactions"],
    },
  },
  {
    name: "Business",
    emoji: "💼",
    settings: {
      mode: "Business",
      minDuration: 30,
      maxDuration: 60,
      captions: "Clean" as string,
      hookStrength: "High",
      effects: "Minimal",
      priorities: ["Business advice", "Money insights", "Strong opinions"],
    },
  },
];

export function mergeSettings(...layers: (Partial<ClipSettings> | null | undefined)[]): ClipSettings {
  const merged = { ...DEFAULT_SETTINGS };
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined || value === null) continue;
      (merged as Record<string, unknown>)[key] = value;
    }
  }
  merged.weights = normalizeWeights({ ...DEFAULT_WEIGHTS, ...(merged.weights ?? {}) });
  return merged;
}

/** Weights must always total exactly 100. */
export function normalizeWeights(weights: Record<ScoreFactor, number>): Record<ScoreFactor, number> {
  const keys = Object.keys(DEFAULT_WEIGHTS) as ScoreFactor[];
  const clean = keys.map((k) => Math.max(0, Number(weights[k]) || 0));
  const total = clean.reduce((a, b) => a + b, 0);
  if (!total) return { ...DEFAULT_WEIGHTS };
  const scaled = clean.map((v) => Math.round((v / total) * 100));
  let drift = 100 - scaled.reduce((a, b) => a + b, 0);
  for (let i = 0; drift !== 0 && i < scaled.length; i = (i + 1) % scaled.length) {
    const step = drift > 0 ? 1 : -1;
    if (scaled[i]! + step >= 0) {
      scaled[i] = scaled[i]! + step;
      drift -= step;
    }
    if (i === scaled.length - 1 && drift === 0) break;
  }
  return Object.fromEntries(keys.map((k, i) => [k, scaled[i]!])) as Record<ScoreFactor, number>;
}

export type FactorScores = Partial<Record<ScoreFactor, number>>;

/** Weighted viral score computed from the AI's per-factor analysis — never random. */
export function computeViralScore(
  scores: FactorScores,
  weights: Record<ScoreFactor, number> = DEFAULT_WEIGHTS,
): number {
  const keys = Object.keys(DEFAULT_WEIGHTS) as ScoreFactor[];
  let weighted = 0;
  let used = 0;
  for (const key of keys) {
    const value = Number(scores[key]);
    if (!Number.isFinite(value)) continue;
    const weight = Number(weights[key]) || 0;
    weighted += Math.min(100, Math.max(0, value)) * weight;
    used += weight;
  }
  if (!used) return 0;
  return Math.round(weighted / used);
}

/** Sorted factor list explaining what lifted or hurt a score. */
export function explainScore(scores: FactorScores, weights = DEFAULT_WEIGHTS) {
  return (Object.keys(FACTOR_LABELS) as ScoreFactor[])
    .filter((k) => Number.isFinite(Number(scores[k])))
    .map((k) => ({
      factor: k,
      label: FACTOR_LABELS[k],
      value: Math.round(Number(scores[k])),
      weight: weights[k],
    }))
    .sort((a, b) => b.value * b.weight - a.value * a.weight);
}

export function scoreBadge(score: number) {
  if (score >= 90) return { emoji: "🔥", label: "Publish first" };
  if (score >= 80) return { emoji: "🚀", label: "Strong" };
  if (score >= 70) return { emoji: "✅", label: "Solid" };
  return { emoji: "•", label: "Fair" };
}

/** Compact instruction block handed to the analysis model. */
export function settingsBrief(s: ClipSettings): string {
  const auto = (v: string) => (v === AI_AUTO ? "you decide" : v);
  const lines = [
    `Clip mode: ${auto(s.mode)}. Automation level: ${s.automation}.`,
    `Discovery aggressiveness: ${auto(s.discovery)}. Number of clips: ${s.clipCount === "ai" ? "you decide (3-10)" : s.clipCount}.`,
    `Clip length: ${s.minDuration}-${s.maxDuration} seconds, strategy ${s.lengthStrategy}. Never cut mid-sentence to hit a duration.`,
    `Preferred structures: ${s.structures.join(", ")}.`,
    `Hook strength: ${auto(s.hookStrength)}; hook position: ${s.hookPosition}; hook angles: ${s.hookAngles.join(", ")}; produce ${s.hookVariations} hook variations per clip without changing the speaker's meaning.`,
    `Pacing: ${auto(s.pacing)}. Remove dead air: ${auto(s.removeDead)}. Remove repetition: ${auto(s.removeRepetition)}. Remove filler words: ${auto(s.removeFillers)} (never break sentence meaning).`,
    s.priorities.length ? `Look especially for: ${s.priorities.join(", ")}.` : "",
    s.instruction ? `Creator's own instruction (highest priority when ranking): ${s.instruction}` : "",
    `Speaker focus: ${auto(s.speakerFocus)}. Target format: ${s.ratio}. Target platforms: ${s.platforms.join(", ")} — write per-platform metadata.`,
    `Captions: ${s.captions} with ${s.captionAnimation} animation; highlight key words: ${auto(s.highlightWords)}.`,
    `B-roll usage: ${auto(s.broll)} — only where it is semantically relevant.`,
    `Quality gate: only propose moments you would score above ${s.minQuality} for craft quality and ${s.minViral} for viral potential, but still list weaker candidates as rejected with a reason.`,
  ];
  return lines.filter(Boolean).join("\n");
}
