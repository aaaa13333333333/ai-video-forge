import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";
import { TEMPLATES } from "@/lib/templates";
import { getBrandKit } from "@/lib/brand.functions";
import { brandFromKit, fontStack, type BrandKitRow } from "@/lib/brand";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Templates — Ready-Made Video Recipes | Mr Clipper" },
      {
        name: "description",
        content:
          "Start from a proven recipe: faceless explainer, podcast clips, product promo, listicle and more.",
      },
      { property: "og:title", content: "Templates — Ready-Made Video Recipes" },
      { property: "og:description", content: "Pick a recipe and Mr Clipper fills in the rest." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Templates,
});

function Templates() {
  return (
    <AppShell>
      <PageHead
        eyebrow="Templates"
        title="Start from a recipe"
        subtitle="Each template presets the platform, format, length, style, voice, captions and music — you only add the topic."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((t) => (
          <Card key={t.slug} className="flex flex-col gap-3">
            <div className="text-3xl">{t.emoji}</div>
            <div>
              <h2 className="text-lg">{t.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.description}</p>
            </div>
            <ul className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              {[t.platform, t.format, t.length, t.style, t.captionStyle, `${t.music} music`].map(
                (chip) => (
                  <li key={chip} className="rounded-full border border-border px-2 py-0.5">
                    {chip}
                  </li>
                ),
              )}
            </ul>
            <Link
              to="/create"
              search={{ template: t.slug }}
              className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110"
            >
              Use this template →
            </Link>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
