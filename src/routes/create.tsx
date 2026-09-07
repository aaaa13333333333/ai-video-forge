import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field, StatusPill } from "@/components/ui-kit";

export const Route = createFileRoute("/create")({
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
  component: Create,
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

const HOOKS = [
  "You are probably wasting hours every week without realizing it.",
  "Nobody tells you this about success.",
  "This one mistake is keeping you behind.",
];

const SCENES = [
  {
    n: "Scene 1",
    t: "0:00–0:05",
    visual: "Person walking alone through a city at night, rain-slicked streets.",
    narration: "Most people give up before success begins.",
    transition: "Cut",
    camera: "Slow camera push",
    overlay: "BEFORE SUCCESS",
    source: "AI generated",
  },
  {
    n: "Scene 2",
    t: "0:05–0:11",
    visual: "Close-up of someone working late at night, desk lamp glow.",
    narration: "But the difference isn't talent...",
    transition: "Match cut",
    camera: "Zoom in",
    overlay: "NOT TALENT",
    source: "Stock footage",
  },
  {
    n: "Scene 3",
    t: "0:11–0:19",
    visual: "Calendar pages turning, repeated early-morning training shots.",
    narration: "It's showing up on the days you don't feel like it.",
    transition: "Whoosh + flash",
    camera: "Pan right",
    overlay: "SHOW UP",
    source: "AI generated",
  },
];

const STEPS = ["Idea", "Platform", "Format", "Script", "Voice & Style", "Generate"] as const;

function Create() {
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState("Idea to Video");
  const [platform, setPlatform] = useState("TikTok");
  const [format, setFormat] = useState("9:16 Vertical");
  const [length, setLength] = useState("45s");
  const [style, setStyle] = useState("Motivational");
  const [voice, setVoice] = useState("Male");
  const [tone, setTone] = useState("Storytelling");
  const [lang, setLang] = useState("English");
  const [caption, setCaption] = useState("Mr Clipper Bold");
  const [music, setMusic] = useState("AI decides");
  const [hook, setHook] = useState(HOOKS[1]);
  const [autoSound, setAutoSound] = useState(true);
  const [script, setScript] = useState(
    `HOOK\nNobody tells you this about success.\n\nSCRIPT\nMost people give up before success begins. But the difference isn't talent — it's showing up on the days you don't feel like it. Discipline is a decision you repeat until it stops being a decision.\n\nCTA\nStart today. One rep, one page, one hour.`,
  );

  return (
    <AppShell>
      <PageHead eyebrow="AI Video Maker" title="What do you want to create?" />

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
          <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
            Upload images, product shots, a script file or paste an article URL for the selected
            mode.
          </div>
          <Button size="lg" onClick={() => setStep(1)}>
            ✨ Generate Video
          </Button>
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
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Script</h2>
              <StatusPill status="Generated" />
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={14}
              className="w-full resize-none rounded-xl border border-input bg-background px-4 py-3.5 font-mono text-sm leading-relaxed outline-none focus:border-primary"
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline">Regenerate</Button>
              <Button variant="ghost">Edit Script</Button>
              <Button onClick={() => setStep(4)}>Continue</Button>
            </div>
          </Card>

          <div className="space-y-5">
            <Card>
              <h2 className="mb-3 text-lg">Hooks</h2>
              <div className="space-y-2">
                {HOOKS.map((h) => (
                  <button
                    key={h}
                    onClick={() => setHook(h)}
                    className={`w-full rounded-xl border p-3 text-left text-sm ${
                      hook === h ? "border-primary bg-primary/10" : "border-border hover:bg-secondary"
                    }`}
                  >
                    “{h}”
                  </button>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Button variant="outline">Use Hook</Button>
                <Button variant="ghost">Generate More</Button>
              </div>
            </Card>

            <Card>
              <h2 className="mb-3 text-lg">Scenes</h2>
              <div className="space-y-3">
                {SCENES.map((s) => (
                  <div key={s.n} className="rounded-xl border border-border p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-display">{s.n}</span>
                      <span className="text-xs text-muted-foreground">{s.t}</span>
                    </div>
                    <p className="mt-2 text-muted-foreground">
                      <strong className="text-foreground">Visual:</strong> {s.visual}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      <strong className="text-foreground">Narration:</strong> “{s.narration}”
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {[s.transition, s.camera, `Overlay: ${s.overlay}`, s.source].map((t) => (
                        <span key={t} className="rounded-full bg-surface-2 px-2.5 py-1">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Mr Clipper decides per scene whether to generate visuals, use licensed stock footage
                or your own media.
              </p>
            </Card>
          </div>
        </div>
      )}

      {step === 4 && (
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
          <Button variant="outline">▶ Preview voice</Button>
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
          <Nav onBack={() => setStep(3)} onNext={() => setStep(5)} nextLabel="Generate preview" />
        </Card>
      )}

      {step === 5 && (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <h2 className="text-2xl">Your Video Is Ready 🎉</h2>
            <div className="mt-5 mx-auto aspect-[9/16] w-full max-w-xs rounded-xl bg-surface-2" />
            <div className="mt-5 flex flex-wrap gap-2">
              <Button>Download</Button>
              <Button variant="outline">Edit</Button>
              <Button variant="ghost">Regenerate</Button>
              <Button variant="ghost" onClick={() => setStep(0)}>
                Create Another
              </Button>
            </div>
          </Card>
          <div className="space-y-5">
            <Card>
              <h2 className="mb-3 text-lg">Details</h2>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ["Duration", length],
                  ["Resolution", "1080 × 1920"],
                  ["Aspect ratio", format],
                  ["Voice", `${voice} · ${tone} · ${lang}`],
                  ["Captions", caption],
                  ["Music", music],
                  ["Style", style],
                  ["AI score", "92 / 100"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <Card>
              <h2 className="mb-3 text-lg">Quality check</h2>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                {[
                  "Captions",
                  "Audio levels",
                  "Video",
                  "Aspect ratio",
                  "Safe zones",
                  "Scene continuity",
                  "Missing media",
                ].map((c) => (
                  <li key={c}>
                    <span className="text-primary">✓</span> {c}
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-semibold text-primary">Ready to Export ✓</p>
            </Card>
            <Card>
              <h2 className="mb-3 text-lg">Repurpose</h2>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map((p) => (
                  <span key={p} className="chip-base text-muted-foreground">
                    {p}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Each version gets its own hook, captions, framing, title and description.
              </p>
              <div className="mt-3 flex gap-2">
                <Button variant="outline">Repurpose all</Button>
                <Button variant="ghost">Dub &amp; translate</Button>
              </div>
            </Card>
            <Card>
              <h2 className="mb-3 text-lg">Titles, description &amp; hashtags</h2>
              <ul className="space-y-1.5 text-sm">
                {[
                  "The discipline nobody talks about",
                  "Why talent isn't what's stopping you",
                  "Do this on the days you don't feel like it",
                  "How discipline actually works",
                  "One habit that changes everything",
                ].map((t) => (
                  <li key={t} className="rounded-lg border border-border px-3 py-2">
                    {t}
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                <p>
                  <strong className="text-foreground">Broad:</strong> #motivation #discipline
                  #mindset
                </p>
                <p>
                  <strong className="text-foreground">Niche:</strong> #dailydiscipline
                  #consistencyiskey
                </p>
                <p>
                  <strong className="text-foreground">Topic:</strong> #5amclub #selfimprovement
                </p>
              </div>
            </Card>
          </div>
        </div>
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
