import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const listProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("projects")
      .select("id, title, kind, format, length, style, status, platform, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    return data ?? [];
  });

export const listAssets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ kind: z.string().optional(), search: z.string().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { signedUrls } = await import("./storage.server");
    let query = context.supabase
      .from("assets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data.kind && data.kind !== "All") query = query.eq("kind", data.kind.toLowerCase());
    if (data.search) query = query.ilike("name", `%${data.search}%`);
    const { data: assets } = await query;
    const urls = await signedUrls((assets ?? []).map((a) => a.path));
    return { assets: assets ?? [], urls };
  });

/** Registers a file the browser uploaded straight into the private media area. */
export const registerAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        kind: z.enum(["video", "image", "audio", "thumbnail", "brand", "script"]),
        name: z.string().min(1),
        path: z.string().optional(),
        content: z.string().optional(),
        projectId: z.string().uuid().optional(),
        tags: z.array(z.string()).default([]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: asset, error } = await context.supabase
      .from("assets")
      .insert({
        user_id: context.userId,
        project_id: data.projectId ?? null,
        kind: data.kind,
        name: data.name,
        path: data.path ?? null,
        content: data.content ?? null,
        tags: data.tags,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return asset;
  });

export const deleteAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("assets").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reuseAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ assetId: z.string().uuid(), projectId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: asset } = await context.supabase
      .from("assets")
      .select("*")
      .eq("id", data.assetId)
      .maybeSingle();
    if (!asset) throw new Error("Asset not found");
    const { error } = await context.supabase.from("assets").insert({
      user_id: context.userId,
      project_id: data.projectId,
      kind: asset.kind,
      name: asset.name,
      path: asset.path,
      content: asset.content,
      tags: asset.tags,
      meta: { reused_from: asset.id },
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
