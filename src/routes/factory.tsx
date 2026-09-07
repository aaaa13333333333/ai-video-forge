import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field, StatusPill } from "@/components/ui-kit";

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
  component: Factory,
});

const COUNTS = ["5 videos", "10 videos", "25 videos", "50 videos"] as const;
const IDEA_BATCH = ["10 ideas", "50 ideas", "100 ideas"] as const;

const QUEUE = [
  { n: "1. Why your budget keeps failing", s: "Ready" },
  { n: "2. The 50/30/20 rule, explained", s: "Rendering" },
  { n: "3. 3 accounts everyone should have", s: "Generated" },
  { n: "4. Compound interest in 30 seconds", s: "Queued" },
  { n: "5. Debt snowball vs avalanche", s: "Queued" },
];

function Factory() {
  const [count, setCount] = useState("10 videos");
  const [ideas, setIdeas] = useState("10 ideas");

  return (
    <AppShell>
      <PageHead
        eyebrow="AI Content Factory"
        title="Many videos from one topic"
        subtitle="Give Mr Clipper a topic or niche and it produces a full batch — scripts, hooks, voiceovers, visuals, titles, descriptions, hashtags and thumbnails — straight into the production queue."
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="space-y-6">
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="topic">
              Topic or niche
            </label>
            <input
              id="topic"
              defaultValue="Personal finance"
              className="w-full rounded-xl border border-input bg-background px-4 py-3.5 outline-none focus:border-primary"
            />
          </div>
          <Field label="Batch size">
            <ChipGroup options={COUNTS} value={count} onChange={setCount} />
          </Field>
          <Field label="Series mode">
            <input
              placeholder="e.g. 30 Days of Business Tips"
              className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
            />
            <p className="text-xs text-muted-foreground">
              Episodes keep the same voice, visual style, branding, caption style and intro/outro.
            </p>
          </Field>
          <Field label="AI ideas">
            <ChipGroup options={IDEA_BATCH} value={ideas} onChange={setIdeas} />
            <p className="text-xs text-muted-foreground">
              Ideas are drawn from your niche, previous videos and chosen platforms.
            </p>
          </Field>
          <Button size="lg" className="w-full">
            🚀 Generate {count}
          </Button>
        </Card>

        <div className="space-y-5">
          <Card>
            <h2 className="mb-4 text-lg">Production queue</h2>
            <ul className="space-y-2">
              {QUEUE.map((q) => (
                <li
                  key={q.n}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-sm"
                >
                  <span className="truncate">{q.n}</span>
                  <StatusPill status={q.s} />
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="mb-3 text-lg">Trend assistant</h2>
            <div className="space-y-3 text-sm">
              {[
                {
                  t: "High-yield savings shifts",
                  why: "Rate changes are being widely discussed this month.",
                  hook: "“Your savings account is quietly losing you money.”",
                },
                {
                  t: "No-spend challenges",
                  why: "Recurring seasonal interest in budgeting resets.",
                  hook: "“I stopped spending for 30 days — here's what broke.”",
                },
              ].map((t) => (
                <div key={t.t} className="rounded-xl border border-border p-3">
                  <div className="font-semibold">{t.t}</div>
                  <div className="mt-1 text-muted-foreground">Why it may matter: {t.why}</div>
                  <div className="mt-1 text-primary">Suggested hook: {t.hook}</div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Trend signals are suggestions only — no video is guaranteed to go viral.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
