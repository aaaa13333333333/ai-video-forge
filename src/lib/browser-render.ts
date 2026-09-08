/**
 * Browser-side renderer.
 *
 * Produces a REAL video file from footage the user already has: it plays the
 * source through a canvas (cropped to the target shape, captions burned in),
 * captures the canvas plus the source audio, and records it. Used for clipper
 * Shorts (an actual cut of the uploaded video) and for exporting a studio
 * timeline with its narration.
 */

import { DEFAULT_BRAND, fontStack, type BrandStyle } from "./brand";

export type CaptionCue = { start: number; end: number; text: string };

export type ExportResolution = "720p" | "1080p";

export type RenderOptions = {
  videoUrl: string;
  start: number;
  end: number;
  vertical?: boolean;
  resolution?: ExportResolution;
  captions?: CaptionCue[];
  hook?: string | null;
  captionColor?: string;
  brand?: BrandStyle;
  onProgress?: (fraction: number) => void;
};

/** Pixel size of the output frame for a shape + quality. */
export function frameSize(vertical: boolean, resolution: ExportResolution = "1080p") {
  const long = resolution === "1080p" ? 1920 : 1280;
  const short = resolution === "1080p" ? 1080 : 720;
  return vertical ? { width: short, height: long } : { width: long, height: short };
}

function bitrateFor(resolution: ExportResolution) {
  return resolution === "1080p" ? 12_000_000 : 6_000_000;
}

export function pickMimeType() {
  const candidates = [
    'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
    "video/mp4",
    'video/webm;codecs="vp9,opus"',
    "video/webm",
  ];
  if (typeof MediaRecorder === "undefined") return null;
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  text: string,
  w: number,
  y: number,
  size: number,
  color: string,
  font = DEFAULT_BRAND.captionFont,
  outline = "rgba(0,0,0,0.85)",
) {
  ctx.font = `800 ${size}px ${fontStack(font)}`;
  ctx.textAlign = "center";
  const lines = wrapLines(ctx, text.toUpperCase(), w * 0.86);
  lines.forEach((l, i) => {
    const ly = y + i * size * 1.15;
    ctx.lineWidth = size * 0.18;
    ctx.strokeStyle = outline;
    ctx.strokeText(l, w / 2, ly);
    ctx.fillStyle = color;
    ctx.fillText(l, w / 2, ly);
  });
}

/** Loads the Brand Kit logo once so it can be watermarked on every frame. */
async function loadLogo(url: string | null | undefined) {
  if (!url) return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await new Promise<void>((r) => {
    img.onload = () => r();
    img.onerror = () => r();
  });
  return img.naturalWidth ? img : null;
}

/** Draws the Brand Kit logo in the chosen corner at the chosen opacity. */
function drawWatermark(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  brand: BrandStyle | undefined,
  w: number,
  h: number,
) {
  if (!logo || !brand) return;
  const pos = (brand.watermarkPosition ?? "Bottom right").toLowerCase();
  const pad = Math.round(w * 0.045);
  const lw = Math.round(w * 0.18);
  const lh = Math.round((logo.naturalHeight / logo.naturalWidth) * lw);
  const x = pos.includes("left") ? pad : pos.includes("center") ? (w - lw) / 2 : w - lw - pad;
  const y = pos.includes("top") ? pad : h - lh - pad;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (brand.watermarkOpacity ?? 70) / 100));
  ctx.drawImage(logo, x, y, lw, lh);
  ctx.restore();
}

/** Full-frame brand card used for the Brand Kit intro/outro text. */
function drawBrandCard(
  ctx: CanvasRenderingContext2D,
  text: string,
  brand: BrandStyle,
  w: number,
  h: number,
  scale: number,
) {
  ctx.fillStyle = brand.secondaryColor;
  ctx.fillRect(0, 0, w, h);
  drawBanner(ctx, text, w, h / 2, 58 * scale, brand.primaryColor, brand.displayFont, "transparent");
}

/** Renders [start, end] of videoUrl into a recorded video Blob. */
export async function renderSegment(opts: RenderOptions): Promise<{ blob: Blob; ext: string }> {
  const mimeType = pickMimeType();
  if (!mimeType) throw new Error("This browser cannot record video. Try Chrome or Edge.");

  const video = document.createElement("video");
  video.src = opts.videoUrl;
  video.crossOrigin = "anonymous";
  video.muted = false;
  video.playsInline = true;
  video.preload = "auto";

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Could not open the source video."));
  });

  const duration = Math.max(0.5, Math.min(opts.end, video.duration || opts.end) - opts.start);
  const vertical = opts.vertical !== false;
  const resolution = opts.resolution ?? "1080p";
  const size = frameSize(vertical, resolution);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the canvas.");

  video.currentTime = opts.start;
  await new Promise<void>((resolve) => {
    const done = () => resolve();
    video.onseeked = done;
    setTimeout(done, 1500);
  });

  const canvasStream = canvas.captureStream(30);
  const withAudio = video as HTMLVideoElement & { captureStream?: () => MediaStream };
  try {
    const src = withAudio.captureStream?.();
    src?.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
  } catch {
    /* silent export if the browser blocks audio capture */
  }

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(canvasStream, {
    mimeType,
    videoBitsPerSecond: bitrateFor(resolution),
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };

  const brand = opts.brand;
  const captionColor = opts.captionColor ?? brand?.primaryColor ?? "#FFE01B";
  const logo = await loadLogo(brand?.logoUrl);
  const textScale = canvas.width / 720;
  let raf = 0;
  const draw = () => {
    const t = video.currentTime;
    const vw = video.videoWidth || canvas.width;
    const vh = video.videoHeight || canvas.height;
    const scale = Math.max(canvas.width / vw, canvas.height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    ctx.fillStyle = brand?.secondaryColor ?? "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);

    if (opts.hook && t - opts.start < 2.5) {
      drawBanner(
        ctx,
        opts.hook,
        canvas.width,
        canvas.height * 0.18,
        54 * textScale,
        captionColor,
        brand?.displayFont,
      );
    }
    const cue = opts.captions?.find((c) => t >= c.start && t <= c.end);
    if (cue) {
      drawBanner(
        ctx,
        cue.text,
        canvas.width,
        canvas.height * 0.78,
        48 * textScale,
        "#FFFFFF",
        brand?.captionFont,
      );
    }
    drawWatermark(ctx, logo, brand, canvas.width, canvas.height);

    opts.onProgress?.(Math.min(1, (t - opts.start) / duration));
    raf = requestAnimationFrame(draw);
  };

  recorder.start(500);
  await video.play();
  draw();

  await new Promise<void>((resolve) => {
    const stop = () => {
      if (video.currentTime >= opts.end - 0.05 || video.ended) {
        video.pause();
        resolve();
      } else {
        setTimeout(stop, 100);
      }
    };
    stop();
  });

  cancelAnimationFrame(raf);
  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });
  canvasStream.getTracks().forEach((t) => t.stop());
  video.src = "";

  return { blob, ext: mimeType.startsWith("video/mp4") ? "mp4" : "webm" };
}

/** Plays a list of scene clips/images with narration into one recorded file. */
export type TimelineScene = {
  videoUrl?: string | null;
  imageUrl?: string | null;
  audioUrl?: string | null;
  seconds: number;
  narration?: string | null;
};

export async function renderTimeline({
  scenes,
  vertical = true,
  resolution = "1080p",
  captionColor,
  brand,
  onProgress,
}: {
  scenes: TimelineScene[];
  vertical?: boolean;
  resolution?: ExportResolution;
  captionColor?: string;
  brand?: BrandStyle;
  onProgress?: (fraction: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const mimeType = pickMimeType();
  if (!mimeType) throw new Error("This browser cannot record video. Try Chrome or Edge.");

  const size = frameSize(vertical, resolution);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the canvas.");
  const textScale = canvas.width / 720;
  const captionInk = captionColor ?? brand?.primaryColor ?? "#FFE01B";
  const logo = await loadLogo(brand?.logoUrl);

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const stream = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrateFor(resolution),
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };

  recorder.start(500);

  /** Holds a full-frame brand card (intro/outro) on screen for a moment. */
  const holdCard = (text: string, seconds: number) =>
    new Promise<void>((resolve) => {
      const from = performance.now();
      const tick = () => {
        drawBrandCard(ctx, text, brand ?? DEFAULT_BRAND, canvas.width, canvas.height, textScale);
        if ((performance.now() - from) / 1000 >= seconds) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });

  if (brand?.introText) await holdCard(brand.introText, 1.6);

  const total = scenes.reduce((s, x) => s + x.seconds, 0) || 1;
  let elapsed = 0;

  for (const scene of scenes) {
    const media = scene.videoUrl
      ? Object.assign(document.createElement("video"), {
          src: scene.videoUrl,
          crossOrigin: "anonymous",
          muted: true,
          loop: true,
          playsInline: true,
        })
      : null;
    const image = !media && scene.imageUrl ? new Image() : null;
    if (image && scene.imageUrl) {
      image.crossOrigin = "anonymous";
      image.src = scene.imageUrl;
      await new Promise<void>((r) => {
        image.onload = () => r();
        image.onerror = () => r();
      });
    }
    if (media) {
      await new Promise<void>((r) => {
        media.onloadeddata = () => r();
        media.onerror = () => r();
      });
      await media.play().catch(() => undefined);
    }

    let voice: HTMLAudioElement | null = null;
    if (scene.audioUrl) {
      voice = new Audio(scene.audioUrl);
      voice.crossOrigin = "anonymous";
      try {
        audioCtx.createMediaElementSource(voice).connect(dest);
        await voice.play();
      } catch {
        /* narration unavailable for this scene */
      }
    }

    const started = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const local = (performance.now() - started) / 1000;
        ctx.fillStyle = brand?.secondaryColor ?? "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const src: HTMLVideoElement | HTMLImageElement | null = media ?? image;
        if (src) {
          const vw = media ? media.videoWidth : (image as HTMLImageElement).naturalWidth;
          const vh = media ? media.videoHeight : (image as HTMLImageElement).naturalHeight;
          if (vw && vh) {
            const zoom = media ? 1 : 1 + Math.min(0.08, (local / scene.seconds) * 0.08);
            const scale = Math.max(canvas.width / vw, canvas.height / vh) * zoom;
            const dw = vw * scale;
            const dh = vh * scale;
            ctx.drawImage(src, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
          }
        }
        if (scene.narration) {
          drawBanner(
            ctx,
            scene.narration,
            canvas.width,
            canvas.height * 0.8,
            42 * textScale,
            captionInk,
            brand?.captionFont,
          );
        }
        drawWatermark(ctx, logo, brand, canvas.width, canvas.height);

        onProgress?.(Math.min(1, (elapsed + local) / total));
        if (local >= scene.seconds) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });

    elapsed += scene.seconds;
    media?.pause();
    voice?.pause();
  }

  if (brand?.outroText) await holdCard(brand.outroText, 1.8);

  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });
  stream.getTracks().forEach((t) => t.stop());
  await audioCtx.close().catch(() => undefined);
  return { blob, ext: mimeType.startsWith("video/mp4") ? "mp4" : "webm" };
}

/**
 * Joins the rendered parts of a long video into ONE finished file, with sound,
 * at the requested resolution. Each part plays end to end while the canvas is
 * recorded, so the result is a single continuous full-length video.
 */
export async function joinSegments({
  urls,
  vertical = true,
  resolution = "1080p",
  brand,
  onProgress,
}: {
  urls: string[];
  vertical?: boolean;
  resolution?: ExportResolution;
  brand?: BrandStyle;
  onProgress?: (fraction: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const mimeType = pickMimeType();
  if (!mimeType) throw new Error("This browser cannot join video. Try Chrome or Edge.");
  if (!urls.length) throw new Error("There are no parts to join yet.");

  const size = frameSize(vertical, resolution);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the canvas.");
  const logo = await loadLogo(brand?.logoUrl);

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const stream = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrateFor(resolution),
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recorder.start(500);

  for (let i = 0; i < urls.length; i++) {
    const video = document.createElement("video");
    video.src = urls[i] as string;
    video.crossOrigin = "anonymous";
    video.playsInline = true;
    video.preload = "auto";
    await new Promise<void>((resolve) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => resolve();
    });
    try {
      audioCtx.createMediaElementSource(video).connect(dest);
    } catch {
      /* part exported without sound if the browser blocks audio capture */
    }
    await video.play().catch(() => undefined);

    let raf = 0;
    const draw = () => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      ctx.fillStyle = brand?.secondaryColor ?? "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (vw && vh) {
        const scale = Math.max(canvas.width / vw, canvas.height / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        ctx.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      }
      drawWatermark(ctx, logo, brand, canvas.width, canvas.height);
      const part = video.duration ? video.currentTime / video.duration : 0;
      onProgress?.(Math.min(1, (i + part) / urls.length));
      raf = requestAnimationFrame(draw);
    };
    draw();

    await new Promise<void>((resolve) => {
      const check = () => {
        if (video.ended || (video.duration && video.currentTime >= video.duration - 0.05)) {
          resolve();
        } else {
          setTimeout(check, 100);
        }
      };
      video.onended = () => resolve();
      check();
    });
    cancelAnimationFrame(raf);
    video.pause();
  }

  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });
  stream.getTracks().forEach((t) => t.stop());
  await audioCtx.close().catch(() => undefined);
  return { blob, ext: mimeType.startsWith("video/mp4") ? "mp4" : "webm" };
}

/** Uploads a rendered file to the user's private media storage. */

export async function uploadRendered({
  supabase,
  userId,
  blob,
  ext,
  prefix,
}: {
  supabase: {
    storage: {
      from: (b: string) => {
        upload: (
          path: string,
          body: Blob,
          opts: { contentType: string; upsert: boolean },
        ) => Promise<{ error: { message: string } | null }>;
      };
    };
  };
  userId: string;
  blob: Blob;
  ext: string;
  prefix: string;
}) {
  const path = `${userId}/exports/${prefix}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("media")
    .upload(path, blob, { contentType: blob.type || `video/${ext}`, upsert: true });
  if (error) throw new Error(`Could not save the file: ${error.message}`);
  return path;
}

/**
 * Re-renders finished videos into one new file for the video studio: pieces in
 * the chosen order, trimmed, with titles, fades and a music bed mixed under
 * the original sound.
 */
export type ProgramClip = {
  videoUrl: string;
  start: number;
  end: number;
  text?: string | null;
  transition?: "cut" | "fade";
};

export async function renderProgram({
  clips,
  musicUrl,
  musicVolume = 0.35,
  voiceVolume = 1,
  titleText,
  vertical = true,
  resolution = "720p",
  brand,
  onProgress,
}: {
  clips: ProgramClip[];
  musicUrl?: string | null;
  musicVolume?: number;
  voiceVolume?: number;
  titleText?: string | null;
  vertical?: boolean;
  resolution?: ExportResolution;
  brand?: BrandStyle;
  onProgress?: (fraction: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const mimeType = pickMimeType();
  if (!mimeType) throw new Error("This browser cannot record video. Try Chrome or Edge.");
  if (!clips.length) throw new Error("Add at least one piece to the timeline first.");

  const size = frameSize(vertical, resolution);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the canvas.");
  const textScale = canvas.width / 720;
  const logo = await loadLogo(brand?.logoUrl);

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const stream = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  let music: HTMLAudioElement | null = null;
  if (musicUrl) {
    music = new Audio(musicUrl);
    music.crossOrigin = "anonymous";
    music.loop = true;
    try {
      const gain = audioCtx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, musicVolume));
      audioCtx.createMediaElementSource(music).connect(gain).connect(dest);
      await music.play();
    } catch {
      /* music unavailable in this browser */
    }
  }

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrateFor(resolution),
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recorder.start(500);

  if (titleText) {
    await new Promise<void>((resolve) => {
      const from = performance.now();
      const tick = () => {
        drawBrandCard(
          ctx,
          titleText,
          brand ?? DEFAULT_BRAND,
          canvas.width,
          canvas.height,
          textScale,
        );
        if ((performance.now() - from) / 1000 >= 1.6) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
  }

  const total = clips.reduce((s, c) => s + Math.max(0.3, c.end - c.start), 0) || 1;
  let elapsed = 0;

  for (const clip of clips) {
    const length = Math.max(0.3, clip.end - clip.start);
    const video = document.createElement("video");
    video.src = clip.videoUrl;
    video.crossOrigin = "anonymous";
    video.playsInline = true;
    video.preload = "auto";
    await new Promise<void>((resolve) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => resolve();
    });
    try {
      const gain = audioCtx.createGain();
      gain.gain.value = Math.max(0, Math.min(1.5, voiceVolume));
      audioCtx.createMediaElementSource(video).connect(gain).connect(dest);
    } catch {
      /* original sound unavailable in this browser */
    }
    video.currentTime = clip.start;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      setTimeout(resolve, 1200);
    });
    await video.play().catch(() => undefined);

    const fade = clip.transition === "fade";
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const local = (performance.now() - started) / 1000;
        ctx.fillStyle = brand?.secondaryColor ?? "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw && vh) {
          const scale = Math.max(canvas.width / vw, canvas.height / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          ctx.save();
          if (fade) {
            const inA = Math.min(1, local / 0.5);
            const outA = Math.min(1, Math.max(0, (length - local) / 0.5));
            ctx.globalAlpha = Math.min(inA, outA);
          }
          ctx.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
          ctx.restore();
        }
        if (clip.text) {
          drawBanner(
            ctx,
            clip.text,
            canvas.width,
            canvas.height * 0.2,
            48 * textScale,
            brand?.primaryColor ?? "#FFE01B",
            brand?.displayFont,
          );
        }
        drawWatermark(ctx, logo, brand, canvas.width, canvas.height);
        onProgress?.(Math.min(1, (elapsed + local) / total));
        if (local >= length || video.ended) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });

    elapsed += length;
    video.pause();
  }

  music?.pause();
  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });
  stream.getTracks().forEach((t) => t.stop());
  await audioCtx.close().catch(() => undefined);
  return { blob, ext: mimeType.startsWith("video/mp4") ? "mp4" : "webm" };
}
