import { useState } from "react";
import { Card } from "@/components/ui-kit";
import {
  DEFAULT_WEIGHTS,
  explainScore,
  scoreBadge,
  type FactorScores,
  type ScoreFactor,
} from "@/lib/clip-settings";

/** Big signature viral-score badge. Opens the full factor breakdown when clicked. */
export function ViralScore({
  score,
  scores,
  weights,
  size = "md",
}: {
  score: number | null | undefined;
  scores?: FactorScores;
  weights?: Record<ScoreFactor, number>;
  size?: "sm" | "md" | "lg";
}) {
  const [open, setOpen] = useState(false);
  const value = Math.round(Number(score) || 0);
  const badge = scoreBadge(value);
  const pad =
    size === "lg"
      ? "px-4 py-2 text-2xl"
      : size === "sm"
        ? "px-2 py-0.5 text-xs"
        : "px-3 py-1 text-sm";

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title={`Viral score ${value}/100 — ${badge.label}`}
        className={`inline-flex items-center gap-1.5 rounded-full bg-primary font-display text-primary-foreground ${pad}`}
      >
        <span>{badge.emoji}</span>
        <span>{value}</span>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setOpen(false)}
        >
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <ScoreBreakdown
              score={value}
              scores={scores ?? {}}
              weights={weights ?? DEFAULT_WEIGHTS}
            />
          </div>
        </div>
      )}
    </>
  );
}

export function ScoreBreakdown({
  score,
  scores,
  weights = DEFAULT_WEIGHTS,
}: {
  score: number;
  scores: FactorScores;
  weights?: Record<ScoreFactor, number>;
}) {
  const rows = explainScore(scores, weights);
  const strengths = rows.filter((r) => r.value >= 80).slice(0, 4);
  const weak = [...rows]
    .sort((a, b) => a.value - b.value)
    .filter((r) => r.value < 65)
    .slice(0, 3);

  return (
    <Card className="space-y-4">
      <div className="flex items-baseline gap-2">
        <span className="font-display text-4xl text-primary">{score}</span>
        <span className="text-sm text-muted-foreground">/ 100 viral score</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          This clip was made before per-factor scoring. Re-run Auto Clip to get a full breakdown.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.factor} className="flex items-center gap-3 text-sm">
              <span className="w-40 shrink-0 text-muted-foreground">{r.label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, r.value)}%` }}
                />
              </span>
              <span className="w-16 shrink-0 text-right font-mono text-xs">
                {r.value} · {r.weight}%
              </span>
            </li>
          ))}
        </ul>
      )}
      {strengths.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Why this clip scored well</h3>
          <p className="text-sm text-muted-foreground">
            {strengths.map((s) => s.label.toLowerCase()).join(", ")}.
          </p>
        </div>
      )}
      {weak.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">What holds it back</h3>
          <p className="text-sm text-muted-foreground">
            {weak.map((s) => s.label.toLowerCase()).join(", ")}.
          </p>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        The viral score predicts short-form potential from the content analysis. It is not a promise
        of views.
      </p>
    </Card>
  );
}

/** 🔥 Top viral clips leaderboard. */
export function ClipLeaderboard({
  clips,
}: {
  clips: {
    id: string;
    title: string | null;
    hook: string | null;
    viral_score?: number | null;
    score?: number | null;
  }[];
}) {
  const ranked = [...clips]
    .map((c) => ({ ...c, value: Number(c.viral_score ?? c.score ?? 0) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  if (!ranked.length) return null;
  return (
    <Card>
      <h2 className="mb-3 text-lg">🔥 Top viral clips</h2>
      <ol className="space-y-2 text-sm">
        {ranked.map((c, i) => (
          <li key={c.id} className="flex items-center gap-3">
            <span className="w-5 text-muted-foreground">{i + 1}</span>
            <span className="font-display text-primary">
              {scoreBadge(c.value).emoji} {c.value}
            </span>
            <span className="truncate">{c.title || c.hook || "Untitled clip"}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
