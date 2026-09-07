import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { createClipperProject, analyzeSource } from "@/lib/clipper.functions";

export const Route = createFileRoute("/clipper")({
  head: () => ({
    meta: [
      { title: "AI Clipper — Long Videos Into Shorts | Mr Clipper" },
      {
        name: "description",
        content:
          "Paste a video link or upload a file: Mr Clipper finds the best moments and builds captioned, reframed Shorts with hooks, titles and hashtags.",
      },
      { property: "og:title", content: "AI Clipper — Long Videos Into Shorts" },
      {
        property: "og:description",
        content:
          "Best-moment detection, dynamic captions, smart reframing, hooks, titles and hashtags for every clip.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Clipper />
    </RequireAuth>
  ),
});

const INTENT = ["Clip It", "Create From It", "Both"] as const;
const RATIOS = ["9:16 Vertical", "16:9 Landscape", "1:1 Square", "4:5"] as const;
const CAPTIONS = [
  "Mr Clipper Bold",
  "Viral",
  "Clean",
  "Cinematic",
  "Minimal",
  "Highlight",
  "Karaoke",
] as const;
const CLEANUP = [
  "Remove silences",
  "Enhance voice",
  "Noise reduction",
  "Audio normalization",
  "Multi-speaker layouts",
  "Podcast mode",
] as const;

function Clipper() {
  const navigate = useNavigate();
  const createProject = useServerFn(createClipperProject);
  const analyze = useServerFn(analyzeSource);
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [intent, setIntent] = useState<string>("Clip It");
  const [ratio, setRatio] = useState("9:16 Vertical");
  const [caption, setCaption] = useState("Mr Clipper Bold");
  const [cleanup, setCleanup] = useState<string[]>(["Remove silences", "Enhance voice"]);
  const [stage, setStage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggle = (v: string) =>
    setCleanup((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]));

  const start = async () => {
    if (!file && !url.trim()) {
      toast.error("Add a video file or a link first.");
      return;
    }
    try {
      let sourcePath: string | undefined;
      if (file) {
        setStage("Uploading your video…");
        const { data: auth } = await supabase.auth.getUser();
        const userId = auth.user?.id;
        if (!userId) throw new Error("Please sign in again");
        const path = `${userId}/sources/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
        const { error } = await supabase.storage.from("media").upload(path, file);
        if (error) throw error;
        sourcePath = path;
      }
      setStage("Creating the project…");
      const { projectId } = await createProject({
        data: {
          title: file ? file.name.replace(/\.[^.]+$/, "") : url,
          sourceUrl: file ? undefined : url.trim(),
          sourcePath,
          format: ratio,
          captionStyle: caption,
          intent,
        },
      });
      setStage("Watching the video and finding the best moments…");
      await analyze({ data: { id: projectId } });
      toast.success("Your clips are ready");
      navigate({ to: "/project/$id", params: { id: projectId } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setStage(null);
    }
  };

  return (
    <AppShell>
      <PageHead
        eyebrow="AI Clipper"
        title="Turn long videos into Shorts"
        subtitle="Upload a video file, or paste a link the AI can reach. Mr Clipper watches the content, finds the strongest moments and builds captioned Shorts with hooks, titles and hashtags."
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <Card className="space-y-6">
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="src">
              Video URL
            </label>
            <input
              id="src"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/video.mp4"
              className="w-full rounded-xl border border-input bg-background px-4 py-3.5 outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="mt-3 w-full rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground hover:border-primary hover:text-foreground"
            >
              {file ? `Selected: ${file.name}` : "or choose a video file — MP4, MOV, WebM"}
            </button>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept="video/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Uploads give the best results. Links only work when the file itself is publicly
              reachable — YouTube and TikTok pages can't be downloaded on your behalf.
            </p>
          </div>

          <Field label="What should we do with it?">
            <ChipGroup options={INTENT} value={intent} onChange={setIntent} />
          </Field>
          <Field label="Format">
            <ChipGroup options={RATIOS} value={ratio} onChange={setRatio} />
          </Field>
          <Field label="Caption style">
            <ChipGroup options={CAPTIONS} value={caption} onChange={setCaption} />
          </Field>
          <Field label="Audio &amp; video cleanup">
            <ChipGroup options={CLEANUP} value={cleanup} onChange={toggle} />
          </Field>

          <Button size="lg" className="w-full" onClick={start} disabled={!!stage}>
            {stage ?? "✂️ Start Clipping"}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Low-resolution previews are generated first — final renders run only after you approve.
          </p>
        </Card>

        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg">Job queue</h2>
              <StatusPill status={stage ? "Rendering" : "Queued"} />
            </div>
            <ul className="space-y-3 text-sm">
              {["VIDEO_ANALYSIS", "TRANSCRIPTION", "CLIP_GENERATION", "CAPTION_GENERATION"].map(
                (j) => (
                  <li key={j} className="flex items-center gap-3">
                    <span className="w-44 shrink-0 font-mono text-xs text-muted-foreground">
                      {j}
                    </span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <span
                        className={`block h-full rounded-full bg-primary transition-all ${
                          stage ? "w-full animate-pulse" : "w-0"
                        }`}
                      />
                    </span>
                  </li>
                ),
              )}
            </ul>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg">What you get back</h2>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {[
                "Full transcript, saved to your library",
                "Best moments with exact timestamps and a strength score",
                "A hook, title and description per clip",
                "Word-highlighted captions in your chosen style",
                "Hashtag sets and AI thumbnails",
                "Speaker detection and podcast mode",
              ].map((t) => (
                <li key={t}>
                  <span className="text-primary">✓</span> {t}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
