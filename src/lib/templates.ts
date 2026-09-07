export type Template = {
  slug: string;
  name: string;
  description: string;
  emoji: string;
  prompt: string;
  mode: string;
  platform: string;
  format: string;
  length: string;
  style: string;
  voice: string;
  tone: string;
  captionStyle: string;
  music: string;
};

export const TEMPLATES: Template[] = [
  {
    slug: "faceless-explainer",
    name: "Faceless explainer",
    description: "Narration over B-roll with bold captions — no camera needed.",
    emoji: "🎙️",
    prompt: "Explain ",
    mode: "Faceless Video",
    platform: "TikTok",
    format: "9:16 Vertical",
    length: "45s",
    style: "Faceless",
    voice: "Male",
    tone: "Storytelling",
    captionStyle: "Mr Clipper Bold",
    music: "Documentary",
  },
  {
    slug: "podcast-clip-pack",
    name: "Podcast clip pack",
    description: "Best moments from a long conversation, punchy captions.",
    emoji: "🎧",
    prompt: "Turn this podcast conversation about ",
    mode: "Script to Video",
    platform: "YouTube Shorts",
    format: "9:16 Vertical",
    length: "60s",
    style: "Podcast",
    voice: "Neutral",
    tone: "Casual",
    captionStyle: "Karaoke",
    music: "Chill",
  },
  {
    slug: "product-promo",
    name: "Product promo",
    description: "Product shots, premium pacing, closing call to action.",
    emoji: "🛍️",
    prompt: "A 30 second promo for ",
    mode: "Product to Video",
    platform: "Instagram Reels",
    format: "9:16 Vertical",
    length: "30s",
    style: "Product Ad",
    voice: "Female",
    tone: "Energetic",
    captionStyle: "Clean",
    music: "Energetic",
  },
  {
    slug: "listicle",
    name: "Listicle",
    description: "Numbered beats with fast cuts and on-screen counters.",
    emoji: "🔢",
    prompt: "5 things nobody tells you about ",
    mode: "Idea to Video",
    platform: "TikTok",
    format: "9:16 Vertical",
    length: "45s",
    style: "Viral Social",
    voice: "Female",
    tone: "Energetic",
    captionStyle: "Viral",
    music: "Energetic",
  },
  {
    slug: "cinematic-motivation",
    name: "Cinematic motivation",
    description: "Deep voice, slow push-ins, orchestral bed.",
    emoji: "🌄",
    prompt: "A cinematic motivational short about ",
    mode: "Text to Video",
    platform: "YouTube Shorts",
    format: "9:16 Vertical",
    length: "45s",
    style: "Motivational",
    voice: "Male",
    tone: "Deep",
    captionStyle: "Cinematic",
    music: "Cinematic",
  },
  {
    slug: "news-brief",
    name: "News brief",
    description: "Headline first, tight facts, neutral delivery.",
    emoji: "📰",
    prompt: "A 30 second news brief about ",
    mode: "Article to Video",
    platform: "X",
    format: "1:1 Square",
    length: "30s",
    style: "News",
    voice: "Neutral",
    tone: "News",
    captionStyle: "Minimal",
    music: "Suspense",
  },
  {
    slug: "educational-deep-dive",
    name: "Educational deep dive",
    description: "Longer explainer with chapters and clear visuals.",
    emoji: "📚",
    prompt: "Teach me how ",
    mode: "Idea to Video",
    platform: "YouTube",
    format: "16:9 Landscape",
    length: "3 min",
    style: "Educational",
    voice: "Male",
    tone: "Professional",
    captionStyle: "Clean",
    music: "Corporate",
  },
  {
    slug: "ugc-testimonial",
    name: "UGC testimonial",
    description: "Casual, handheld feel with authentic delivery.",
    emoji: "📱",
    prompt: "A casual customer-style review of ",
    mode: "AI Avatar",
    platform: "Instagram Reels",
    format: "9:16 Vertical",
    length: "30s",
    style: "UGC",
    voice: "Female",
    tone: "Casual",
    captionStyle: "Highlight",
    music: "Chill",
  },
];

export function templateBySlug(slug: string | undefined) {
  return TEMPLATES.find((t) => t.slug === slug);
}
