import { createFileRoute, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { PublishPanel } from "@/components/PublishPanel";
import { ClipLeaderboard, ViralScore } from "@/components/ViralScore";
import type { FactorScores } from "@/lib/clip-settings";
import { listRejectedCandidates } from "@/lib/clipping.functions";

import {
  getProject,
  regenerateScript,
  saveScript,
  generateSceneVisual,
  generateVoiceover,
  generateThumbnails,
  startSceneVideo,
  pollSceneVideo,
} from "@/lib/studio.functions";
import {
  analyzeSource,
  generateClipThumbnail,
  attachSourceFile,
  importSourceUrl,
} from "@/lib/clipper.functions";
import { signMedia } from "@/lib/media.functions";
import { useMediaUrls, warmVideo } from "@/lib/media-cache";
import {
  startFinalRender,
  pollFinalRender,
  attachRenderedVideo,
  getRenderState,
} from "@/lib/render.functions";
import {
  renderSegment,
  renderTimeline,
  joinSegments,
  uploadRendered,
  pickMimeType,
} from "@/lib/browser-render";
import { getBrandKit } from "@/lib/brand.functions";
import { brandFromKit, type BrandKitRow, type BrandStyle } from "@/lib/brand";
import { downloadUrl } from "@/lib/download";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/project/$id")({
  head: () => ({
    meta: [
      { title: "Project workspace — Mr Clipper" },
      {
        name: "description",
        content:
          "Edit the script, generate scene visuals, voiceover, AI clips and thumbnails, then export your video.",
      },
      { property: "og:title", content: "Project workspace — Mr Clipper" },
      {
        property: "og:description",
        content: "Script, scenes, voice, visuals and export in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Project />
    </RequireAuth>
  ),
});

function Project() {
  const { id } = useParams({ from: "/project/$id" });
  const qc = useQueryClient();
  const fetchProject = useServerFn(getProject);
  const { data, isLoading } = useQuery({
    queryKey: ["project", id],
    queryFn: () => fetchProject({ data: { id } }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["project", id] });

  // Long-lived playback links kept in the browser: a video already watched
  // starts again instantly instead of being fetched from scratch.
  const sign = useServerFn(signMedia);
  const mediaPaths = useMemo(
    () =>
      [
        data?.project.video_path,
        ...(data?.scenes ?? []).flatMap((s) => [s.video_path, s.image_path, s.audio_path]),
        ...(data?.clips ?? []).flatMap((c) => [c.video_path, c.thumbnail_path]),
      ].filter((p): p is string => !!p),
    [data],
  );
  const { urls: cachedUrls } = useMediaUrls(mediaPaths, sign);

  useEffect(() => {
    if (data?.project.video_path) warmVideo(cachedUrls[data.project.video_path]);
  }, [cachedUrls, data?.project.video_path]);

  if (isLoading) {
    return (
      <AppShell>
        <p className="text-muted-foreground">Loading your project…</p>
      </AppShell>
    );
  }
  if (!data) {
    return (
      <AppShell>
        <p className="text-muted-foreground">This project could not be loaded.</p>
      </AppShell>
    );
  }

  const meta = (data.project.meta ?? {}) as Record<string, never>;
  const view = { ...data, urls: { ...data.urls, ...cachedUrls } };

  return (
    <AppShell>
      <PageHead
        eyebrow={data.project.kind === "clip" ? "AI Clipper" : "AI Video Maker"}
        title={data.project.title}
        subtitle={[data.project.format, data.project.length, data.project.style]
          .filter(Boolean)
          .join(" · ")}
      />

      {data.project.kind === "clip" ? (
        <ClipperWorkspace id={id} data={view} onChange={invalidate} />
      ) : (
        <StudioWorkspace id={id} data={view} onChange={invalidate} meta={meta} />
      )}
    </AppShell>
  );
}

type ProjectData = Awaited<ReturnType<typeof getProject>>;

function StudioWorkspace({
  id,
  data,
  onChange,
  meta,
}: {
  id: string;
  data: ProjectData;
  onChange: () => void;
  meta: Record<string, never>;
}) {
  const [script, setScript] = useState(data.project.script ?? "");
  const save = useServerFn(saveScript);
  const regen = useServerFn(regenerateScript);
  const voice = useServerFn(generateVoiceover);
  const thumbs = useServerFn(generateThumbnails);
  const makeVisual = useServerFn(generateSceneVisual);

  const [thumbUrls, setThumbUrls] = useState<string[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(
    (data.urls as Record<string, string>)[(meta as Record<string, string>)["audio_path"] ?? ""] ??
      null,
  );
  const [autoStage, setAutoStage] = useState<string | null>(null);
  const autoRan = useRef(false);

  const missingVisuals = data.scenes.filter((s) => !s.image_path && !s.video_path);
  const needsAssets = data.scenes.length > 0 && (missingVisuals.length > 0 || !audioUrl);

  /** One pass that gives the project its narration voice and a picture per scene. */
  const buildAssets = async () => {
    if (autoStage) return;
    try {
      if (!audioUrl) {
        setAutoStage("Recording the voiceover…");
        const r = await voice({ data: { id } });
        setAudioUrl(r.url);
      }
      const todo = data.scenes.filter((s) => !s.image_path && !s.video_path);
      for (let i = 0; i < todo.length; i++) {
        setAutoStage(`Creating the picture for scene ${i + 1} of ${todo.length}…`);
        await makeVisual({ data: { sceneId: todo[i]!.id, quality: "draft" } });
      }
      setAutoStage(null);
      onChange();
      toast.success("Voiceover and scene pictures are ready");
    } catch (e) {
      setAutoStage(null);
      onChange();
      toast.error(e instanceof Error ? e.message : "Could not finish the voice and pictures");
    }
  };

  // A brand-new project gets its voice and pictures without the user asking.
  useEffect(() => {
    if (autoRan.current || !needsAssets) return;
    autoRan.current = true;
    void buildAssets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsAssets]);

  const saving = useMutation({
    mutationFn: () => save({ data: { id, script } }),
    onSuccess: () => toast.success("Script saved"),
  });
  const regenerating = useMutation({
    mutationFn: () => regen({ data: { id } }),
    onSuccess: () => {
      toast.success("New script and scenes ready");
      onChange();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not regenerate"),
  });
  const voicing = useMutation({
    mutationFn: () => voice({ data: { id } }),
    onSuccess: (r) => {
      setAudioUrl(r.url);
      toast.success("Voiceover ready");
      onChange();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Voiceover failed"),
  });
  const thumbing = useMutation({
    mutationFn: () => thumbs({ data: { id, count: 4 } }),
    onSuccess: (r) => {
      setThumbUrls(r.thumbnails.map((t) => t.url).filter((u): u is string => !!u));
      onChange();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Thumbnails failed"),
  });

  const hooks = ((meta as Record<string, string[]>)["hooks"] ?? []) as string[];
  const titles = ((meta as Record<string, string[]>)["titles"] ?? []) as string[];
  const hashtags = ((meta as Record<string, Record<string, string[]>>)["hashtags"] ?? {}) as Record<
    string,
    string[]
  >;
  const descriptions = ((meta as Record<string, Record<string, string>>)["descriptions"] ??
    {}) as Record<string, string>;

  useEffect(() => setScript(data.project.script ?? ""), [data.project.script]);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Script</h2>
            <StatusPill status={data.project.status} />
          </div>
          {data.project.hook ? (
            <p className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm">
              <strong>Hook:</strong> {data.project.hook}
            </p>
          ) : null}
          <textarea
            value={script}
            onChange={(e) => setScript(e.target.value)}
            rows={12}
            className="w-full resize-none rounded-xl border border-input bg-background px-4 py-3.5 text-sm leading-relaxed outline-none focus:border-primary"
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => saving.mutate()} disabled={saving.isPending}>
              Save script
            </Button>
            <Button
              variant="outline"
              onClick={() => regenerating.mutate()}
              disabled={regenerating.isPending}
            >
              {regenerating.isPending ? "Rewriting…" : "Regenerate"}
            </Button>
            <Button variant="ghost" onClick={() => voicing.mutate()} disabled={voicing.isPending}>
              {voicing.isPending ? "Recording voice…" : "🎙 Generate voiceover"}
            </Button>
          </div>
          {audioUrl ? <audio src={audioUrl} controls className="w-full" /> : null}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Voice &amp; pictures</h2>
            <span className="text-xs text-muted-foreground">
              {data.scenes.length - missingVisuals.length} of {data.scenes.length} scenes have a
              picture
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Mr Clipper speaks your script and paints a picture for every scene automatically. If
            anything is still missing, start it again here.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void buildAssets()} disabled={!!autoStage}>
              {autoStage ??
                (needsAssets ? "🎨 Create voice + pictures" : "✓ Voice + pictures ready")}
            </Button>
            {autoStage ? (
              <span className="text-xs text-muted-foreground">This takes a minute or two.</span>
            ) : null}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Preview player</h2>
            <span className="text-xs text-muted-foreground">Plays every scene in order</span>
          </div>
          <FinalPreview
            scenes={data.scenes}
            urls={data.urls}
            audioUrl={audioUrl}
            vertical={(data.project.format ?? "").includes("9:16")}
          />
        </Card>

        <RenderPanel
          id={id}
          scenes={data.scenes}
          urls={data.urls}
          audioUrl={audioUrl}
          vertical={(data.project.format ?? "").includes("9:16")}
          onChange={onChange}
        />

        <PublishPanel projectId={id} />

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Scenes</h2>
            <span className="text-xs text-muted-foreground">{data.scenes.length} scenes</span>
          </div>
          {data.scenes.map((scene) => (
            <SceneCard key={scene.id} scene={scene} urls={data.urls} onChange={onChange} />
          ))}
        </Card>
      </div>

      <div className="space-y-5">
        <Card className="space-y-3">
          <h2 className="text-lg">Thumbnails</h2>
          <Button variant="outline" onClick={() => thumbing.mutate()} disabled={thumbing.isPending}>
            {thumbing.isPending ? "Generating 4…" : "Generate 4"}
          </Button>
          {thumbUrls.length ? (
            <div className="grid grid-cols-2 gap-2">
              {thumbUrls.map((u) => (
                <img key={u} src={u} alt="Thumbnail concept" className="rounded-lg" />
              ))}
            </div>
          ) : null}
        </Card>

        {hooks.length ? (
          <Card>
            <h2 className="mb-3 text-lg">Alternative hooks</h2>
            <ul className="space-y-2 text-sm">
              {hooks.map((h) => (
                <li key={h} className="rounded-xl border border-border p-3">
                  “{h}”
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {titles.length ? (
          <Card>
            <h2 className="mb-3 text-lg">Titles</h2>
            <ul className="space-y-1.5 text-sm">
              {titles.map((t) => (
                <li key={t} className="rounded-lg border border-border px-3 py-2">
                  {t}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {Object.keys(descriptions).length ? (
          <Card>
            <h2 className="mb-3 text-lg">Descriptions</h2>
            <div className="space-y-3 text-sm">
              {Object.entries(descriptions).map(([platform, text]) => (
                <div key={platform}>
                  <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                    {platform}
                  </div>
                  <p className="mt-1 text-muted-foreground">{text}</p>
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        {Object.keys(hashtags).length ? (
          <Card>
            <h2 className="mb-3 text-lg">Hashtags</h2>
            <div className="space-y-2 text-sm text-muted-foreground">
              {Object.entries(hashtags).map(([group, tags]) => (
                <p key={group}>
                  <strong className="text-foreground capitalize">{group}:</strong>{" "}
                  {(tags ?? []).join(" ")}
                </p>
              ))}
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function SceneCard({
  scene,
  urls,
  onChange,
}: {
  scene: ProjectData["scenes"][number];
  urls: Record<string, string>;
  onChange: () => void;
}) {
  const visual = useServerFn(generateSceneVisual);
  const startVideo = useServerFn(startSceneVideo);
  const poll = useServerFn(pollSceneVideo);
  const [imageUrl, setImageUrl] = useState<string | null>(urls[scene.image_path ?? ""] ?? null);
  const [videoUrl, setVideoUrl] = useState<string | null>(urls[scene.video_path ?? ""] ?? null);
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const makeImage = useMutation({
    mutationFn: () => visual({ data: { sceneId: scene.id, quality: "draft" } }),
    onSuccess: (r) => {
      setImageUrl(r.url);
      onChange();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Visual failed"),
  });

  const makeVideo = async () => {
    try {
      setStatus("Starting…");
      const { jobId } = await startVideo({ data: { sceneId: scene.id, quality: "draft" } });
      const tick = async () => {
        const r = await poll({ data: { jobId } });
        if (r.status === "completed") {
          setVideoUrl(r.url ?? null);
          setStatus(null);
          onChange();
          return;
        }
        if (r.status === "failed") {
          setStatus(null);
          toast.error(r.error ?? "Video generation failed");
          return;
        }
        setStatus(`Generating… ${r.progress ?? 0}%`);
        timer.current = setTimeout(tick, 8000);
      };
      timer.current = setTimeout(tick, 8000);
    } catch (e) {
      setStatus(null);
      toast.error(e instanceof Error ? e.message : "Could not start generation");
    }
  };

  return (
    <div className="rounded-xl border border-border p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-display">Scene {(scene.idx ?? 0) + 1}</span>
        <span className="text-xs text-muted-foreground">
          {Number(scene.start_s).toFixed(0)}s – {Number(scene.end_s).toFixed(0)}s
        </span>
      </div>
      {videoUrl ? (
        <video src={videoUrl} controls className="mt-3 w-full rounded-lg bg-surface-2" />
      ) : imageUrl ? (
        <img src={imageUrl} alt={scene.visual ?? ""} className="mt-3 w-full rounded-lg" />
      ) : null}
      <p className="mt-2 text-muted-foreground">
        <strong className="text-foreground">Visual:</strong> {scene.visual}
      </p>
      <p className="mt-1 text-muted-foreground">
        <strong className="text-foreground">Narration:</strong> “{scene.narration}”
      </p>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {[
          scene.transition,
          scene.camera,
          scene.overlay ? `Overlay: ${scene.overlay}` : null,
          scene.media_source,
        ]
          .filter(Boolean)
          .map((t) => (
            <span key={t as string} className="rounded-full bg-surface-2 px-2.5 py-1">
              {t}
            </span>
          ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => makeImage.mutate()} disabled={makeImage.isPending}>
          {makeImage.isPending ? "Generating…" : imageUrl ? "New visual" : "Generate visual"}
        </Button>
        <Button variant="ghost" onClick={makeVideo} disabled={!!status}>
          {status ?? "Generate AI clip"}
        </Button>
      </div>
    </div>
  );
}

/** Lets a link-only project get the actual video file, so moments can be cut and downloaded. */
function AttachSource({
  projectId,
  sourceUrl,
  onChange,
}: {
  projectId: string;
  sourceUrl: string | null;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const attach = useServerFn(attachSourceFile);
  const importUrl = useServerFn(importSourceUrl);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (!user) return;
    setBusy("Uploading your video…");
    try {
      const path = `${user.id}/sources/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("media").upload(path, file);
      if (error) throw error;
      await attach({ data: { id: projectId, path } });
      toast.success("Video attached — you can now cut and download the Shorts");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  };

  const fetchLink = async () => {
    setBusy("Fetching the video from your link…");
    try {
      const res = await importUrl({ data: { id: projectId } });
      if (res.message) {
        toast.error(res.message);
        return;
      }
      toast.success("Video fetched — you can now cut and download the Shorts");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not fetch that link");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="space-y-3 border-primary/40">
      <h2 className="text-lg">Add the video file to download Shorts</h2>
      <p className="text-sm text-muted-foreground">
        This project has no video file yet, so the moments can&apos;t be cut out. Upload the video
        file — or, if your link points straight at a video file, fetch it here.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => fileRef.current?.click()} disabled={!!busy}>
          {busy ?? "Upload the video file"}
        </Button>
        {sourceUrl &&
        !/youtu\.be|youtube\.com|tiktok\.com|instagram\.com|facebook\.com/i.test(sourceUrl) ? (
          <Button variant="outline" onClick={() => void fetchLink()} disabled={!!busy}>
            Fetch from my link
          </Button>
        ) : null}
      </div>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept="video/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <p className="text-xs text-muted-foreground">
        YouTube, TikTok and Instagram pages can&apos;t be downloaded for you — save the video first,
        then upload it.
      </p>
    </Card>
  );
}

function ClipperWorkspace({
  id,
  data,
  onChange,
}: {
  id: string;
  data: ProjectData;
  onChange: () => void;
}) {
  const analyze = useServerFn(analyzeSource);
  const thumb = useServerFn(generateClipThumbnail);
  const sourceUrl =
    (data.project.source_path ? data.urls[data.project.source_path] : null) ??
    data.project.source_url ??
    null;
  const meta = (data.project.meta ?? {}) as Record<string, never>;
  const speakers = ((meta as Record<string, string[]>)["speakers"] ?? []) as string[];
  const videoRef = useRef<HTMLVideoElement>(null);

  const running = useMutation({
    mutationFn: () => analyze({ data: { id } }),
    onSuccess: (r) => {
      toast.success(`${r.clips} clips found`);
      onChange();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Analysis failed"),
  });

  const makeThumb = useMutation({
    mutationFn: (clipId: string) => thumb({ data: { clipId } }),
    onSuccess: () => onChange(),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Thumbnail failed"),
  });

  const play = (start: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = start;
    void el.play();
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-5">
        {data.project.source_path ? null : (
          <AttachSource projectId={id} sourceUrl={data.project.source_url} onChange={onChange} />
        )}
        <Card className="space-y-4">
          {sourceUrl && data.project.source_path ? (
            <video
              ref={videoRef}
              src={sourceUrl}
              controls
              className="w-full rounded-lg bg-surface-2"
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Source: {data.project.source_url ?? "not set"}
            </p>
          )}
          <Button onClick={() => running.mutate()} disabled={running.isPending}>
            {running.isPending ? "Analysing the video…" : "Find the best moments"}
          </Button>
          {(meta as Record<string, string>)["summary"] ? (
            <p className="text-sm text-muted-foreground">
              {(meta as Record<string, string>)["summary"]}
            </p>
          ) : null}
          {speakers.length ? (
            <p className="text-xs text-muted-foreground">
              Speakers detected: {speakers.join(", ")}
              {(meta as Record<string, boolean>)["is_podcast"] ? " · podcast mode" : ""}
            </p>
          ) : null}
        </Card>
      </div>

      <div className="space-y-4">
        {data.clips.length === 0 ? (
          <Card>
            <p className="text-sm text-muted-foreground">
              No clips yet — run the analysis to get moments, captions, hooks and titles.
            </p>
          </Card>
        ) : (
          <>
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg">Download your Shorts</h2>
                <span className="text-xs text-muted-foreground">
                  {data.clips.filter((c) => c.video_path).length} of {data.clips.length} ready
                </span>
              </div>
              {sourceUrl && data.project.source_path ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    Each moment is cut out of your video as a vertical Short with the captions and
                    hook burned in, then saved so you can download it any time.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ExportAllShorts clips={data.clips} sourceUrl={sourceUrl} onChange={onChange} />
                    {data.clips
                      .filter((c) => c.video_path && data.urls[c.video_path])
                      .map((c) => (
                        <a
                          key={c.id}
                          href={downloadUrl(data.urls[c.video_path!]!, c.title ?? "short")}
                          download
                          className="chip-base text-primary"
                        >
                          ⬇ {c.title ?? `Short ${(c.idx ?? 0) + 1}`}
                        </a>
                      ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  This project points at a link, so there is no video file to cut from. Start a new
                  clipper project and upload the video file to get downloadable Shorts.
                </p>
              )}
            </Card>
          </>
        )}
        {data.clips.length > 0 && (
          <>
            <ClipLeaderboard clips={data.clips as never} />
            <RejectedExplorer projectId={data.project.id} />
          </>
        )}
        {data.clips.length > 0 &&
          data.clips.map((clip) => (
            <Card key={clip.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-semibold">
                    <ViralScore
                      score={
                        (clip as unknown as { viral_score?: number }).viral_score ?? clip.score ?? 0
                      }
                      scores={(clip as unknown as { scores?: FactorScores }).scores ?? {}}
                    />
                    {clip.title}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {Number(clip.start_s).toFixed(0)}s – {Number(clip.end_s).toFixed(0)}s · quality{" "}
                    {clip.score}
                    {(clip as unknown as { speaker?: string }).speaker
                      ? ` · ${(clip as unknown as { speaker?: string }).speaker}`
                      : ""}
                  </div>
                </div>

                {clip.thumbnail_path && data.urls[clip.thumbnail_path] ? (
                  <img
                    src={data.urls[clip.thumbnail_path]}
                    alt={clip.title ?? ""}
                    className="h-20 w-12 rounded-md object-cover"
                  />
                ) : null}
              </div>
              <p className="text-sm">
                <strong className="text-primary">Hook:</strong> “{clip.hook}”
              </p>
              <p className="text-sm text-muted-foreground">{clip.description}</p>
              <div className="space-y-1 text-xs">
                {((clip.captions ?? []) as { text: string; highlight?: string }[])
                  .slice(0, 6)
                  .map((c, i) => (
                    <p key={i}>
                      {c.highlight
                        ? c.text.split(new RegExp(`(${c.highlight})`, "i")).map((part, j) =>
                            part.toLowerCase() === c.highlight?.toLowerCase() ? (
                              <span
                                key={j}
                                className="rounded bg-primary px-1 font-semibold text-primary-foreground"
                              >
                                {part}
                              </span>
                            ) : (
                              <span key={j}>{part}</span>
                            ),
                          )
                        : c.text}
                    </p>
                  ))}
              </div>
              <p className="text-xs text-muted-foreground">{(clip.hashtags ?? []).join(" ")}</p>
              <div className="flex flex-wrap gap-2">
                {data.project.source_path ? (
                  <Button variant="outline" onClick={() => play(Number(clip.start_s))}>
                    ▶ Preview moment
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={() => makeThumb.mutate(clip.id)}>
                  {makeThumb.isPending ? "Generating…" : "Generate thumbnail"}
                </Button>
                {clip.video_path && data.urls[clip.video_path] ? (
                  <a
                    href={downloadUrl(data.urls[clip.video_path]!, clip.title ?? "short")}
                    download
                    className="self-center text-sm font-semibold text-primary underline"
                  >
                    ⬇ Download Short
                  </a>
                ) : sourceUrl && data.project.source_path ? (
                  <ClipExportButton clip={clip} sourceUrl={sourceUrl} onChange={onChange} />
                ) : (
                  <span className="self-center text-xs text-muted-foreground">
                    Upload the video file to this project to download this moment as a Short.
                  </span>
                )}
                {clip.thumbnail_path && data.urls[clip.thumbnail_path] ? (
                  <a
                    href={downloadUrl(
                      data.urls[clip.thumbnail_path]!,
                      `${clip.title ?? "short"}-cover.jpg`,
                    )}
                    download
                    className="self-center text-sm text-muted-foreground underline"
                  >
                    Download cover
                  </a>
                ) : null}
              </div>
            </Card>
          ))}
        <PublishPanel projectId={id} />
      </div>
    </div>
  );
}

function FinalPreview({
  scenes,
  urls,
  audioUrl,
  vertical,
}: {
  scenes: ProjectData["scenes"];
  urls: Record<string, string>;
  audioUrl: string | null;
  vertical: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);
  const startedAt = useRef<number>(0);
  const offset = useRef<number>(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const total = scenes.reduce((max, s) => Math.max(max, Number(s.end_s ?? 0)), 0) || 1;
  const current =
    scenes.find((s) => time >= Number(s.start_s ?? 0) && time < Number(s.end_s ?? 0)) ??
    scenes[scenes.length - 1] ??
    null;
  const currentVideo = current?.video_path ? (urls[current.video_path] ?? null) : null;
  const currentImage = current?.image_path ? (urls[current.image_path] ?? null) : null;

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Keep the scene clip in sync with the timeline while playing.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (playing) void el.play().catch(() => undefined);
    else el.pause();
  }, [playing, currentVideo]);

  const loop = () => {
    const audio = audioRef.current;
    const t =
      audio && !audio.paused
        ? audio.currentTime
        : (performance.now() - startedAt.current) / 1000 + offset.current;
    if (t >= total) {
      stop(0);
      return;
    }
    setTime(t);
    rafRef.current = requestAnimationFrame(loop);
  };

  const stop = (at?: number) => {
    setPlaying(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      if (at !== undefined) audio.currentTime = at;
    }
    if (at !== undefined) {
      offset.current = at;
      setTime(at);
    } else {
      offset.current = time;
    }
  };

  const play = (from?: number) => {
    const at = from ?? (time >= total ? 0 : time);
    offset.current = at;
    startedAt.current = performance.now();
    setTime(at);
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = at;
      void audio.play().catch(() => undefined);
    }
    setPlaying(true);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(loop);
  };

  const seek = (at: number) => {
    if (playing) play(at);
    else stop(at);
  };

  const hasMedia = scenes.some((s) => s.video_path || s.image_path);

  return (
    <div className="space-y-3">
      <div
        className={`relative mx-auto w-full overflow-hidden rounded-xl bg-black ${
          vertical ? "aspect-[9/16] max-w-[300px]" : "aspect-video"
        }`}
      >
        {currentVideo ? (
          <video
            key={currentVideo}
            ref={videoRef}
            src={currentVideo}
            muted={!!audioUrl}
            loop
            playsInline
            className="h-full w-full object-cover"
          />
        ) : currentImage ? (
          <img
            src={currentImage}
            alt={current?.visual ?? ""}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">
            {hasMedia
              ? "This scene has no visual yet."
              : "Generate scene visuals or AI clips below, then press play to watch the video."}
          </div>
        )}

        {current?.narration ? (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4 pt-10 text-center">
            <p className="text-sm font-semibold leading-snug text-white drop-shadow">
              {current.narration}
            </p>
          </div>
        ) : null}

        {current ? (
          <span className="absolute left-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
            Scene {(current.idx ?? 0) + 1}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={() => (playing ? stop() : play())}>
          {playing ? "❚❚ Pause" : "▶ Play"}
        </Button>
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={Math.min(time, total)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Timeline"
          className="h-1.5 flex-1 accent-primary"
        />
        <span className="w-16 text-right text-xs text-muted-foreground">
          {time.toFixed(1)}s / {total.toFixed(0)}s
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {scenes.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => seek(Number(s.start_s ?? 0))}
            className={`rounded-full px-2.5 py-1 text-xs ${
              current?.id === s.id
                ? "bg-primary font-semibold text-primary-foreground"
                : "bg-surface-2 text-muted-foreground"
            }`}
          >
            {(s.idx ?? 0) + 1}
          </button>
        ))}
      </div>

      {audioUrl ? (
        <audio ref={audioRef} src={audioUrl} preload="auto" className="hidden" />
      ) : (
        <p className="text-xs text-muted-foreground">
          Generate the voiceover above to hear the narration during playback.
        </p>
      )}
    </div>
  );
}

/** Real output: an AI-rendered continuous MP4, or an export of your own timeline. */
/** The signed-in user's Brand Kit, ready for the renderers. */
function useBrandStyle(): BrandStyle {
  const load = useServerFn(getBrandKit);
  const q = useQuery({ queryKey: ["brand-kit"], queryFn: () => load({}) });
  const kit = (q.data?.kit ?? null) as BrandKitRow;
  const logoUrl = kit?.logo_path ? (q.data?.urls?.[kit.logo_path] ?? null) : null;
  return brandFromKit(kit, logoUrl);
}

function RenderPanel({
  id,
  scenes,
  urls,
  audioUrl,
  vertical,
  onChange,
}: {
  id: string;
  scenes: ProjectData["scenes"];
  urls: Record<string, string>;
  audioUrl: string | null;
  vertical: boolean;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const brand = useBrandStyle();
  const start = useServerFn(startFinalRender);
  const poll = useServerFn(pollFinalRender);
  const state = useServerFn(getRenderState);
  const attach = useServerFn(attachRenderedVideo);

  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<string>("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [quality, setQuality] = useState<"draft" | "hd" | "full">("draft");
  const [parts, setParts] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    state({ data: { projectId: id } }).then((r) => {
      if (!alive) return;
      if (r.url) setVideoUrl(r.url);
      const segs = ((r as { segments?: { url: string | null }[] }).segments ?? [])
        .map((s) => s.url)
        .filter((u): u is string => !!u);
      setParts(segs);
      if (r.job && (r.job.status === "running" || r.job.status === "queued")) {
        setJobId(r.job.id);
        setProgress(r.job.progress);
        setStage(`Scene ${r.job.step + 1} of ${r.job.total || 1}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [id, state]);

  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await poll({ data: { jobId } });
        if (!alive) return;
        if (r.status === "completed") {
          setProgress(100);
          setStage("Done");
          setVideoUrl(r.url ?? null);
          const segs = (r.segments ?? [])
            .map((s: { url: string | null }) => s.url)
            .filter((u): u is string => !!u);
          setParts(segs);
          setJobId(null);
          toast.success(
            segs.length > 1
              ? `Rendered in ${segs.length} parts — join them into one video`
              : "Your video is rendered",
          );
          onChange();
          return;
        }

        if (r.status === "failed") {
          setJobId(null);
          setStage("");
          toast.error(r.error ?? "Render failed");
          return;
        }
        setProgress(r.progress ?? 0);
        setStage(`Scene ${(r.step ?? 0) + 1} of ${r.total ?? 1}`);
        setTimeout(tick, 8000);
      } catch (e) {
        if (!alive) return;
        setJobId(null);
        toast.error(e instanceof Error ? e.message : "Render failed");
      }
    };
    const t = setTimeout(tick, 4000);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [jobId, poll, onChange]);

  const beginRender = useMutation({
    mutationFn: () => start({ data: { projectId: id, quality } }),
    onSuccess: (r) => {
      setJobId(r.jobId);
      setProgress(2);
      setStage(`Scene 1 of ${r.totalSteps}`);
      toast.success("Rendering started — this takes a few minutes");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not start the render"),
  });

  const exportTimeline = async () => {
    if (!user) return;
    if (!pickMimeType()) {
      toast.error("This browser cannot export video. Try Chrome or Edge.");
      return;
    }
    setExporting(true);
    setStage("Recording your timeline");
    try {
      const list = scenes.map((s, i) => ({
        videoUrl: s.video_path ? (urls[s.video_path] ?? null) : null,
        imageUrl: s.image_path ? (urls[s.image_path] ?? null) : null,
        audioUrl: i === 0 ? audioUrl : null,
        seconds: Math.max(2, Number(s.end_s) - Number(s.start_s) || 4),
        narration: s.narration,
      }));
      const { blob, ext } = await renderTimeline({
        scenes: list,
        vertical,
        resolution: quality === "draft" ? "720p" : "1080p",
        brand,
        onProgress: (f) => setProgress(Math.round(f * 100)),
      });

      const path = await uploadRendered({
        supabase: supabase as never,
        userId: user.id,
        blob,
        ext,
        prefix: `timeline-${id}`,
      });
      const saved = await attach({
        data: { path, projectId: id, name: "Exported timeline", seconds: undefined },
      });
      setVideoUrl(saved.url);
      setProgress(100);
      setStage("Done");
      toast.success("Export saved to your library");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  /** Long videos come back as parts; this records them into one finished file. */
  const joinParts = async () => {
    if (!user || parts.length < 2) return;
    if (!pickMimeType()) {
      toast.error("This browser cannot export video. Try Chrome or Edge.");
      return;
    }
    setExporting(true);
    setStage("Joining your parts into one video");
    try {
      const { blob, ext } = await joinSegments({
        urls: parts,
        vertical,
        resolution: quality === "draft" ? "720p" : "1080p",
        brand,
        onProgress: (f) => setProgress(Math.round(f * 100)),
      });
      const path = await uploadRendered({
        supabase: supabase as never,
        userId: user.id,
        blob,
        ext,
        prefix: `full-${id}`,
      });
      const saved = await attach({
        data: { path, projectId: id, name: "Full video", seconds: undefined },
      });
      setVideoUrl(saved.url);
      setProgress(100);
      setStage("Done");
      toast.success("Full video saved to your library");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not join the parts");
    } finally {
      setExporting(false);
    }
  };

  const busy = !!jobId || exporting;

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg">Final video</h2>
        <span className="text-xs text-muted-foreground">Real file you can download</span>
      </div>
      <p className="text-sm text-muted-foreground">
        AI render creates one continuous video from your scenes, with its own soundtrack. Export
        timeline records exactly what the preview plays, including your voiceover.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => beginRender.mutate()} disabled={busy || beginRender.isPending}>
          {jobId ? "Rendering…" : "🎬 AI render video"}
        </Button>
        <Button variant="outline" onClick={exportTimeline} disabled={busy}>
          {exporting ? "Recording…" : "⬇ Export timeline"}
        </Button>
        {parts.length > 1 ? (
          <Button variant="outline" onClick={joinParts} disabled={busy}>
            {exporting ? "Joining…" : `🔗 Join ${parts.length} parts into one video`}
          </Button>
        ) : null}
        <div className="flex gap-1 text-xs">
          {(["draft", "hd", "full"] as const).map((q) => (
            <button
              key={q}
              onClick={() => setQuality(q)}
              className={`rounded-full px-3 py-1 ${
                quality === q
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {q === "draft" ? "Draft 360p" : q === "hd" ? "HD 720p" : "Full 1080p"}
            </button>
          ))}
        </div>
      </div>
      {busy || progress > 0 ? (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {stage} {progress ? `· ${progress}%` : ""}
          </p>
        </div>
      ) : null}
      {videoUrl ? (
        <div className="space-y-2">
          <video
            src={videoUrl}
            controls
            className={`w-full rounded-lg bg-black ${vertical ? "max-w-64" : ""}`}
          />
          <a
            href={downloadUrl(videoUrl, "mr-clipper-video")}
            download
            className="inline-block text-sm font-semibold text-primary underline"
          >
            ⬇ Download video
          </a>
        </div>
      ) : null}
    </Card>
  );
}

/** Cuts one Short out of the uploaded source with captions burned in, and stores it. */
async function cutShort({
  clip,
  sourceUrl,
  brand,
  userId,
  attach,
  onProgress,
}: {
  clip: ProjectData["clips"][number];
  sourceUrl: string;
  brand: BrandStyle;
  userId: string;
  attach: (args: {
    data: {
      path: string;
      clipId: string;
      projectId: string;
      name: string;
      seconds: number;
    };
  }) => Promise<{ url: string | null }>;
  onProgress: (pct: number) => void;
}) {
  const startS = Number(clip.start_s);
  const endS = Number(clip.end_s);
  const lines = ((clip.captions ?? []) as { text: string }[]).filter((c) => c.text);
  const per = lines.length ? (endS - startS) / lines.length : 0;
  const { blob, ext } = await renderSegment({
    videoUrl: sourceUrl,
    start: startS,
    end: endS,
    vertical: true,
    brand,
    hook: clip.hook,
    captions: lines.map((c, i) => ({
      start: startS + i * per,
      end: startS + (i + 1) * per,
      text: c.text,
    })),
    onProgress: (f) => onProgress(Math.round(f * 100)),
  });
  const path = await uploadRendered({
    supabase: supabase as never,
    userId,
    blob,
    ext,
    prefix: `short-${clip.id}`,
  });
  const saved = await attach({
    data: {
      path,
      clipId: clip.id,
      projectId: clip.project_id as string,
      name: clip.title ?? "Short",
      seconds: endS - startS,
    },
  });
  return saved.url;
}

function ClipExportButton({
  clip,
  sourceUrl,
  onChange,
}: {
  clip: ProjectData["clips"][number];
  sourceUrl: string;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const brand = useBrandStyle();
  const attach = useServerFn(attachRenderedVideo);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [url, setUrl] = useState<string | null>(null);

  const run = async () => {
    if (!user) return;
    if (!pickMimeType()) {
      toast.error("This browser cannot export video. Try Chrome or Edge.");
      return;
    }
    setBusy(true);
    try {
      const saved = await cutShort({
        clip,
        sourceUrl,
        brand,
        userId: user.id,
        attach,
        onProgress: setPct,
      });
      setUrl(saved);
      toast.success("Short is ready to download");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="outline" onClick={run} disabled={busy}>
        {busy ? `Cutting… ${pct}%` : url ? "✂ Cut again" : "✂ Make downloadable Short"}
      </Button>
      {url ? (
        <a
          href={downloadUrl(url, clip.title ?? "short")}
          download
          className="self-center text-sm font-semibold text-primary underline"
        >
          ⬇ Download Short
        </a>
      ) : null}
    </>
  );
}

/** Cuts every remaining moment into a Short, one after another. */
function ExportAllShorts({
  clips,
  sourceUrl,
  onChange,
}: {
  clips: ProjectData["clips"];
  sourceUrl: string;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const brand = useBrandStyle();
  const attach = useServerFn(attachRenderedVideo);
  const [stage, setStage] = useState<string | null>(null);

  const todo = clips.filter((c) => !c.video_path);
  if (!todo.length) return null;

  const run = async () => {
    if (!user) return;
    if (!pickMimeType()) {
      toast.error("This browser cannot export video. Try Chrome or Edge.");
      return;
    }
    try {
      for (let i = 0; i < todo.length; i++) {
        setStage(`Cutting Short ${i + 1} of ${todo.length}…`);
        await cutShort({
          clip: todo[i]!,
          sourceUrl,
          brand,
          userId: user.id,
          attach,
          onProgress: (p) => setStage(`Cutting Short ${i + 1} of ${todo.length} · ${p}%`),
        });
      }
      setStage(null);
      onChange();
      toast.success("All Shorts are ready to download");
    } catch (e) {
      setStage(null);
      onChange();
      toast.error(e instanceof Error ? e.message : "Could not cut all the Shorts");
    }
  };

  return (
    <Button onClick={() => void run()} disabled={!!stage}>
      {stage ?? `✂ Make all ${todo.length} Shorts downloadable`}
    </Button>
  );
}

/** Clip discovery explorer: every moment the AI considered but did not select, and why. */
function RejectedExplorer({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const list = useServerFn(listRejectedCandidates);
  const q = useQuery({
    queryKey: ["rejected", projectId],
    queryFn: () => list({ data: { projectId } }),
    enabled: open,
  });

  return (
    <Card className="space-y-3">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-left"
      >
        <h2 className="text-lg">🔍 Moments we didn’t pick</h2>
        <span className="text-sm text-primary">{open ? "Hide" : "Explore"}</span>
      </button>
      {open && (
        <>
          {q.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : !q.data?.length ? (
            <p className="text-sm text-muted-foreground">Every moment the AI found made the cut.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {q.data.map((c) => (
                <li key={c.id} className="border-b border-border pb-3 last:border-0">
                  <div className="flex items-center gap-2">
                    <ViralScore
                      score={c.viral_score}
                      scores={(c.scores ?? {}) as FactorScores}
                      size="sm"
                    />
                    <span className="font-semibold">{c.title || c.hook || "Untitled moment"}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {Number(c.start_s).toFixed(0)}s – {Number(c.end_s).toFixed(0)}s ·{" "}
                    {c.reject_reason}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
