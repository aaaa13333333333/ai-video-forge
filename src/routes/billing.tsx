import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { getInsights } from "@/lib/insights.functions";

export const Route = createFileRoute("/billing")({
  head: () => ({
    meta: [
      { title: "Billing & Credits — Usage by Job Type | Mr Clipper" },
      {
        name: "description",
        content:
          "Track credits per job type: video generation, image generation, voice, processing, transcription, rendering and storage.",
      },
      { property: "og:title", content: "Billing & Credits — Usage by Job Type" },
      { property: "og:description", content: "Separate credit tracking for every AI operation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Billing />
    </RequireAuth>
  ),
});

/** Indicative credit weight per unit of work, used to show where usage goes. */
const WEIGHTS: Record<string, { label: string; credits: number }> = {
  VIDEO_GENERATION: { label: "AI video generation", credits: 40 },
  VIDEO_ANALYSIS: { label: "Video analysis & transcription", credits: 12 },
  IMAGE_GENERATION: { label: "Scene visuals & thumbnails", credits: 4 },
  VOICE_GENERATION: { label: "Voiceover", credits: 3 },
  SCRIPT_GENERATION: { label: "Scripts & scenes", credits: 2 },
};

function niceLabel(type: string) {
  return (
    WEIGHTS[type]?.label ??
    type
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/^./, (c) => c.toUpperCase())
  );
}

function Billing() {
  const load = useServerFn(getInsights);
  const { data, isLoading } = useQuery({ queryKey: ["insights"], queryFn: () => load({}) });

  const jobs = data?.jobsByType ?? [];
  const derived = [
    ...jobs.map((j) => ({
      label: niceLabel(j.label),
      units: j.count,
      credits: j.count * (WEIGHTS[j.label]?.credits ?? 2),
    })),
    {
      label: "Scripts & scenes",
      units: data?.totals.createProjects ?? 0,
      credits: (data?.totals.createProjects ?? 0) * 2,
    },
    {
      label: "Scene visuals & thumbnails",
      units: data?.totals.sceneVisuals ?? 0,
      credits: (data?.totals.sceneVisuals ?? 0) * 4,
    },
  ].filter((r) => r.units > 0);

  const merged = new Map<string, { label: string; units: number; credits: number }>();
  for (const r of derived) {
    const prev = merged.get(r.label);
    merged.set(
      r.label,
      prev ? { ...prev, units: prev.units + r.units, credits: prev.credits + r.credits } : r,
    );
  }
  const rows = [...merged.values()].sort((a, b) => b.credits - a.credits);
  const total = rows.reduce((a, b) => a + b.credits, 0);
  const max = Math.max(1, ...rows.map((r) => r.credits));

  return (
    <AppShell>
      <PageHead
        eyebrow="Billing"
        title="Credits & usage"
        subtitle="Every type of AI work is tracked separately, so you always know where credits go."
      />

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Adding up your usage…</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg">Usage this account</h2>
              <span className="text-sm text-muted-foreground">{total} credits used</span>
            </div>
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No AI work yet — create a video or clip one and usage shows up here.
              </p>
            ) : (
              rows.map((r) => (
                <div key={r.label}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span>{r.label}</span>
                    <span className="text-muted-foreground">
                      {r.units} × · {r.credits} credits
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(r.credits / max) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
            <p className="text-xs text-muted-foreground">
              Credit weights are indicative: heavier work like AI video generation costs more than a script.
            </p>
          </Card>

          <Card>
            <h2 className="mb-4 text-lg">Recent AI jobs</h2>
            {(data?.recentJobs ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing has run yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(data?.recentJobs ?? []).map((j) => (
                  <li
                    key={j.id as string}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{niceLabel(String(j.type))}</span>
                      <span className="block text-xs text-muted-foreground">
                        {new Date(j.created_at as string).toLocaleString()}
                      </span>
                    </span>
                    <StatusPill status={String(j.status ?? "Queued")} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  );
}
