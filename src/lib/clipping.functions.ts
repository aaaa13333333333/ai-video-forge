import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { mergeSettings, type ClipSettings } from "@/lib/clip-settings";

const settingsSchema = z.record(z.string(), z.unknown());

/** Saved defaults, per-project overrides and the creator's own presets. */
export const loadClipSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ projectId: z.string().uuid().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: rows } = await context.supabase
      .from("clipping_settings")
      .select("id, name, is_preset, is_default, project_id, settings")
      .order("created_at", { ascending: true });
    const list = rows ?? [];
    const defaults = list.find((r) => r.is_default && !r.project_id)?.settings as
      | Partial<ClipSettings>
      | undefined;
    const perProject = data.projectId
      ? (list.find((r) => r.project_id === data.projectId)?.settings as
          | Partial<ClipSettings>
          | undefined)
      : undefined;
    return {
      settings: mergeSettings(defaults, perProject),
      presets: list
        .filter((r) => r.is_preset)
        .map((r) => ({ id: r.id, name: r.name, settings: r.settings as Partial<ClipSettings> })),
    };
  });

export const saveClipSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        settings: settingsSchema,
        projectId: z.string().uuid().optional(),
        asPreset: z.string().min(1).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const settings = mergeSettings(data.settings as Partial<ClipSettings>) as never;

    if (data.asPreset) {
      const { error } = await context.supabase
        .from("clipping_settings")
        .insert({ user_id: context.userId, name: data.asPreset, is_preset: true, settings });
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.projectId) {
      const { error } = await context.supabase.from("clipping_settings").upsert(
        { user_id: context.userId, project_id: data.projectId, name: "Project settings", settings },
        { onConflict: "project_id" },
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    const { data: existing } = await context.supabase
      .from("clipping_settings")
      .select("id")
      .is("project_id", null)
      .eq("is_default", true)
      .maybeSingle();
    const { error } = existing
      ? await context.supabase
          .from("clipping_settings")
          .update({ settings })
          .eq("id", existing.id)
      : await context.supabase.from("clipping_settings").insert({
          user_id: context.userId,
          name: "My defaults",
          is_default: true,
          settings,
        });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteClipPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("clipping_settings").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Reads the moments the AI found but did not select, with the reason each was dropped. */
export const listRejectedCandidates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ projectId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: rows } = await context.supabase
      .from("clip_candidates")
      .select("*")
      .eq("project_id", data.projectId)
      .order("viral_score", { ascending: false });
    return rows ?? [];
  });

/** Asks the AI to configure the best clipping settings for one specific source. */
export const optimizeSettingsWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ projectId: z.string().uuid().optional(), notes: z.string().max(500).optional() }).parse(
      data ?? {},
    ),
  )
  .handler(async ({ data, context }) => {
    const { generateJson } = await import("./ai-providers.server");

    let context_text = data.notes ?? "";
    if (data.projectId) {
      const { data: project } = await context.supabase
        .from("projects")
        .select("title, format, meta")
        .eq("id", data.projectId)
        .maybeSingle();
      const meta = (project?.meta ?? {}) as Record<string, unknown>;
      context_text = [
        `Title: ${project?.title ?? ""}`,
        `Content type: ${meta["content_type"] ?? "unknown"}`,
        `Language: ${meta["language"] ?? "unknown"}`,
        `Speakers: ${JSON.stringify(meta["speakers"] ?? [])}`,
        `Summary: ${String(meta["summary"] ?? "").slice(0, 800)}`,
        context_text,
      ].join("\n");
    }
    if (!context_text.trim()) throw new Error("Analyse a video first so the AI has something to read.");

    const { data: result } = await generateJson<{
      settings: Partial<ClipSettings>;
      explanation: string;
    }>({
      capability: "text",
      system:
        "You configure Mr Clipper's clipping settings. Return ONLY JSON with keys settings and explanation. " +
        "settings may include mode, discovery, clipCount (number or 'ai'), minQuality, minViral, minDuration, maxDuration, " +
        "lengthStrategy, structures, hookStrength, pacing, removeDead, removeFillers, priorities, speakerFocus, ratio, " +
        "captions, captionAnimation, broll, silence, effects, platforms, quality, weights (10 factors summing to 100). " +
        "explanation is one short sentence for the creator.",
      content: [{ type: "text", text: `Configure the best settings for this source:\n${context_text}` }],
    });

    return {
      settings: mergeSettings(result.settings),
      explanation: result.explanation ?? "Settings tuned to this source.",
    };
  });
