import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const BrandSchema = z.object({
  brand_name: z.string().max(80).optional(),
  primary_color: z.string().max(20).optional(),
  secondary_color: z.string().max(20).optional(),
  display_font: z.string().max(60).optional(),
  caption_font: z.string().max(60).optional(),
  caption_style: z.string().max(60).optional(),
  watermark_position: z.string().max(40).optional(),
  watermark_opacity: z.number().int().min(0).max(100).optional(),
  logo_path: z.string().max(300).optional(),
  intro_text: z.string().max(300).optional(),
  outro_text: z.string().max(300).optional(),
  default_voice: z.string().max(40).optional(),
  default_style: z.string().max(40).optional(),
  default_platform: z.string().max(40).optional(),
});

export const getBrandKit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { signedUrls } = await import("./storage.server");
    const { data: kit } = await context.supabase
      .from("brand_kits")
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();
    const urls = await signedUrls([kit?.logo_path]);
    return { kit, urls };
  });

export const saveBrandKit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => BrandSchema.parse(data))
  .handler(async ({ data, context }) => {
    const clean: Record<string, string | number> = { user_id: context.userId };
    for (const [k, v] of Object.entries(data)) if (v !== undefined) clean[k] = v;
    const { data: kit, error } = await context.supabase
      .from("brand_kits")
      .upsert(clean as never, { onConflict: "user_id" })
      .select()
      .single();
    if (error) throw new Error(error.message);


    if (data.logo_path) {
      const { data: existing } = await context.supabase
        .from("assets")
        .select("id")
        .eq("user_id", context.userId)
        .eq("kind", "brand")
        .eq("path", data.logo_path)
        .maybeSingle();
      if (!existing) {
        await context.supabase.from("assets").insert({
          user_id: context.userId,
          kind: "brand",
          name: `${data.brand_name ?? "Brand"} logo`,
          path: data.logo_path,
          tags: ["logo"],
        });
      }
    }
    return { kit };
  });
