import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { generateIdeas, generateTrends, batchGenerate, type Idea } from "@/lib/factory.functions";
import { listProjects } from "@/lib/library.functions";
import { startBatchRender, tickBatchRender, getRenderQueue } from "@/lib/render.functions";

type QueueItem = Awaited<ReturnType<typeof tickBatchRender>>["items"][number];

export const Route = createFileRoute("/factory")({
  head: () => ({
    meta: [
      { title: "AI Content Factory — Batch Video Production | Mr Clipper" },
      {
        name: "description",
        content:
          "Enter one topic and produce a batch of scripts, hooks, videos, titles, descriptions, hashtags and thumbnails into a production queue.",
      },
      { property: "og:title", content: "AI Content Factory — Batch Video Production" },
      {
        property: "og:description",
        content:
          "Batch generation, series mode and a live production queue for high-volume short-form content.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Factory />
    </RequireAuth>
  ),
});

const IDEA_COUNTS = ["5 ideas", "10 ideas", "25 ideas"] as const;
const BATCH = ["3 videos", "5 videos", "10 videos"] as const;
const PLATFORMS = ["TikTok", "YouTube Shorts", "Instagram Reels", "YouTube", "LinkedIn"] as const;
const STYLES = ["Motivational", "Educational", "Viral Social", "Faceless", "Cinematic", "News"] as const;
const QUALITY = ["Draft 360p", "Final 720p"] as const;

function queueLabel(item: QueueItem) {
  if (item.status === "completed") return "Saved to library";
  if (item.status === "failed") return item.error ?? "Failed";
  if (item.status === "queued") return "Waiting for a slot";
  return `Rendering scene ${item.step + 1} of ${item.total || 1}`;
}

function Factory() {
  const makeIdeas = useServerFn(generateIdeas);
  const makeTrends = useServerFn(generateTrends);
  const runBatch = useServerFn(batchGenerate);
  const fetchProjects = useServerFn(listProjects);

  const [topic, setTopic] = useState("Personal finance");
  const [ideaCount, setIdeaCount] = useState("10 ideas");
  const [batchSize, setBatchSize] = useState("3 videos");
  const [platform, setPlatform] = useState("TikTok");
  const [style, setStyle] = useState("Motivational");
  const [series, setSeries] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [picked, setPicked] = useState<string[]>([]);

  const queue = useQuery({ queryKey: ["factory-projects"], queryFn: () => fetchProjects({}) });

  const ideasRun = useMutation({
    mutationFn: () =>
      makeIdeas({ data: { topic, count: Number(ideaCount.split(" ")[0]), platform } }),
    onSuccess: (r) => {
      setIdeas(r.ideas);
      setPicked(r.ideas.slice(0, 3).map((i) => i.title));
      toast.success(`${r.ideas.length} ideas ready — pick the ones to produce`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not generate ideas"),
  });

  const trendsRun = useMutation({
    mutationFn: () => makeTrends({ data: { topic } }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not load suggestions"),
  });

  const batchRun = useMutation({
    mutationFn: (list: string[]) =>
      runBatch({
        data: {
          ideas: list,
          platform,
          style,
          ...(series.trim() ? { series: series.trim() } : {}),
        },
      }),
    onSuccess: (r) => {
      const ok = r.results.filter((x) => x.projectId).length;
      toast.success(`${ok} of ${r.results.length} videos written into your projects`);
      queue.refetch();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Batch failed"),
  });

  const toggle = (title: string) =>
    setPicked((p) => (p.includes(title) ? p.filter((x) => x !== title) : [...p, title]));

  const startBatch = () => {
    const limit = Number(batchSize.split(" ")[0]);
    const list = (picked.length ? picked : ideas.map((i) => i.title)).slice(0, limit);
    if (!list.length) {
      toast.error("Generate some ideas first, then pick the ones you want.");
      return;
    }
    batchRun.mutate(list);
  };

  return (
    <AppShell>
      <PageHead
        eyebrow="AI Content Factory"
        title="Many videos from one topic"
        subtitle="Give Mr Clipper a topic and it writes a batch of full videos — hooks, scripts, scenes, titles, descriptions and hashtags — straight into your projects."
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="space-y-6">
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="topic">
              Topic or niche
            </label>
            <input
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-input bg-background px-4 py-3.5 outline-none focus:border-primary"
            />
          </div>
          <Field label="How many ideas">
            <ChipGroup options={IDEA_COUNTS} value={ideaCount} onChange={setIdeaCount} />
          </Field>
          <Field label="Platform">
            <ChipGroup options={PLATFORMS} value={platform} onChange={setPlatform} />
          </Field>
          <Field label="Style">
            <ChipGroup options={STYLES} value={style} onChange={setStyle} />
          </Field>
          <Field label="Series mode">
            <input
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              placeholder="e.g. 30 Days of Business Tips"
              className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
            />
            <p className="text-xs text-muted-foreground">
              Episodes keep the same voice, style and caption look.
            </p>
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" disabled={ideasRun.isPending} onClick={() => ideasRun.mutate()}>
              {ideasRun.isPending ? "Thinking…" : "💡 Generate ideas"}
            </Button>
            <Button variant="outline" size="lg" disabled={trendsRun.isPending} onClick={() => trendsRun.mutate()}>
              {trendsRun.isPending ? "Looking…" : "📈 Suggest angles"}
            </Button>
          </div>

          {ideas.length > 0 && (
            <div className="space-y-3">
              <Field label={`Ideas — ${picked.length} selected`}>
                <ul className="space-y-2">
                  {ideas.map((i) => (
                    <li key={i.title}>
                      <button
                        onClick={() => toggle(i.title)}
                        className={`w-full rounded-xl border p-3 text-left text-sm transition-all ${
                          picked.includes(i.title)
                            ? "border-primary bg-primary/10"
                            : "border-border hover:bg-secondary"
                        }`}
                      >
                        <span className="block font-semibold">{i.title}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">{i.angle}</span>
                        <span className="mt-1 block text-xs text-primary">“{i.hook}”</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Field>
              <Field label="Batch size">
                <ChipGroup options={BATCH} value={batchSize} onChange={setBatchSize} />
              </Field>
              <Button size="lg" className="w-full" disabled={batchRun.isPending} onClick={startBatch}>
                {batchRun.isPending ? "Producing… this can take a minute" : `🚀 Produce ${batchSize}`}
              </Button>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <h2 className="mb-4 text-lg">Production queue</h2>
            {batchRun.isPending && (
              <p className="mb-3 text-sm text-primary">Writing your batch — keep this page open.</p>
            )}
            {(queue.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing produced yet.</p>
            ) : (
              <ul className="space-y-2">
                {(queue.data ?? []).slice(0, 12).map((p) => (
                  <li key={p.id as string}>
                    <Link
                      to="/project/$id"
                      params={{ id: p.id as string }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-sm hover:bg-secondary"
                    >
                      <span className="truncate">{p.title as string}</span>
                      <StatusPill status={String(p.status ?? "Draft")} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-lg">Trend assistant</h2>
            {trendsRun.data ? (
              <div className="space-y-3 text-sm">
                {trendsRun.data.trends.map((t) => (
                  <div key={t.topic} className="rounded-xl border border-border p-3">
                    <div className="font-semibold">{t.topic}</div>
                    <div className="mt-1 text-muted-foreground">Why it may matter: {t.why}</div>
                    <div className="mt-1 text-primary">Suggested hook: “{t.hook}”</div>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  Suggestions only — no video is guaranteed to go viral.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Tap “Suggest angles” to get fresh angles for {topic || "your niche"}.
              </p>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
