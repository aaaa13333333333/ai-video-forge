import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { ClippingSettings } from "@/components/ClippingSettings";
import { supabase } from "@/integrations/supabase/client";
import { createClipperProject, analyzeSource } from "@/lib/clipper.functions";
import { loadClipSettings } from "@/lib/clipping.functions";
import { DEFAULT_SETTINGS, type ClipSettings } from "@/lib/clip-settings";

export const Route = createFileRoute("/clipper")({
  head: () => ({
    meta: [
      { title: "Auto Clip — Turn Long Videos Into Viral Shorts | Mr Clipper" },
      {
        name: "description",
        content:
          "Upload a video, press Auto Clip: Mr Clipper watches the whole thing, scores every moment and builds captioned Shorts with hooks, titles and hashtags.",
      },
      { property: "og:title", content: "Auto Clip — Turn Long Videos Into Viral Shorts" },
      {
        property: "og:description",
        content:
          "AI finds the moment. Real viral scores, dynamic captions, vertical reframing, hooks, titles and hashtags for every clip.",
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

const STAGES = [
  "IMPORTING",
  "UPLOADING",
  "ANALYZING",
  "FINDING_CLIPS",
  "SCORING",
  "GENERATING_METADATA",
] as const;

function Clipper() {
  const navigate = useNavigate();
  const createProject = useServerFn(createClipperProject);
  const analyze = useServerFn(analyzeSource);
  const load = useServerFn(loadClipSettings);

  const saved = useQuery({ queryKey: ["clip-settings"], queryFn: () => load({ data: {} }) });
  const [settings, setSettings] = useState<ClipSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<number>(-1);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (saved.data?.settings) setSettings(saved.data.settings as ClipSettings);
  }, [saved.data]);

  const running = stage >= 0;

  const autoClip = async () => {
    if (!file && !url.trim()) {
      toast.error("Add a video file or a direct video link first.");
      return;
    }
    try {
      let sourcePath: string | undefined;
      setStage(0);
      if (file) {
        setStage(1);
        const { data: auth } = await supabase.auth.getUser();
        const userId = auth.user?.id;
        if (!userId) throw new Error("Please sign in again");
        const path = `${userId}/sources/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
        const { error } = await supabase.storage.from("media").upload(path, file);
        if (error) throw error;
        sourcePath = path;
      }
      const { projectId } = await createProject({
        data: {
          title: file ? file.name.replace(/\.[^.]+$/, "") : url,
          sourceUrl: file ? undefined : url.trim(),
          sourcePath,
          format: settings.ratio,
          captionStyle: settings.captions,
          intent: "Clip It",
        },
      });
      setStage(2);
      const result = await analyze({
        data: { id: projectId, settings: settings as unknown as Record<string, unknown> },
      });
      setStage(STAGES.length - 1);
      toast.success(
        `${result.clips} clips selected from ${result.candidates} moments — ${result.coverage}% unique coverage`,
      );
      navigate({ to: "/project/$id", params: { id: projectId } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong";
      toast.error(message);
    } finally {
      setStage(-1);
    }
  };

  return (
    <AppShell>
      <PageHead
        eyebrow="Auto Clip"
        title="Turn long videos into viral Shorts"
        subtitle="AI finds the moment. You publish the magic. Drop in a video, press Auto Clip, and Mr Clipper watches the whole thing, scores every moment and prepares finished Shorts."
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-5">
          <Card className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-semibold" htmlFor="src">
                Paste a direct video link
              </label>
              <input
                id="src"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/episode.mp4"
                className="w-full rounded-xl border border-input bg-background px-4 py-3.5 outline-none placeholder:text-muted-foreground focus:border-primary"
              />
              <button
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) setFile(dropped);
                }}
                className="mt-3 w-full rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground hover:border-primary hover:text-foreground"
              >
                {file
                  ? `Selected: ${file.name}`
                  : "or drop a video file here — MP4, MOV, AVI, MKV, WebM, M4V"}
              </button>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept="video/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Only upload or import videos you own or have permission to use. YouTube, TikTok and
                Instagram pages can't be downloaded on your behalf — save the file first, then
                upload it.
              </p>
            </div>

            <Button size="lg" className="w-full text-lg" onClick={autoClip} disabled={running}>
              {running ? "Working…" : "⚡ AUTO CLIP"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              The AI analyses your video, finds the strongest moments, scores every clip and
              prepares them for Shorts, TikTok and Reels.
            </p>

            <button
              onClick={() => setShowSettings((s) => !s)}
              className="w-full text-center text-sm text-primary underline"
            >
              {showSettings ? "Hide clipping settings" : "✂️ Open clipping settings"}
            </button>
          </Card>

          {showSettings && <ClippingSettings settings={settings} onChange={setSettings} />}
        </div>

        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg">AI clipping plan</h2>
              <StatusPill status={running ? "Rendering" : "Queued"} />
            </div>
            <dl className="space-y-2 text-sm">
              {[
                ["Clips", settings.clipCount === "ai" ? "AI decides" : String(settings.clipCount)],
                ["Target duration", `${settings.minDuration}–${settings.maxDuration}s`],
                ["Minimum viral score", String(settings.minViral)],
                ["Format", settings.ratio],
                ["Captions", `${settings.captions} · ${settings.captionAnimation}`],
                ["B-roll", settings.broll],
                ["Automation", settings.automation],
                ["Platforms", settings.platforms.join(", ") || "—"],
                ["Quality", settings.quality],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg">Pipeline</h2>
            <ul className="space-y-3 text-sm">
              {STAGES.map((s, i) => (
                <li key={s} className="flex items-center gap-3">
                  <span className="w-44 shrink-0 font-mono text-xs text-muted-foreground">{s}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <span
                      className={`block h-full rounded-full bg-primary transition-all ${
                        stage > i ? "w-full" : stage === i ? "w-1/2 animate-pulse" : "w-0"
                      }`}
                    />
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Steps light up as they actually run — nothing here is a decorative animation.
            </p>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg">What you get back</h2>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {[
                "A real 0–100 viral score with a factor-by-factor breakdown",
                "Selected clips plus the rejected candidates and why they lost",
                "Full transcript saved to your library",
                "Hook variations, titles, descriptions and per-platform metadata",
                "Word-highlighted captions in your chosen style",
                "AI thumbnails and downloadable vertical Shorts",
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
