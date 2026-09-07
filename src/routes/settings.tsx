import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings & AI Control Center | Mr Clipper" },
      {
        name: "description",
        content:
          "Configure AI providers, priority and fallbacks, model choices, credit costs, duration and resolution caps and queue limits.",
      },
      { property: "og:title", content: "Settings & AI Control Center" },
      { property: "og:description", content: "Provider priority, fallbacks and generation limits." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Settings,
});

const PROVIDERS = [
  { n: "Provider A", role: "Primary", kind: "Video + image generation" },
  { n: "Provider B", role: "Fallback 1", kind: "Video generation" },
  { n: "Provider C", role: "Fallback 2", kind: "Image generation + stock" },
];

const LIMITS = [
  ["Max duration", "10 minutes"],
  ["Max resolution", "1080p (4K on request)"],
  ["Queue limit", "5 concurrent jobs"],
  ["Draft mode", "Low-resolution previews first"],
];

function Settings() {
  return (
    <AppShell>
      <PageHead
        eyebrow="Settings"
        title="AI Control Center"
        subtitle="Providers are interchangeable: set the priority order and Mr Clipper falls through automatically if one is unavailable."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-lg">Provider priority</h2>
          <ul className="space-y-2">
            {PROVIDERS.map((p) => (
              <li
                key={p.n}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-3 text-sm"
              >
                <span>
                  <span className="font-semibold">{p.n}</span>
                  <span className="block text-xs text-muted-foreground">{p.kind}</span>
                </span>
                <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs text-primary">
                  {p.role}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-4 text-lg">Generation limits</h2>
          <dl className="space-y-3 text-sm">
            {LIMITS.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </AppShell>
  );
}
