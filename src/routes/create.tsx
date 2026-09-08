import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { generateScript } from "@/lib/studio.functions";
import { getBrandKit } from "@/lib/brand.functions";
import { brandFromKit, brandedDefaults, fontStack, type BrandKitRow } from "@/lib/brand";
import { templateBySlug } from "@/lib/templates";

export const Route = createFileRoute("/create")({
  validateSearch: (search: Record<string, unknown>) => ({
    template: typeof search["template"] === "string" ? (search["template"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "AI Video Maker — Idea to Finished Video | Mr Clipper" },
      {
        name: "description",
        content:
          "Describe your video and Mr Clipper writes the script, builds the scenes, generates visuals, voiceover, captions, music and transitions.",
      },
      { property: "og:title", content: "AI Video Maker — Idea to Finished Video" },
      {
        property: "og:description",
        content:
          "Text, script, idea, article, blog, image or product to video — with hooks, voiceover, dynamic captions and repurposing.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Create />
    </RequireAuth>
  ),
});

const MODES = [
  { k: "Text to Video", d: "Enter a prompt, AI builds the whole video." },
  { k: "Script to Video", d: "Bring your script, AI turns it into scenes." },
  { k: "Idea to Video", d: "One idea → script, hook, scenes, voice, music." },
  { k: "Article to Video", d: "Paste an article, get a short video." },
  { k: "Blog to Video", d: "Paste a URL where permitted, AI extracts it." },
  { k: "Image to Video", d: "Upload an image, AI animates it." },
  { k: "Product to Video", d: "Product images + details → promo video." },
  { k: "Faceless Video", d: "Topic → narration, B-roll, captions, music." },
  { k: "AI Avatar", d: "Presenter-style video with avatar and voice." },
] as const;

const PLATFORMS = [
  "TikTok",
  "YouTube Shorts",
  "Instagram Reels",
  "Facebook Reels",
  "YouTube",
  "X",
  "LinkedIn",
] as const;
const FORMATS = ["9:16 Vertical", "16:9 Landscape", "1:1 Square", "4:5"] as const;
const LENGTHS = [
  "AI decides",
  "15s",
  "30s",
  "45s",
  "60s",
  "90s",
  "3 min",
  "5 min",
  "10 min",
  "Custom",
] as const;
const STYLES = [
  "Cinematic",
  "Viral Social",
  "Documentary",
  "Podcast",
  "Educational",
  "Motivational",
  "News",
  "Storytelling",
  "Faceless",
  "UGC",
  "Corporate",
  "Luxury",
  "Gaming",
  "Meme",
  "Explainer",
  "Product Ad",
  "AI Avatar",
  "Custom",
] as const;
const VOICES = ["Male", "Female", "Neutral"] as const;
const TONES = [
  "Professional",
  "Energetic",
  "Calm",
  "Deep",
  "Emotional",
  "Storytelling",
  "News",
  "Casual",
] as const;
const LANGS = ["English", "French", "Arabic", "Spanish", "German", "Portuguese"] as const;
const CAPTIONS = [
  "Mr Clipper Bold",
  "Viral",
  "Clean",
  "Cinematic",
  "Minimal",
  "Highlight",
  "Karaoke",
] as const;
const MUSIC = [
  "AI decides",
  "Cinematic",
  "Motivational",
  "Emotional",
  "Energetic",
  "Corporate",
  "Dark",
  "Suspense",
  "Chill",
  "Documentary",
] as const;

const STEPS = ["Idea", "Platform", "Format", "Voice & Style", "Generate"] as const;

function Create() {
  const navigate = useNavigate();
  const generate = useServerFn(generateScript);
  const loadBrand = useServerFn(getBrandKit);
  const { template } = Route.useSearch();
  const preset = templateBySlug(template);
  const base = brandedDefaults(preset, null);
  const [step, setStep] = useState(0);
  const [prompt, setPrompt] = useState(base.prompt);
  const [mode, setMode] = useState(base.mode);
  const [platform, setPlatform] = useState(base.platform);
  const [format, setFormat] = useState(base.format);
  const [length, setLength] = useState(base.length);
  const [style, setStyle] = useState(base.style);
  const [voice, setVoice] = useState(base.voice);
  const [tone, setTone] = useState(base.tone);
  const [lang, setLang] = useState("English");
  const [caption, setCaption] = useState(base.captionStyle);
  const [music, setMusic] = useState(base.music);
  const [autoSound, setAutoSound] = useState(true);
  const [useBrand, setUseBrand] = useState(true);

  const brandQuery = useQuery({ queryKey: ["brand-kit"], queryFn: () => loadBrand({}) });
  const kit = (brandQuery.data?.kit ?? null) as BrandKitRow;
  const logoUrl = kit?.logo_path ? (brandQuery.data?.urls?.[kit.logo_path] ?? null) : null;
  const brand = brandFromKit(kit, logoUrl);

  /** Template presets first, Brand Kit fills the rest — reapplied when toggled. */
  useEffect(() => {
    const d = brandedDefaults(preset, useBrand ? kit : null);
    setPlatform(d.platform);
    setStyle(d.style);
    setVoice(d.voice);
    setCaption(d.captionStyle);
  }, [kit, useBrand, preset]);

  const running = useMutation({
    mutationFn: () =>
      generate({
        data: {
          prompt,
          mode,
          platform,
          format,
          length,
          style,
          voice,
          tone,
          language: lang,
          captionStyle: caption,
          music,
          template: template ?? undefined,
          useBrand,
        },
      }),
    onSuccess: (r) => {
      toast.success("Script, hooks and scenes are ready");
      navigate({ to: "/project/$id", params: { id: r.projectId } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Generation failed"),
  });

  const start = () => {
    if (prompt.trim().length < 3) {
      toast.error("Tell Mr Clipper what the video should be about first.");
      setStep(0);
      return;
    }
    running.mutate();
  };

  return (
    <AppShell>
      <PageHead eyebrow="AI Video Maker" title="What do you want to create?" />

      {preset && (
        <Card className="mb-6 flex flex-wrap items-center gap-4">
          <div className="text-3xl">{preset.emoji}</div>
          <div className="min-w-40 flex-1">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Template</p>
            <h2 className="text-lg" style={{ fontFamily: fontStack(brand.displayFont) }}>
              {preset.name}
            </h2>
            <p className="text-sm text-muted-foreground">{preset.description}</p>
          </div>
          <div className="flex items-center gap-3">
            {logoUrl && (
              <img
                src={logoUrl}
                alt={`${brand.brandName ?? "Brand"} logo`}
                className="h-10 w-10 rounded-lg object-contain"
              />
            )}
            <div className="flex gap-1">
              <span
                className="h-6 w-6 rounded-full border border-border"
                style={{ background: brand.primaryColor }}
                title={brand.primaryColor}
              />
              <span
                className="h-6 w-6 rounded-full border border-border"
                style={{ background: brand.secondaryColor }}
                title={brand.secondaryColor}
              />
            </div>
            <button
              onClick={() => setUseBrand((b) => !b)}
              className={`chip-base ${useBrand ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"}`}
            >
              {useBrand ? "Brand Kit on" : "Brand Kit off"}
            </button>
          </div>
          <p className="w-full text-xs text-muted-foreground">
            {useBrand
              ? `Your colours, ${brand.displayFont} titles, ${brand.captionFont} captions${logoUrl ? " and logo watermark" : ""} are applied to this template. `
              : "Running this template without your brand styling. "}
            <Link to="/brand-kit" className="text-primary underline">
              Edit Brand Kit
            </Link>
          </p>
        </Card>
      )}



      <ol className="mb-8 flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              onClick={() => setStep(i)}
              className={`chip-base ${
                i === step
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : i < step
                    ? "text-primary"
                    : "text-muted-foreground"
              }`}
            >
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card className="space-y-6">
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="prompt">
              Describe your video...
            </label>
            <textarea
              id="prompt"
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Create a 45-second motivational video about discipline, with cinematic visuals, powerful narration and dynamic captions."
              className="w-full resize-none rounded-xl border border-input bg-background px-4 py-3.5 outline-none placeholder:text-muted-foreground focus:border-primary"
            />
          </div>
          <Field label="Creation mode">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MODES.map((m) => (
                <button
                  key={m.k}
                  onClick={() => setMode(m.k)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    mode === m.k
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-secondary"
                  }`}
                >
                  <div className="font-semibold">{m.k}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{m.d}</div>
                </button>
              ))}
            </div>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={start} disabled={running.isPending}>
              {running.isPending ? "Writing your video…" : "✨ Generate Video"}
            </Button>
            <Button variant="ghost" onClick={() => setStep(1)}>
              Fine-tune first
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card className="space-y-6">
          <Field label="Platform">
            <ChipGroup options={PLATFORMS} value={platform} onChange={setPlatform} />
          </Field>
          <Nav onBack={() => setStep(0)} onNext={() => setStep(2)} />
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-6">
          <Field label="Video format">
            <ChipGroup options={FORMATS} value={format} onChange={setFormat} />
          </Field>
          <Field label="Length">
            <ChipGroup options={LENGTHS} value={length} onChange={setLength} />
          </Field>
          <Field label="Style">
            <ChipGroup options={STYLES} value={style} onChange={setStyle} />
          </Field>
          <Nav onBack={() => setStep(1)} onNext={() => setStep(3)} />
        </Card>
      )}

      {step === 3 && (
        <Card className="space-y-6">
          <Field label="Voice">
            <ChipGroup options={VOICES} value={voice} onChange={setVoice} />
          </Field>
          <Field label="Tone">
            <ChipGroup options={TONES} value={tone} onChange={setTone} />
          </Field>
          <Field label="Language">
            <ChipGroup options={LANGS} value={lang} onChange={setLang} />
          </Field>
          <Field label="Caption style">
            <ChipGroup options={CAPTIONS} value={caption} onChange={setCaption} />
            <p className="text-sm text-muted-foreground">
              Dynamic captions highlight the words that carry the sentence — “Consistency is the{" "}
              <span className="rounded bg-primary px-1 font-semibold text-primary-foreground">
                SECRET
              </span>{" "}
              to success.”
            </p>
          </Field>
          <Field label="Music">
            <ChipGroup options={MUSIC} value={music} onChange={setMusic} />
          </Field>
          <button
            onClick={() => setAutoSound((s) => !s)}
            className="flex items-center gap-3 text-sm"
          >
            <span
              className={`grid h-6 w-11 items-center rounded-full border border-border px-0.5 ${
                autoSound ? "bg-primary" : "bg-surface-2"
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-background transition-transform ${
                  autoSound ? "translate-x-5" : ""
                }`}
              />
            </span>
            Auto sound design {autoSound ? "ON" : "OFF"}
          </button>
          <Nav onBack={() => setStep(2)} onNext={() => setStep(4)} />
        </Card>
      )}

      {step === 4 && (
        <Card className="space-y-5">
          <h2 className="text-xl">Ready to build</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {[
              ["Mode", mode],
              ["Platform", platform],
              ["Format", format],
              ["Length", length],
              ["Style", style],
              ["Voice", `${voice} · ${tone} · ${lang}`],
              ["Captions", caption],
              ["Music", music],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">
            Mr Clipper writes the hook, script, scenes, titles, descriptions and hashtags first — you
            approve the concept before any expensive visuals are generated.
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(3)}>
              Back
            </Button>
            <Button size="lg" onClick={start} disabled={running.isPending}>
              {running.isPending ? "Writing your video…" : "✨ Generate Video"}
            </Button>
          </div>
        </Card>
      )}
    </AppShell>
  );
}

function Nav({
  onBack,
  onNext,
  nextLabel = "Continue",
}: {
  onBack: () => void;
  onNext: () => void;
  nextLabel?: string;
}) {
  return (
    <div className="flex gap-2">
      <Button variant="ghost" onClick={onBack}>
        Back
      </Button>
      <Button onClick={onNext}>{nextLabel}</Button>
    </div>
  );
}
