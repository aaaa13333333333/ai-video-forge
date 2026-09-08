import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";
import logoAsset from "@/assets/mr-clipper-logo.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mr Clipper — AI Video Creation & Repurposing Platform" },
      {
        name: "description",
        content:
          "Create videos from an idea, clip long videos into Shorts, and repurpose everything for every platform with Mr Clipper.",
      },
      { property: "og:title", content: "Mr Clipper — Create. Clip. Repurpose. Publish." },
      {
        property: "og:description",
        content:
          "AI video maker, AI clipper and content factory in one workspace: idea to video, captions, voiceover, repurposing and export.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const STATS = [
  { label: "Videos created", value: "128" },
  { label: "Clips exported", value: "412" },
  { label: "Credits left", value: "8,420" },
  { label: "Jobs running", value: "3" },
];

function Dashboard() {
  return (
    <AppShell>
      <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-center">
        <img
          src={logoAsset.url}
          alt="Mr Clipper logo"
          className="h-28 w-28 shrink-0 rounded-2xl object-cover sm:h-32 sm:w-32"
        />
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            AI Video Creation &amp; Repurposing Platform
          </p>
          <h1 className="text-4xl sm:text-5xl">Create. Clip. Repurpose. Publish.</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Idea → AI video → clips → edit → captions → repurpose → export. Pick where you are
            starting from.
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <BigCard
          to="/clipper"
          icon="✂️"
          title="AI CLIPPER"
          line="I already have a video."
          body="Turn long videos into Shorts automatically — best moments, captions, smart reframing, hooks, titles and hashtags."
          cta="Start Clipping"
        />
        <BigCard
          to="/create"
          icon="✨"
          title="AI VIDEO MAKER"
          line="I have an idea."
          body="Create complete videos from a simple idea — script, scenes, visuals, voiceover, captions, music and transitions."
          cta="Create With AI"
        />
      </div>

      <Link
        to="/factory"
        className="panel group mt-5 flex flex-col gap-4 p-6 transition-colors hover:border-primary sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 className="text-xl">🚀 AI CONTENT FACTORY</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            I want many videos. Enter one topic and produce 10 scripts, hooks, videos, titles and
            thumbnails into a production queue.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-semibold group-hover:bg-primary group-hover:text-primary-foreground">
          Open Factory →
        </span>
      </Link>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map((s) => (
          <Card key={s.label}>
            <div className="font-display text-3xl text-primary">{s.value}</div>
            <div className="mt-1 text-sm text-muted-foreground">{s.label}</div>
          </Card>
        ))}
      </div>

      <h2 className="mb-4 mt-12 text-xl">Continue where you left off</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { name: "Discipline — motivational short", meta: "9:16 · 45s · Generated" },
          { name: "Roman Empire faceless video", meta: "9:16 · 60s · Rendering" },
          { name: "Podcast ep. 12 — 6 clips", meta: "Clipper · Ready" },
        ].map((p) => (
          <Card key={p.name} className="transition-colors hover:border-primary">
            <div className="mb-4 aspect-video rounded-lg bg-surface-2" />
            <div className="font-semibold">{p.name}</div>
            <div className="mt-1 text-xs text-muted-foreground">{p.meta}</div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

function BigCard({
  to,
  icon,
  title,
  line,
  body,
  cta,
}: {
  to: "/create" | "/clipper";
  icon: string;
  title: string;
  line: string;
  body: string;
  cta: string;
}) {
  return (
    <Link
      to={to}
      className="panel group relative overflow-hidden p-8 transition-all hover:border-primary hover:shadow-glow"
    >
      <div className="text-4xl">{icon}</div>
      <h2 className="mt-5 text-3xl">{title}</h2>
      <p className="mt-1 text-sm font-semibold text-primary">{line}</p>
      <p className="mt-3 max-w-md text-muted-foreground">{body}</p>
      <span className="mt-8 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 font-semibold text-primary-foreground transition-transform group-hover:translate-x-1">
        {cta} →
      </span>
    </Link>
  );
}
