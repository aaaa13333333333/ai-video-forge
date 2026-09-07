import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const IdeaSchema = z.object({
  topic: z.string().min(2),
  count: z.number().int().min(3).max(100).default(10),
  platform: z.string().default("TikTok"),
});

export type Idea = { title: string; angle: string; hook: string };

export const generateIdeas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => IdeaSchema.parse(data))
  .handler(async ({ data }) => {
    const { generateJson } = await import("./ai-providers.server");
    const { data: result } = await generateJson<{ ideas: Idea[] }>({
      system: [
        "You generate short-form video ideas for a creator studio.",
        `Return ONLY JSON: { "ideas": [{ "title": string, "angle": string, "hook": string }] }.`,
        `Produce exactly ${data.count} distinct ideas for ${data.platform}. Titles under 70 characters.`,
        "Hooks are one spoken sentence that works in the first three seconds. Never promise virality.",
      ].join(" "),
      content: `Topic or niche: ${data.topic}`,
      preferDraft: true,
    });
    return { ideas: (result.ideas ?? []).slice(0, data.count) };
  });

const TrendSchema = z.object({ topic: z.string().min(2) });

export const generateTrends = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => TrendSchema.parse(data))
  .handler(async ({ data }) => {
    const { generateJson } = await import("./ai-providers.server");
    const { data: result } = await generateJson<{
      trends: { topic: string; why: string; hook: string }[];
    }>({
      system: [
        "You are a content trend assistant.",
        `Return ONLY JSON: { "trends": [{ "topic": string, "why": string, "hook": string }] } with 4 entries.`,
        "These are suggestions based on evergreen and seasonal interest, not guaranteed performance.",
      ].join(" "),
      content: `Niche: ${data.topic}`,
      preferDraft: true,
    });
    return { trends: (result.trends ?? []).slice(0, 4) };
  });

const BatchSchema = z.object({
  ideas: z.array(z.string().min(3)).min(1).max(10),
  platform: z.string().default("TikTok"),
  format: z.string().default("9:16 Vertical"),
  length: z.string().default("45s"),
  style: z.string().default("Motivational"),
  voice: z.string().default("Male"),
  tone: z.string().default("Storytelling"),
  language: z.string().default("English"),
  captionStyle: z.string().default("Mr Clipper Bold"),
  music: z.string().default("AI decides"),
  series: z.string().optional(),
});

export const batchGenerate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => BatchSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { createScriptProject } = await import("./script.server");
    const results: { idea: string; projectId?: string; title?: string; error?: string }[] = [];

    for (const idea of data.ideas) {
      try {
        const r = await createScriptProject({
          supabase: context.supabase,
          userId: context.userId,
          brief: {
            prompt: idea,
            mode: "Idea to Video",
            platform: data.platform,
            format: data.format,
            length: data.length,
            style: data.style,
            voice: data.voice,
            tone: data.tone,
            language: data.language,
            captionStyle: data.captionStyle,
            music: data.music,
            series: data.series,
          },
          extraMeta: { source: "content-factory" },
        });
        results.push({ idea, projectId: r.projectId, title: r.title });
      } catch (e) {
        results.push({ idea, error: e instanceof Error ? e.message : "Generation failed" });
      }
    }

    return { results };
  });
