import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { getInsights } from "@/lib/insights.functions";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Video & Clip Performance | Mr Clipper" },
      {
        name: "description",
        content:
          "See which hooks, styles, lengths and platforms your videos perform best on across your library.",
      },
      { property: "og:title", content: "Analytics — Video & Clip Performance" },
      { property: "og:description", content: "Hooks, styles, lengths and platforms compared." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Analytics />
    </RequireAuth>
  ),
});

function Bars({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card>
      <h2 className="mb-4 text-lg">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing here yet.</p>
      ) : (
        <div className="space-y-3">
          {rows.slice(0, 8).map((r) => (
            <div key={r.label}>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="truncate">{r.label}</span>
                <span className="text-muted-foreground">{r.count}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Analytics() {
  const load = useServerFn(getInsights);
  const { data, isLoading } = useQuery({ queryKey: ["insights"], queryFn: () => load({}) });

  const t = data?.totals;

  return (
    <AppShell>
      <PageHead
        eyebrow="Analytics"
        title="What you've made"
        subtitle="Your real production numbers, grouped by platform, style, length and job type."
      />

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Crunching your numbers…</p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Projects", t?.projects ?? 0],
              ["Videos created", t?.createProjects ?? 0],
              ["Clip projects", t?.clipProjects ?? 0],
              ["Clips found", t?.clips ?? 0],
              ["Scenes written", t?.scenes ?? 0],
              ["Scene visuals", t?.sceneVisuals ?? 0],
              ["Scene videos", t?.sceneVideos ?? 0],
              ["Library assets", t?.assets ?? 0],
            ].map(([label, value]) => (
              <Card key={String(label)}>
                <div className="text-3xl font-semibold text-primary">{String(value)}</div>
                <div className="mt-1 text-sm text-muted-foreground">{String(label)}</div>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <div className="text-2xl font-semibold">{t?.last30 ?? 0}</div>
              <div className="mt-1 text-sm text-muted-foreground">Projects in the last 30 days</div>
            </Card>
            <Card>
              <div className="text-2xl font-semibold">{t?.avgClipSeconds ?? 0}s</div>
              <div className="mt-1 text-sm text-muted-foreground">Average clip length</div>
            </Card>
            <Card>
              <div className="text-2xl font-semibold">{t?.avgClipScore ?? 0}</div>
              <div className="mt-1 text-sm text-muted-foreground">Average AI clip score</div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Bars title="By platform" rows={data?.byPlatform ?? []} />
            <Bars title="By style" rows={data?.byStyle ?? []} />
            <Bars title="By length" rows={data?.byLength ?? []} />
            <Bars title="By format" rows={data?.byFormat ?? []} />
            <Bars title="By status" rows={data?.byStatus ?? []} />
            <Bars title="Most used transitions" rows={data?.byTransition ?? []} />
          </div>

          <Card>
            <h2 className="mb-4 text-lg">Highest scoring clips</h2>
            {(data?.topClips ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Analyse a video in the AI Clipper to see this.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(data?.topClips ?? []).map((c) => (
                  <li
                    key={c.id as string}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5"
                  >
                    <span className="text-muted-foreground">
                      {Math.round(Number(c.start_s ?? 0))}s – {Math.round(Number(c.end_s ?? 0))}s
                    </span>
                    <span className="font-semibold text-primary">Score {String(c.score ?? "—")}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-sm text-muted-foreground">
            These are production numbers from your own library. Views and watch time appear once you connect
            your social accounts.
          </p>
        </div>
      )}
    </AppShell>
  );
}
