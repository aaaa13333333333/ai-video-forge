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
const STYLES = [
  "Motivational",
  "Educational",
  "Viral Social",
  "Faceless",
  "Cinematic",
  "News",
] as const;
const QUALITY = ["Draft 360p", "HD 720p", "Full 1080p"] as const;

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
  const startRenders = useServerFn(startBatchRender);
  const tickRenders = useServerFn(tickBatchRender);
  const loadQueue = useServerFn(getRenderQueue);

  const [topic, setTopic] = useState("Personal finance");
  const [ideaCount, setIdeaCount] = useState("10 ideas");
  const [batchSize, setBatchSize] = useState("10 videos");
  const [platform, setPlatform] = useState("TikTok");
  const [style, setStyle] = useState("Motivational");
  const [quality, setQuality] = useState<string>("Draft 360p");
  const [series, setSeries] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [batch, setBatch] = useState<string | null>(null);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [rendering, setRendering] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const queue = useQuery({ queryKey: ["factory-projects"], queryFn: () => fetchProjects({}) });

  // Keep advancing the whole batch: every render in flight moves forward per tick.
  const pump = useCallback(
    async (id: string) => {
      try {
        const r = await tickRenders({ data: { batch: id } });
        setItems(r.items);
        if (r.done) {
          setRendering(false);
          const ok = r.items.filter((i) => i.status === "completed").length;
          if (r.items.length) toast.success(`${ok} of ${r.items.length} videos rendered and saved`);
          queue.refetch();
          return;
        }
        setRendering(true);
        timer.current = setTimeout(() => void pump(id), 9000);
      } catch (e) {
        setRendering(false);
        toast.error(e instanceof Error ? e.message : "Rendering stopped");
      }
    },
    [tickRenders, queue],
  );

  // Resume an unfinished queue after a reload.
  useEffect(() => {
    let alive = true;
    loadQueue({ data: {} }).then((r) => {
      if (!alive || !r.batch) return;
      setBatch(r.batch);
      setItems(r.items);
      if (!r.done) void pump(r.batch);
    });
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ideasRun = useMutation({
    mutationFn: () =>
      makeIdeas({ data: { topic, count: Number(ideaCount.split(" ")[0]), platform } }),
    onSuccess: (r) => {
      setIdeas(r.ideas);
      setPicked(r.ideas.slice(0, 10).map((i) => i.title));
      toast.success(`${r.ideas.length} ideas ready — pick the ones to produce`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not generate ideas"),
  });

  const trendsRun = useMutation({
    mutationFn: () => makeTrends({ data: { topic } }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not load suggestions"),
  });

  const batchRun = useMutation({
    mutationFn: async (list: string[]) => {
      const written = await runBatch({
        data: {
          ideas: list,
          platform,
          style,
          ...(series.trim() ? { series: series.trim() } : {}),
        },
      });
      const ids = written.results
        .map((r) => ("projectId" in r ? (r.projectId as string) : null))
        .filter((id): id is string => !!id);
      if (!ids.length) throw new Error("No videos could be written");
      const started = await startRenders({
        data: {
          projectIds: ids,
          quality: quality.startsWith("Draft")
            ? "draft"
            : quality.startsWith("Full")
              ? "full"
              : "hd",
        },
      });

      return { written: ids.length, total: written.results.length, ...started };
    },
    onSuccess: (r) => {
      setBatch(r.batch);
      setRendering(true);
      toast.success(`${r.written} of ${r.total} videos written — rendering ${r.queued} now`);
      queue.refetch();
      void pump(r.batch);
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

  const done = items.filter((i) => i.status === "completed").length;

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
            <Button
              variant="outline"
              size="lg"
              disabled={trendsRun.isPending}
              onClick={() => trendsRun.mutate()}
            >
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
              <Field label="Render quality">
                <ChipGroup options={QUALITY} value={quality} onChange={setQuality} />
                <p className="text-xs text-muted-foreground">
                  Draft is cheapest for checking ideas. Full 1080p is the version you publish.
                </p>
              </Field>
              <Button
                size="lg"
                className="w-full"
                disabled={batchRun.isPending || rendering}
                onClick={startBatch}
              >
                {batchRun.isPending
                  ? "Writing your batch…"
                  : rendering
                    ? "Rendering in progress…"
                    : `🚀 Produce and render ${batchSize}`}
              </Button>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Render queue</h2>
              {items.length ? (
                <span className="text-xs text-muted-foreground">
                  {done} of {items.length} done
                </span>
              ) : null}
            </div>
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No videos rendering. Produce a batch and every video renders here, up to three at a
                time, each saved to your library when it finishes.
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((item) => (
                  <li key={item.jobId} className="rounded-xl border border-border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <Link
                        to="/project/$id"
                        params={{ id: item.projectId }}
                        className="truncate text-sm font-semibold hover:text-primary"
                      >
                        {item.title}
                      </Link>
                      <StatusPill
                        status={
                          item.status === "completed"
                            ? "Rendered"
                            : item.status === "failed"
                              ? "Failed"
                              : item.status === "queued"
                                ? "Queued"
                                : "Rendering"
                        }
                      />
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full transition-all ${
                          item.status === "failed" ? "bg-destructive" : "bg-primary"
                        }`}
                        style={{ width: `${item.status === "completed" ? 100 : item.progress}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{queueLabel(item)}</span>
                      {item.url ? (
                        <a
                          href={item.url}
                          download
                          className="font-semibold text-primary underline"
                        >
                          Download
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-4 text-lg">Projects</h2>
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
