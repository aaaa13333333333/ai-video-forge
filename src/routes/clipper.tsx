import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field, StatusPill } from "@/components/ui-kit";

export const Route = createFileRoute("/clipper")({
  head: () => ({
    meta: [
      { title: "AI Clipper — Long Videos Into Shorts | Mr Clipper" },
      {
        name: "description",
        content:
          "Paste a video link or upload a file: Mr Clipper finds the best moments and builds captioned, reframed Shorts with hooks, titles and hashtags.",
      },
      { property: "og:title", content: "AI Clipper — Long Videos Into Shorts" },
      {
        property: "og:description",
        content:
          "Best-moment detection, dynamic captions, smart reframing, hooks, titles and hashtags for every clip.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Clipper,
});

const INTENT = ["Clip It", "Create From It", "Both"] as const;
const RATIOS = ["9:16 Vertical", "16:9 Landscape", "1:1 Square", "4:5"] as const;
const CAPTIONS = [
  "Mr Clipper Bold",
  "Viral",
  "Clean",
  "Cinematic",
  "Minimal",
  "Highlight",
  "Karaoke",
] as const;
const CLEANUP = [
  "Remove silences",
  "Enhance voice",
  "Noise reduction",
  "Audio normalization",
  "Multi-speaker layouts",
  "Podcast mode",
] as const;

const CLIPS = [
  { t: "“Nobody tells you this about success.”", meta: "0:42 – 1:14 · Score 94", s: "Ready" },
  { t: "“The one mistake keeping you behind.”", meta: "4:03 – 4:31 · Score 91", s: "Rendering" },
  { t: "“Consistency beats talent — here's why.”", meta: "8:55 – 9:29 · Score 88", s: "Generated" },
  { t: "“What I'd do differently in year one.”", meta: "12:10 – 12:44 · Score 84", s: "Queued" },
];

function Clipper() {
  const [intent, setIntent] = useState<string>("Clip It");
  const [ratio, setRatio] = useState("9:16 Vertical");
  const [caption, setCaption] = useState("Mr Clipper Bold");
  const [cleanup, setCleanup] = useState<string[]>(["Remove silences", "Enhance voice"]);
  const [started, setStarted] = useState(false);

  const toggle = (v: string) =>
    setCleanup((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]));

  return (
    <AppShell>
      <PageHead
        eyebrow="AI Clipper"
        title="Turn long videos into Shorts"
        subtitle="Paste a YouTube, TikTok or other supported link, or upload a file. Mr Clipper analyses the content, finds the strongest moments and builds ready-to-post Shorts."
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <Card className="space-y-6">
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="src">
              Video URL
            </label>
            <input
              id="src"
              placeholder="https://youtube.com/watch?v=..."
              className="w-full rounded-xl border border-input bg-background px-4 py-3.5 outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <div className="mt-3 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              or drop a video file here — MP4, MOV, WebM
            </div>
          </div>

          <Field label="What should we do with it?">
            <ChipGroup options={INTENT} value={intent} onChange={setIntent} />
          </Field>
          <Field label="Format">
            <ChipGroup options={RATIOS} value={ratio} onChange={setRatio} />
          </Field>
          <Field label="Caption style">
            <ChipGroup options={CAPTIONS} value={caption} onChange={setCaption} />
          </Field>
          <Field label="Audio &amp; video cleanup">
            <ChipGroup options={CLEANUP} value={cleanup} onChange={toggle} />
          </Field>

          <Button size="lg" className="w-full" onClick={() => setStarted(true)}>
            ✂️ Start Clipping
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Low-resolution previews are generated first — final renders run only after you approve.
          </p>
        </Card>

        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg">Job queue</h2>
              <StatusPill status={started ? "Rendering" : "Queued"} />
            </div>
            <ul className="space-y-3 text-sm">
              {[
                "VIDEO_ANALYSIS",
                "TRANSCRIPTION",
                "CLIP_GENERATION",
                "CAPTION_GENERATION",
                "RENDER",
              ].map((j, i) => (
                <li key={j} className="flex items-center gap-3">
                  <span className="w-40 shrink-0 font-mono text-xs text-muted-foreground">{j}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: started ? `${100 - i * 18}%` : "0%" }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="mb-4 text-lg">Suggested clips</h2>
            <ul className="space-y-3">
              {CLIPS.map((c) => (
                <li
                  key={c.t}
                  className="flex items-center gap-3 rounded-xl border border-border p-3"
                >
                  <span className="h-14 w-9 shrink-0 rounded-md bg-surface-2" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.t}</span>
                    <span className="block text-xs text-muted-foreground">{c.meta}</span>
                  </span>
                  <StatusPill status={c.s} />
                </li>
              ))}
            </ul>
            <div className="mt-4 flex gap-2">
              <Button variant="outline">Repurpose all</Button>
              <Button variant="ghost">Export</Button>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
