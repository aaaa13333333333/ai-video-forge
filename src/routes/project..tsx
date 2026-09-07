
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
    const t = audio && !audio.paused ? audio.currentTime : (performance.now() - startedAt.current) / 1000 + offset.current;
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
          <img src={currentImage} alt={current?.visual ?? ""} className="h-full w-full object-cover" />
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
        <Button onClick={() => (playing ? stop() : play())}>{playing ? "❚❚ Pause" : "▶ Play"}</Button>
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
