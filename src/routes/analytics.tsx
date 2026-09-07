import { createFileRoute } from "@tanstack/react-router";
import { StubPage } from "@/components/StubPage";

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
    <StubPage
      eyebrow="Analytics"
      title="What's working"
      subtitle="Performance grouped by hook, style, length and platform."
      items={[
        { t: "Best hook type", d: "Curiosity hooks — 2.1× average watch-through" },
        { t: "Best length", d: "30–45 seconds on TikTok and Reels" },
        { t: "Best style", d: "Motivational and Faceless" },
        { t: "Caption impact", d: "Karaoke highlight keeps viewers past 3 seconds" },
        { t: "Top platform", d: "YouTube Shorts this month" },
        { t: "Repurposing lift", d: "5 versions per video, 3× total reach" },
      ]}
    />
  ),
});
