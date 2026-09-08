import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { useAuth } from "@/hooks/useAuth";
import { useBrandStyle } from "@/hooks/useBrandStyle";
import { listStudioMedia, signMedia } from "@/lib/media.functions";
import { registerAsset } from "@/lib/library.functions";
import { useMediaUrls, warmVideo } from "@/lib/media-cache";
import { renderProgram, uploadRendered, type ExportResolution } from "@/lib/browser-render";
import { downloadUrl } from "@/lib/download";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/studio")({
  head: () => ({
    meta: [
      { title: "Video Studio — Edit, Add Text, Music & Transitions | Mr Clipper" },
      {
        name: "description",
        content:
          "Open your finished videos and Shorts, trim and reorder them, add titles, music and fades, then re-render one polished video.",
      },
      { property: "og:title", content: "Video Studio — Edit Your Finished Videos" },
      {
        property: "og:description",
        content:
          "Trim, reorder, add text, music and transitions, then re-render in your brand style.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Studio />
    </RequireAuth>
  ),
});

type Piece = {
  key: string;
  path: string;
  title: string;
  start: number;
  end: number;
  text: string;
  transition: "cut" | "fade";
};

const SHAPES = ["9:16 Vertical", "16:9 Wide"] as const;
const QUALITY = ["HD 720p", "Full 1080p"] as const;

function seconds(value: string, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function Studio() {
  const { user } = useAuth();
  const brand = useBrandStyle();
  const loadMedia = useServerFn(listStudioMedia);
  const sign = useServerFn(signMedia);
  const register = useServerFn(registerAsset);

  const media = useQuery({ queryKey: ["studio-media"], queryFn: () => loadMedia({}) });
  const items = media.data?.items ?? [];
  const { urls } = useMediaUrls(
    items.map((i) => i.path),
    sign,
  );

  const [pieces, setPieces] = useState<Piece[]>([]);
  const [title, setTitle] = useState("");
  const [shape, setShape] = useState<string>("9:16 Vertical");
  const [quality, setQuality] = useState<string>("HD 720p");
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicName, setMusicName] = useState<string>("");
  const [musicVolume, setMusicVolume] = useState(35);
  const [voiceVolume, setVoiceVolume] = useState(100);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  const musicRef = useRef<HTMLInputElement>(null);

  // Keep already-watched videos warm so playback is instant, not a fresh download.
  useEffect(() => {
    Object.values(urls).slice(0, 6).forEach(warmVideo);
  }, [urls]);

  const totalSeconds = useMemo(
    () => pieces.reduce((s, p) => s + Math.max(0.3, p.end - p.start), 0),
    [pieces],
  );

  const add = (path: string, name: string) => {
    const url = urls[path];
    const guessEnd = () =>
      new Promise<number>((resolve) => {
        if (!url) return resolve(15);
        const v = document.createElement("video");
        v.src = url;
        v.preload = "metadata";
        v.onloadedmetadata = () => resolve(Math.round(v.duration) || 15);
        v.onerror = () => resolve(15);
      });
    void guessEnd().then((end) =>
      setPieces((p) => [
        ...p,
        {
          key: `${path}-${Date.now()}`,
          path,
          title: name,
          start: 0,
          end,
          text: "",
          transition: p.length ? "fade" : "cut",
        },
      ]),
    );
  };

  const update = (key: string, patch: Partial<Piece>) =>
    setPieces((p) => p.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const move = (key: string, dir: -1 | 1) =>
    setPieces((p) => {
      const i = p.findIndex((x) => x.key === key);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.length) return p;
      const next = [...p];
      const a = next[i] as Piece;
      next[i] = next[j] as Piece;
      next[j] = a;
      return next;
    });

  const pickMusic = (file: File | undefined) => {
    if (!file) return;
    setMusicUrl(URL.createObjectURL(file));
    setMusicName(file.name);
  };

  const run = async () => {
    if (!pieces.length) {
      toast.error("Add at least one video to the timeline.");
      return;
    }
    const missing = pieces.find((p) => !urls[p.path]);
    if (missing) {
      toast.error("One of the videos is still loading — try again in a moment.");
      return;
    }
    setBusy(true);
    setPct(0);
    setSaved(null);
    try {
      const { blob, ext } = await renderProgram({
        clips: pieces.map((p) => ({
          videoUrl: urls[p.path] as string,
          start: p.start,
          end: p.end,
          text: p.text.trim() || null,
          transition: p.transition,
        })),
        musicUrl,
        musicVolume: musicVolume / 100,
        voiceVolume: voiceVolume / 100,
        titleText: title.trim() || null,
        vertical: shape.startsWith("9:16"),
        resolution: (quality.startsWith("Full") ? "1080p" : "720p") as ExportResolution,
        brand,
        onProgress: (f) => setPct(Math.round(f * 100)),
      });

      setPreview(URL.createObjectURL(blob));

      if (user?.id) {
        const path = await uploadRendered({
          supabase,
          userId: user.id,
          blob,
          ext,
          prefix: "studio-edit",
        });
        await register({
          data: {
            kind: "video",
            name: title.trim() || `Studio edit ${new Date().toLocaleDateString()}`,
            path,
            tags: ["studio"],
          },
        });
        const r = await sign({ data: { paths: [path] } });
        setSaved(r.urls[path] ?? null);
      }
      toast.success("Your edit is rendered and saved to your library");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not render the edit");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <PageHead
        eyebrow="Video Studio"
        title="Edit your finished videos"
        subtitle="Pick the videos and Shorts you already made, trim them, put them in order, add titles, music and fades — then render one new video into your library."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card className="space-y-3">
            <h2 className="text-lg">Your videos</h2>
            {media.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading your videos…</p>
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing finished yet. Render a video in the AI Video Maker or cut a Short in the AI
                Clipper and it appears here.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {items.map((i) => (
                  <li key={i.id} className="rounded-xl border border-border p-3">
                    {urls[i.path] ? (
                      <video
                        src={urls[i.path]}
                        controls
                        preload="metadata"
                        className="mb-2 aspect-video w-full rounded-lg bg-black"
                      />
                    ) : (
                      <div className="mb-2 aspect-video w-full animate-pulse rounded-lg bg-secondary" />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{i.title}</span>
                      <Button size="md" variant="outline" onClick={() => add(i.path, i.title)}>
                        Add
                      </Button>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {i.kind === "short" ? "Short" : "Full video"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Timeline</h2>
              <span className="text-xs text-muted-foreground">
                {pieces.length} pieces · about {Math.round(totalSeconds)}s
              </span>
            </div>
            {pieces.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Add videos above and they line up here in the order you choose.
              </p>
            ) : (
              <ul className="space-y-3">
                {pieces.map((p, idx) => (
                  <li key={p.key} className="rounded-xl border border-border p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">
                        {idx + 1}. {p.title}
                      </span>
                      <div className="flex gap-1">
                        <Button size="md" variant="outline" onClick={() => move(p.key, -1)}>
                          ↑
                        </Button>
                        <Button size="md" variant="outline" onClick={() => move(p.key, 1)}>
                          ↓
                        </Button>
                        <Button
                          size="md"
                          variant="outline"
                          onClick={() => setPieces((x) => x.filter((y) => y.key !== p.key))}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <label className="text-xs text-muted-foreground">
                        Start (seconds)
                        <input
                          type="number"
                          min={0}
                          value={p.start}
                          onChange={(e) =>
                            update(p.key, { start: seconds(e.target.value, p.start) })
                          }
                          className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                        />
                      </label>
                      <label className="text-xs text-muted-foreground">
                        End (seconds)
                        <input
                          type="number"
                          min={0}
                          value={p.end}
                          onChange={(e) => update(p.key, { end: seconds(e.target.value, p.end) })}
                          className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                        />
                      </label>
                      <label className="text-xs text-muted-foreground">
                        Change into this piece
                        <select
                          value={p.transition}
                          onChange={(e) =>
                            update(p.key, { transition: e.target.value as "cut" | "fade" })
                          }
                          className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                        >
                          <option value="cut">Straight cut</option>
                          <option value="fade">Fade</option>
                        </select>
                      </label>
                    </div>
                    <input
                      value={p.text}
                      onChange={(e) => update(p.key, { text: e.target.value })}
                      placeholder="Text on screen for this piece (optional)"
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="space-y-5">
            <h2 className="text-lg">Finish it</h2>
            <Field label="Opening title">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 3 money habits"
                className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
              />
              <p className="text-xs text-muted-foreground">
                Shown as a full-screen card in your brand colours.
              </p>
            </Field>
            <Field label="Shape">
              <ChipGroup options={SHAPES} value={shape} onChange={setShape} />
            </Field>
            <Field label="Quality">
              <ChipGroup options={QUALITY} value={quality} onChange={setQuality} />
            </Field>
            <Field label="Music">
              <input
                ref={musicRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => pickMusic(e.target.files?.[0])}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="md" onClick={() => musicRef.current?.click()}>
                  {musicName ? "Change music" : "Add music"}
                </Button>
                {musicName ? (
                  <span className="truncate text-xs text-muted-foreground">{musicName}</span>
                ) : null}
              </div>
              <label className="mt-2 block text-xs text-muted-foreground">
                Music volume — {musicVolume}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  className="mt-1 w-full accent-primary"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                Original sound — {voiceVolume}%
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={voiceVolume}
                  onChange={(e) => setVoiceVolume(Number(e.target.value))}
                  className="mt-1 w-full accent-primary"
                />
              </label>
            </Field>
            <Button size="lg" className="w-full" disabled={busy} onClick={() => void run()}>
              {busy ? `Rendering… ${pct}%` : "🎬 Render new video"}
            </Button>
            {busy ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Rendering happens on this device, so keep the page open until it finishes.
            </p>
          </Card>

          {preview ? (
            <Card className="space-y-3">
              <h2 className="text-lg">Your new video</h2>
              <video src={preview} controls className="w-full rounded-xl bg-black" />
              <a
                href={downloadUrl(saved ?? preview, title || "mr-clipper-studio-edit")}
                download
                className="inline-block text-sm font-semibold text-primary underline"
              >
                Download video
              </a>
              {saved ? (
                <p className="text-xs text-muted-foreground">Saved to your library.</p>
              ) : null}
            </Card>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
