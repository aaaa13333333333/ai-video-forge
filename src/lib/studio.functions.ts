import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const VOICE_MAP: Record<string, string> = {
  Male: "onyx",
  Female: "nova",
  Neutral: "alloy",
};

const BriefSchema = z.object({
  prompt: z.string().min(3),
  mode: z.string().default("Idea to Video"),
  platform: z.string().default("TikTok"),
  format: z.string().default("9:16 Vertical"),
  length: z.string().default("45s"),
  style: z.string().default("Motivational"),
  voice: z.string().default("Male"),
  tone: z.string().default("Storytelling"),
  language: z.string().default("English"),
  captionStyle: z.string().default("Mr Clipper Bold"),
  music: z.string().default("AI decides"),
  template: z.string().max(60).optional(),
  useBrand: z.boolean().default(true),
});

type Brief = z.infer<typeof BriefSchema>;

type ScriptResult = {
  title: string;
  hook: string;
  script: string;
  cta: string;
  hooks: string[];
  titles: string[];
  descriptions: Record<string, string>;
  hashtags: { broad: string[]; niche: string[]; topic: string[] };
  music: string;
  scenes: {
    start_s: number;
    end_s: number;
    narration: string;
    visual: string;
    transition: string;
    camera: string;
    overlay: string;
    media_source: string;
  }[];
};

type BrandRow = {
  brand_name?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  display_font?: string | null;
  caption_font?: string | null;
  caption_style?: string | null;
  watermark_position?: string | null;
  watermark_opacity?: number | null;
  logo_path?: string | null;
  intro_text?: string | null;
  outro_text?: string | null;
};

function brandDirection(kit: BrandRow | null) {
  if (!kit) return "";
  const bits = [
    kit.brand_name ? `Brand: ${kit.brand_name}.` : "",
    `Brand palette: primary ${kit.primary_color ?? "#FFD400"}, secondary ${kit.secondary_color ?? "#0A0A0A"} — describe visuals whose lighting, props and colour grade sit naturally with that palette.`,
    kit.caption_style ? `On-screen text style: ${kit.caption_style}.` : "",
    kit.intro_text ? `Open with the brand line: "${kit.intro_text}".` : "",
    kit.outro_text ? `Close the call to action with: "${kit.outro_text}".` : "",
  ].filter(Boolean);
  return bits.join(" ");
}

function scriptSystemPrompt(brief: Brief, kit: BrandRow | null) {
  return [
    "You are the script and scene director of Mr Clipper, a short-form video studio.",
    "Return ONLY JSON with these keys:",
    "title, hook, script, cta, hooks (3 alternative opening lines), titles (7 options mixing curiosity, educational, emotional, short and SEO-friendly),",
    "descriptions (object keyed by tiktok, youtube, instagram, facebook, linkedin),",
    'hashtags (object with broad, niche, topic arrays of strings starting with "#"),',
    "music (one music category name), and scenes (array).",
    "Each scene: start_s, end_s (numbers, seconds), narration, visual (a vivid image/footage description),",
    'transition (Cut, Fade, Zoom, Swipe, Blur, Flash or Match cut), camera (Zoom in, Zoom out, Pan left, Pan right, Camera push, Camera pull, Cinematic movement or Static), overlay (2-5 words of on-screen text, uppercase), media_source ("AI generated", "Stock footage" or "User media").',
    `Language: ${brief.language}. Platform: ${brief.platform}. Style: ${brief.style}. Format: ${brief.format}.`,
    `Target length: ${brief.length === "AI decides" ? "choose the best duration for the topic" : brief.length}. Keep narration speakable at about 2.5 words per second and make scenes 4-8 seconds each.`,
    brandDirection(kit),
    "The hook must establish the topic within the first three seconds. Never promise that a video will go viral.",
  ]
    .filter(Boolean)
    .join(" ");
}

export const generateScript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => BriefSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { generateJson } = await import("./ai-providers.server");

    // The Brand Kit is read server-side so every template run is truly on-brand.
    let kit: BrandRow | null = null;
    if (data.useBrand) {
      const { data: row } = await context.supabase
        .from("brand_kits")
        .select("*")
        .eq("user_id", context.userId)
        .maybeSingle();
      kit = (row as BrandRow | null) ?? null;
    }

    const { data: result, provider } = await generateJson<ScriptResult>({
      system: scriptSystemPrompt(data, kit),
      content: data.prompt,
    });

    const scenes = (result.scenes ?? []).slice(0, 24);
    const { data: project, error } = await context.supabase
      .from("projects")
      .insert({
        user_id: context.userId,
        kind: "create",
        title: result.title || data.prompt.slice(0, 70),
        prompt: data.prompt,
        mode: data.mode,
        platform: data.platform,
        format: data.format,
        length: data.length,
        style: data.style,
        voice: data.voice,
        tone: data.tone,
        language: data.language,
        caption_style: kit?.caption_style ?? data.captionStyle,
        music: result.music || data.music,
        hook: result.hook,
        script: result.script,
        status: "Generated",
        meta: {
          cta: result.cta ?? "",
          hooks: result.hooks ?? [],
          titles: result.titles ?? [],
          descriptions: result.descriptions ?? {},
          hashtags: result.hashtags ?? {},
          provider: provider.model,
          template: data.template ?? null,
          brand: kit
            ? {
                brand_name: kit.brand_name ?? null,
                primary_color: kit.primary_color ?? null,
                secondary_color: kit.secondary_color ?? null,
                display_font: kit.display_font ?? null,
                caption_font: kit.caption_font ?? null,
                caption_style: kit.caption_style ?? null,
                watermark_position: kit.watermark_position ?? null,
                watermark_opacity: kit.watermark_opacity ?? null,
                logo_path: kit.logo_path ?? null,
                intro_text: kit.intro_text ?? null,
                outro_text: kit.outro_text ?? null,
              }
            : null,
        },
      })
      .select()
      .single();
    if (error || !project) throw new Error(error?.message ?? "Could not save the project");

    if (scenes.length) {
      const { error: sceneError } = await context.supabase.from("scenes").insert(
        scenes.map((s, idx) => ({
          user_id: context.userId,
          project_id: project.id,
          idx,
          start_s: Number(s.start_s) || 0,
          end_s: Number(s.end_s) || 0,
          narration: s.narration ?? "",
          visual: s.visual ?? "",
          transition: s.transition ?? "Cut",
          camera: s.camera ?? "Static",
          overlay: s.overlay ?? "",
          media_source: s.media_source ?? "AI generated",
        })),
      );
      if (sceneError) throw new Error(sceneError.message);
    }

    await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: project.id,
      kind: "script",
      name: `${project.title} — script`,
      content: `${result.hook}\n\n${result.script}\n\n${result.cta ?? ""}`,
      tags: [data.style, data.platform],
      meta: { language: data.language },
    });

    return { projectId: project.id as string, provider: provider.model };
  });

export const getProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { signedUrls } = await import("./storage.server");
    const [{ data: project }, { data: scenes }, { data: clips }, { data: jobs }] =
      await Promise.all([
        context.supabase.from("projects").select("*").eq("id", data.id).maybeSingle(),
        context.supabase.from("scenes").select("*").eq("project_id", data.id).order("idx"),
        context.supabase.from("clips").select("*").eq("project_id", data.id).order("idx"),
        context.supabase
          .from("jobs")
          .select("*")
          .eq("project_id", data.id)
          .order("created_at", { ascending: false }),
      ]);
    if (!project) throw new Error("Project not found");

    const urls = await signedUrls([
      project.source_path,
      project.video_path,
      (project.meta as Record<string, unknown>)?.["audio_path"] as string | undefined,
      ...(scenes ?? []).flatMap((s) => [s.image_path, s.video_path, s.audio_path]),
      ...(clips ?? []).flatMap((c) => [c.thumbnail_path, c.video_path]),
    ]);

    return { project, scenes: scenes ?? [], clips: clips ?? [], jobs: jobs ?? [], urls };
  });

export const regenerateScript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), instruction: z.string().optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { generateJson } = await import("./ai-providers.server");
    const { data: project } = await context.supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const brief = BriefSchema.parse({
      prompt: project.prompt ?? project.title,
      mode: project.mode ?? undefined,
      platform: project.platform ?? undefined,
      format: project.format,
      length: project.length ?? undefined,
      style: project.style ?? undefined,
      voice: project.voice ?? undefined,
      tone: project.tone ?? undefined,
      language: project.language,
      captionStyle: project.caption_style ?? undefined,
      music: project.music ?? undefined,
    });

    const { data: result } = await generateJson<ScriptResult>({
      system: scriptSystemPrompt(
        brief,
        ((project.meta as Record<string, unknown>)?.["brand"] as BrandRow | null) ?? null,
      ),
      content: `${brief.prompt}\n\nPrevious script:\n${project.script ?? ""}\n\nRevision request: ${
        data.instruction ?? "Write a stronger version with a sharper hook and tighter pacing."
      }`,
    });

    await context.supabase
      .from("projects")
      .update({
        hook: result.hook,
        script: result.script,
        meta: {
          ...((project.meta as Record<string, unknown>) ?? {}),
          hooks: result.hooks ?? [],
          titles: result.titles ?? [],
          descriptions: result.descriptions ?? {},
          hashtags: result.hashtags ?? {},
          cta: result.cta ?? "",
        },
      })
      .eq("id", data.id);

    await context.supabase.from("scenes").delete().eq("project_id", data.id);
    const scenes = (result.scenes ?? []).slice(0, 24);
    if (scenes.length) {
      await context.supabase.from("scenes").insert(
        scenes.map((s, idx) => ({
          user_id: context.userId,
          project_id: data.id,
          idx,
          start_s: Number(s.start_s) || 0,
          end_s: Number(s.end_s) || 0,
          narration: s.narration ?? "",
          visual: s.visual ?? "",
          transition: s.transition ?? "Cut",
          camera: s.camera ?? "Static",
          overlay: s.overlay ?? "",
          media_source: s.media_source ?? "AI generated",
        })),
      );
    }
    return { ok: true };
  });

export const saveScript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({ id: z.string().uuid(), script: z.string(), hook: z.string().optional() })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("projects")
      .update({ script: data.script, ...(data.hook ? { hook: data.hook } : {}) })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Generates the still visual for one scene (cheap draft tier by default). */
export const generateSceneVisual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({ sceneId: z.string().uuid(), quality: z.enum(["draft", "final"]).default("draft") })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { generateImage } = await import("./ai-providers.server");
    const { uploadMedia, signedUrl } = await import("./storage.server");

    const { data: scene } = await context.supabase
      .from("scenes")
      .select("*, projects(style, format, caption_style)")
      .eq("id", data.sceneId)
      .maybeSingle();
    if (!scene) throw new Error("Scene not found");

    const project = scene.projects as { style?: string; format?: string } | null;
    const vertical = (project?.format ?? "9:16").startsWith("9:16");
    const prompt = [
      scene.visual,
      `Style: ${project?.style ?? "cinematic"}.`,
      vertical
        ? "Vertical 9:16 composition with the subject in the safe centre."
        : "Wide 16:9 composition.",
      "Photographic, high detail, no text, no watermark, no logos.",
    ].join(" ");

    const { bytes, contentType, provider } = await generateImage({
      prompt,
      draft: data.quality === "draft",
    });
    const ext = contentType.includes("jpeg") ? "jpg" : "png";
    const path = await uploadMedia({
      userId: context.userId,
      path: `scenes/${scene.id}-${Date.now()}.${ext}`,
      bytes,
      contentType,
    });

    await context.supabase.from("scenes").update({ image_path: path }).eq("id", scene.id);
    await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: scene.project_id,
      kind: "image",
      name: `Scene ${(scene.idx ?? 0) + 1} visual`,
      path,
      meta: { provider: provider.model, quality: data.quality },
    });

    return { path, url: await signedUrl(path), provider: provider.model };
  });

/** Voiceover for the whole script. */
export const generateVoiceover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { generateSpeech } = await import("./ai-providers.server");
    const { uploadMedia, signedUrl } = await import("./storage.server");

    const { data: project } = await context.supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (!project) throw new Error("Project not found");
    const text = [project.hook, project.script].filter(Boolean).join("\n\n").trim();
    if (!text) throw new Error("Generate a script first.");

    const { bytes, provider } = await generateSpeech({
      text: `Tone: ${project.tone ?? "storytelling"}. ${text}`,
      voice: VOICE_MAP[project.voice ?? "Male"] ?? "onyx",
    });
    const path = await uploadMedia({
      userId: context.userId,
      path: `voice/${project.id}-${Date.now()}.mp3`,
      bytes,
      contentType: "audio/mpeg",
    });

    await context.supabase
      .from("projects")
      .update({
        meta: { ...((project.meta as Record<string, unknown>) ?? {}), audio_path: path },
      })
      .eq("id", project.id);
    await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: project.id,
      kind: "audio",
      name: `${project.title} — voiceover`,
      path,
      meta: { voice: project.voice, tone: project.tone, provider: provider.model },
    });

    return { path, url: await signedUrl(path), provider: provider.model };
  });

/** Thumbnail concepts. */
export const generateThumbnails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), count: z.number().min(1).max(4).default(4) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { generateImage } = await import("./ai-providers.server");
    const { uploadMedia, signedUrl } = await import("./storage.server");

    const { data: project } = await context.supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const angles = [
      "bold close-up with dramatic lighting",
      "wide cinematic establishing shot",
      "high-contrast graphic composition with negative space for a headline",
      "candid documentary-style moment",
    ];

    const results: { path: string; url: string | null }[] = [];
    for (let i = 0; i < data.count; i++) {
      const { bytes, contentType } = await generateImage({
        prompt: `Thumbnail concept for a ${project.style ?? "motivational"} short video about: ${
          project.prompt ?? project.title
        }. ${angles[i % angles.length]}. Vertical 9:16 framing, no text, no watermark.`,
        draft: true,
      });
      const path = await uploadMedia({
        userId: context.userId,
        path: `thumbnails/${project.id}-${Date.now()}-${i}.png`,
        bytes,
        contentType,
      });
      await context.supabase.from("assets").insert({
        user_id: context.userId,
        project_id: project.id,
        kind: "thumbnail",
        name: `${project.title} — thumbnail ${i + 1}`,
        path,
      });
      results.push({ path, url: await signedUrl(path) });
    }
    return { thumbnails: results };
  });

/** Starts a paid AI video clip for one scene and records it as a job. */
export const startSceneVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        sceneId: z.string().uuid(),
        quality: z.enum(["draft", "final"]).default("draft"),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { startVideoJob } = await import("./ai-providers.server");

    const { data: scene } = await context.supabase
      .from("scenes")
      .select("*, projects(style, format)")
      .eq("id", data.sceneId)
      .maybeSingle();
    if (!scene) throw new Error("Scene not found");

    const { count } = await context.supabase
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("project_id", scene.project_id)
      .eq("type", "VIDEO_GENERATION");
    if ((count ?? 0) >= 12) throw new Error("This project reached its video generation limit.");

    const project = scene.projects as { style?: string; format?: string } | null;
    const seconds = Math.max(
      3,
      Math.min(10, Math.round(Number(scene.end_s) - Number(scene.start_s)) || 5),
    );
    const { id, provider } = await startVideoJob({
      prompt: [
        scene.visual,
        `Camera: ${scene.camera ?? "static"}.`,
        `Style: ${project?.style ?? "cinematic"}, single continuous shot.`,
        "No dialogue, no on-screen text. Subtle ambient sound only.",
      ].join(" "),
      seconds,
      resolution: data.quality === "draft" ? "360p" : "720p",
      aspectRatio: (project?.format ?? "9:16").startsWith("16:9") ? "16:9" : "9:16",
    });

    const { data: job, error } = await context.supabase
      .from("jobs")
      .insert({
        user_id: context.userId,
        project_id: scene.project_id,
        type: "VIDEO_GENERATION",
        status: "running",
        provider: provider.model,
        result: { gateway_id: id, scene_id: scene.id, quality: data.quality },
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { jobId: job.id as string, provider: provider.model };
  });

/** Polled by the browser: advances a video job and stores the finished clip. */
export const pollSceneVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ jobId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { getVideoJob, downloadVideo } = await import("./ai-providers.server");
    const { uploadMedia, signedUrl } = await import("./storage.server");

    const { data: job } = await context.supabase
      .from("jobs")
      .select("*")
      .eq("id", data.jobId)
      .maybeSingle();
    if (!job) throw new Error("Job not found");
    const result = (job.result ?? {}) as Record<string, string>;
    if (job.status === "completed") {
      return { status: "completed", url: await signedUrl(result["video_path"]) };
    }

    const remote = await getVideoJob(result["gateway_id"]!);
    if (remote.status === "failed") {
      await context.supabase
        .from("jobs")
        .update({ status: "failed", error: remote.error?.message ?? "Generation failed" })
        .eq("id", job.id);
      return { status: "failed", error: remote.error?.message ?? "Generation failed" };
    }
    if (remote.status !== "completed") {
      await context.supabase
        .from("jobs")
        .update({ status: "running", progress: remote.progress ?? 0 })
        .eq("id", job.id);
      return { status: "running", progress: remote.progress ?? 0 };
    }

    const bytes = await downloadVideo(result["gateway_id"]!);
    const path = await uploadMedia({
      userId: context.userId,
      path: `clips/${result["scene_id"]}-${Date.now()}.mp4`,
      bytes,
      contentType: "video/mp4",
    });
    await context.supabase
      .from("scenes")
      .update({ video_path: path })
      .eq("id", result["scene_id"]!);
    await context.supabase
      .from("jobs")
      .update({ status: "completed", progress: 100, result: { ...result, video_path: path } })
      .eq("id", job.id);
    await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: job.project_id,
      kind: "video",
      name: `Scene clip`,
      path,
      meta: { provider: job.provider },
    });

    return { status: "completed", url: await signedUrl(path) };
  });

export const listProviders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { providerSummary } = await import("./ai-providers.server");
    return providerSummary();
  });
