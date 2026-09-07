import { createFileRoute } from "@tanstack/react-router";
import { StubPage } from "@/components/StubPage";

export const Route = createFileRoute("/projects")({
  head: () => ({
    meta: [
      { title: "Projects — All Your Videos & Clips | Mr Clipper" },
      {
        name: "description",
        content: "Every generated video, clip set and repurposed version in one place, by status.",
      },
      { property: "og:title", content: "Projects — All Your Videos & Clips" },
      { property: "og:description", content: "Track drafts, renders and published videos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <StubPage
      eyebrow="Projects"
      title="Everything you've made"
      subtitle="Generated videos, clip sets and repurposed versions, grouped by status."
      items={[
        { t: "Discipline — motivational short", d: "9:16 · 45s · Ready · 5 repurposed versions" },
        { t: "Roman Empire faceless video", d: "9:16 · 60s · Rendering" },
        { t: "Podcast ep. 12", d: "Clipper · 6 clips · Generated" },
        { t: "Product launch promo", d: "1:1 · 30s · Draft" },
        { t: "Personal finance batch", d: "Factory · 10 videos · Queued" },
        { t: "30 Days of Business Tips", d: "Series · Episode 4 of 30" },
      ]}
    />
  ),
});
