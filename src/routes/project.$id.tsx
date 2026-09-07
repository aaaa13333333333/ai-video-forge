import { createFileRoute, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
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
import { analyzeSource, generateClipThumbnail } from "@/lib/clipper.functions";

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
      { property: "og:description", content: "Script, scenes, voice, visuals and export in one place." },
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
        <ClipperWorkspace id={id} data={data} onChange={invalidate} />
      ) : (
        <StudioWorkspace id={id} data={data} onChange={invalidate} meta={meta} />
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

  const [thumbUrls, setThumbUrls] = useState<string[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(
    (data.urls as Record<string, string>)[(meta as Record<string, string>)["audio_path"] ?? ""] ?? null,
  );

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
            <Button variant="outline" onClick={() => regenerating.mutate()} disabled={regenerating.isPending}>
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
        {[scene.transition, scene.camera, scene.overlay ? `Overlay: ${scene.overlay}` : null, scene.media_source]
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
        <Card className="space-y-4">
          {sourceUrl && data.project.source_path ? (
            <video ref={videoRef} src={sourceUrl} controls className="w-full rounded-lg bg-surface-2" />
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
          data.clips.map((clip) => (
            <Card key={clip.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{clip.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {Number(clip.start_s).toFixed(0)}s – {Number(clip.end_s).toFixed(0)}s · score{" "}
                    {clip.score}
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
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
