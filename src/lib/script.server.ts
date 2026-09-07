import type { SupabaseClient } from "@supabase/supabase-js";

export type ScriptBrief = {
  prompt: string;
  mode: string;
  platform: string;
  format: string;
  length: string;
  style: string;
  voice: string;
  tone: string;
  language: string;
  captionStyle: string;
  music: string;
  series?: string | undefined;
};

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

export function scriptSystemPrompt(brief: ScriptBrief) {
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
    brief.series ? `This is one episode of the series "${brief.series}" — keep the tone consistent.` : "",
    "The hook must establish the topic within the first three seconds. Never promise that a video will go viral.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Generates a script + scenes and persists project, scenes and a reusable script asset. */
export async function createScriptProject(args: {
  supabase: SupabaseClient;
  userId: string;
  brief: ScriptBrief;
  extraMeta?: Record<string, unknown>;
}) {
  const { generateJson } = await import("./ai-providers.server");
  const { brief, supabase, userId } = args;
  const { data: result, provider } = await generateJson<ScriptResult>({
    system: scriptSystemPrompt(brief),
    content: brief.prompt,
    preferDraft: true,
  });

  const scenes = (result.scenes ?? []).slice(0, 24);
  const { data: project, error } = await supabase
    .from("projects")
    .insert({
      user_id: userId,
      kind: "create",
      title: result.title || brief.prompt.slice(0, 70),
      prompt: brief.prompt,
      mode: brief.mode,
      platform: brief.platform,
      format: brief.format,
      length: brief.length,
      style: brief.style,
      voice: brief.voice,
      tone: brief.tone,
      language: brief.language,
      caption_style: brief.captionStyle,
      music: result.music || brief.music,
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
        ...(brief.series ? { series: brief.series } : {}),
        ...(args.extraMeta ?? {}),
      },
    })
    .select()
    .single();
  if (error || !project) throw new Error(error?.message ?? "Could not save the project");

  if (scenes.length) {
    await supabase.from("scenes").insert(
      scenes.map((s, idx) => ({
        user_id: userId,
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
  }

  await supabase.from("assets").insert({
    user_id: userId,
    project_id: project.id,
    kind: "script",
    name: `${project.title} — script`,
    content: `${result.hook}\n\n${result.script}\n\n${result.cta ?? ""}`,
    tags: [brief.style, brief.platform],
    meta: { language: brief.language },
  });

  return { projectId: project.id as string, title: project.title as string, provider: provider.model };
}
