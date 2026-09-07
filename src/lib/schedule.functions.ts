import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const RangeSchema = z.object({ from: z.string(), to: z.string() });

export const listSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => RangeSchema.parse(data))
  .handler(async ({ data, context }) => {
    const [{ data: posts }, { data: projects }] = await Promise.all([
      context.supabase
        .from("scheduled_posts")
        .select("*")
        .gte("scheduled_for", data.from)
        .lte("scheduled_for", data.to)
        .order("scheduled_for"),
      context.supabase
        .from("projects")
        .select("id,title,kind,platform,status")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    return { posts: posts ?? [], projects: projects ?? [] };
  });

const CreateSchema = z.object({
  title: z.string().min(2).max(160),
  platform: z.string().default("TikTok"),
  scheduled_for: z.string(),
  scheduled_time: z.string().optional(),
  status: z.string().default("Draft"),
  campaign: z.string().max(80).optional(),
  series: z.string().max(80).optional(),
  notes: z.string().max(500).optional(),
  project_id: z.string().uuid().optional(),
});

export const schedulePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => CreateSchema.parse(data))
  .handler(async ({ data, context }) => {
    const row: Record<string, string> = { user_id: context.userId };
    for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== "") row[k] = String(v);
    const { data: post, error } = await context.supabase
      .from("scheduled_posts")
      .insert(row as never)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { post };
  });

export const updateSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.string().optional(),
        scheduled_for: z.string().optional(),
        platform: z.string().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { id, ...rest } = data;
    const patch: Record<string, string> = {};
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) patch[k] = v;
    const { error } = await context.supabase
      .from("scheduled_posts")
      .update(patch as never)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("scheduled_posts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
