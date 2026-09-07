import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";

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
  component: Billing,
});

const USAGE = [
  { t: "AI video generation", used: 62 },
  { t: "AI image generation", used: 38 },
  { t: "Voice generation", used: 25 },
  { t: "Video processing", used: 44 },
  { t: "Transcription", used: 18 },
  { t: "Rendering", used: 51 },
  { t: "Storage", used: 30 },
];

function Billing() {
  return (
    <AppShell>
      <PageHead
        eyebrow="Billing"
        title="Credits &amp; usage"
        subtitle="Each type of AI work is tracked separately, so you always know where credits go."
      />
      <Card className="max-w-2xl space-y-4">
        {USAGE.map((u) => (
          <div key={u.t}>
            <div className="mb-1.5 flex justify-between text-sm">
              <span>{u.t}</span>
              <span className="text-muted-foreground">{u.used}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-primary" style={{ width: `${u.used}%` }} />
            </div>
          </div>
        ))}
      </Card>
      <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
        Drafts render in low resolution and reuse cached scenes — full-quality assets are only
        produced once you approve the concept.
      </p>
    </AppShell>
  );
}
