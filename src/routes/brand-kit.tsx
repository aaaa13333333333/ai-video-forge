import { createFileRoute } from "@tanstack/react-router";
import { StubPage } from "@/components/StubPage";

export const Route = createFileRoute("/brand-kit")({
  head: () => ({
    meta: [
      { title: "Brand Kit — Auto Branding for Every Video | Mr Clipper" },
      {
        name: "description",
        content:
          "Logo, colors, fonts, watermark, intro, outro and caption style applied automatically to every video.",
      },
      { property: "og:title", content: "Brand Kit — Auto Branding for Every Video" },
      { property: "og:description", content: "Set it once, applied to every render." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <StubPage
      eyebrow="Brand Kit"
      title="Your brand, applied automatically"
      subtitle="Every generated video and clip picks these up without extra work."
      items={[
        { t: "Logo", d: "Upload PNG or SVG — used for watermarks and end cards" },
        { t: "Colors", d: "Yellow #FFD countdown accent, black base" },
        { t: "Fonts", d: "Display and caption typefaces" },
        { t: "Watermark", d: "Position, size and opacity" },
        { t: "Intro & outro", d: "2-second stings added to every export" },
        { t: "Caption style", d: "Default: Mr Clipper Bold with yellow highlight" },
      ]}
    />
  ),
});
