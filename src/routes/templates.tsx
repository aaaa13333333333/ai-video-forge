import { createFileRoute } from "@tanstack/react-router";
import { StubPage } from "@/components/StubPage";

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
  component: () => (
    <StubPage
      eyebrow="Templates"
      title="Start from a recipe"
      subtitle="Each template presets the style, captions, voice, pacing and music."
      items={[
        { t: "Faceless explainer", d: "Narration + B-roll + bold captions" },
        { t: "Podcast clip pack", d: "Speaker tracking, split screen, dynamic zoom" },
        { t: "Product promo", d: "Product shots, luxury pacing, CTA end card" },
        { t: "Listicle", d: "Numbered beats with fast cuts" },
        { t: "Cinematic motivation", d: "Deep voice, slow push-ins, orchestral bed" },
        { t: "News brief", d: "Headline overlays, neutral tone" },
      ]}
    />
  ),
});
