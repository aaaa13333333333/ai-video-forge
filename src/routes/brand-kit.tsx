import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup, Field } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { getBrandKit, saveBrandKit } from "@/lib/brand.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/brand-kit")({
  head: () => ({
    meta: [
      { title: "Brand Kit — Auto Branding for Every Video | Mr Clipper" },
      {
        name: "description",
        content:
          "Logo, colors, fonts, watermark, intro, outro and caption style applied automatically to every video.",
      },
      { property: "og:title", content: "Brand Kit — Auto Branding for Every Video" },
      { property: "og:description", content: "Set it once, applied to every render." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <BrandKit />
    </RequireAuth>
  ),
});

const CAPTIONS = ["Mr Clipper Bold", "Viral", "Clean", "Cinematic", "Minimal", "Highlight", "Karaoke"];
const POSITIONS = ["Bottom right", "Bottom left", "Top right", "Top left", "Center"];
const VOICES = ["Male", "Female", "Neutral"];
const PLATFORMS = ["TikTok", "YouTube Shorts", "Instagram Reels", "YouTube", "LinkedIn", "X"];
const STYLES = ["Cinematic", "Viral Social", "Educational", "Motivational", "Faceless", "Luxury", "UGC"];

type Form = {
  brand_name: string;
  primary_color: string;
  secondary_color: string;
  display_font: string;
  caption_font: string;
  caption_style: string;
  watermark_position: string;
  watermark_opacity: number;
  intro_text: string;
  outro_text: string;
  default_voice: string;
  default_style: string;
  default_platform: string;
  logo_path: string;
};

const EMPTY: Form = {
  brand_name: "",
  primary_color: "#FFD400",
  secondary_color: "#0A0A0A",
  display_font: "Archivo Black",
  caption_font: "Space Grotesk",
  caption_style: "Mr Clipper Bold",
  watermark_position: "Bottom right",
  watermark_opacity: 70,
  intro_text: "",
  outro_text: "",
  default_voice: "Male",
  default_style: "Motivational",
  default_platform: "TikTok",
  logo_path: "",
};

function Input({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
      />
    </label>
  );
}

function BrandKit() {
  const load = useServerFn(getBrandKit);
  const save = useServerFn(saveBrandKit);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ["brand-kit"], queryFn: () => load({}) });

  useEffect(() => {
    if (!data) return;
    const kit = data.kit as Record<string, unknown> | null;
    if (kit) {
      setForm({
        ...EMPTY,
        ...Object.fromEntries(
          Object.entries(kit).filter(([k, v]) => k in EMPTY && v !== null && v !== undefined),
        ),
      } as Form);
    }
    const urls = (data.urls ?? {}) as Record<string, string>;
    const path = (kit?.["logo_path"] as string | undefined) ?? "";
    setLogoUrl(path ? (urls[path] ?? null) : null);
  }, [data]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const saving = useMutation({
    mutationFn: () =>
      save({
        data: {
          ...form,
          watermark_opacity: Number(form.watermark_opacity) || 0,
          ...(form.logo_path ? { logo_path: form.logo_path } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("Brand kit saved — new videos will use it");
      qc.invalidateQueries({ queryKey: ["brand-kit"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  const uploadLogo = async (file: File) => {
    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error("Please sign in again");
      const path = `${userId}/brand/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
      const { error } = await supabase.storage.from("media").upload(path, file);
      if (error) throw error;
      set("logo_path", path);
      setLogoUrl(URL.createObjectURL(file));
      await save({ data: { ...form, logo_path: path } });
      toast.success("Logo uploaded");
      qc.invalidateQueries({ queryKey: ["brand-kit"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell>
      <PageHead
        eyebrow="Brand Kit"
        title="Your brand, applied automatically"
        subtitle="Saved once and reused as the starting point for every new video, clip and thumbnail."
      />

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your brand…</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-5">
            <h2 className="text-lg">Identity</h2>
            <Input label="Brand name" value={form.brand_name} onChange={(v) => set("brand_name", v)} placeholder="Mr Clipper" />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="mb-1.5 block text-sm font-semibold">Primary color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.primary_color}
                    onChange={(e) => set("primary_color", e.target.value)}
                    className="h-11 w-14 rounded-lg border border-input bg-background"
                  />
                  <span className="text-sm text-muted-foreground">{form.primary_color}</span>
                </div>
              </div>
              <div>
                <span className="mb-1.5 block text-sm font-semibold">Secondary color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.secondary_color}
                    onChange={(e) => set("secondary_color", e.target.value)}
                    className="h-11 w-14 rounded-lg border border-input bg-background"
                  />
                  <span className="text-sm text-muted-foreground">{form.secondary_color}</span>
                </div>
              </div>
            </div>
            <Input label="Display font" value={form.display_font} onChange={(v) => set("display_font", v)} />
            <Input label="Caption font" value={form.caption_font} onChange={(v) => set("caption_font", v)} />
            <Field label="Logo">
              <div className="flex items-center gap-4">
                <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Your brand logo" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-muted-foreground">No logo</span>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadLogo(f);
                  }}
                />
                <Button variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? "Uploading…" : "Upload logo"}
                </Button>
              </div>
            </Field>
          </Card>

          <div className="space-y-5">
            <Card className="space-y-5">
              <h2 className="text-lg">Captions & watermark</h2>
              <Field label="Caption style">
                <ChipGroup options={CAPTIONS} value={form.caption_style} onChange={(v) => set("caption_style", v)} />
              </Field>
              <Field label="Watermark position">
                <ChipGroup
                  options={POSITIONS}
                  value={form.watermark_position}
                  onChange={(v) => set("watermark_position", v)}
                />
              </Field>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">
                  Watermark opacity — {form.watermark_opacity}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={form.watermark_opacity}
                  onChange={(e) => set("watermark_opacity", Number(e.target.value))}
                  className="w-full accent-[var(--color-primary)]"
                />
              </label>
            </Card>

            <Card className="space-y-5">
              <h2 className="text-lg">Intro, outro & defaults</h2>
              <Input label="Intro line" value={form.intro_text} onChange={(v) => set("intro_text", v)} placeholder="Welcome back" />
              <Input label="Outro / call to action" value={form.outro_text} onChange={(v) => set("outro_text", v)} placeholder="Follow for more" />
              <Field label="Default voice">
                <ChipGroup options={VOICES} value={form.default_voice} onChange={(v) => set("default_voice", v)} />
              </Field>
              <Field label="Default style">
                <ChipGroup options={STYLES} value={form.default_style} onChange={(v) => set("default_style", v)} />
              </Field>
              <Field label="Default platform">
                <ChipGroup options={PLATFORMS} value={form.default_platform} onChange={(v) => set("default_platform", v)} />
              </Field>
            </Card>

            <Button size="lg" className="w-full" disabled={saving.isPending} onClick={() => saving.mutate()}>
              {saving.isPending ? "Saving…" : "Save brand kit"}
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
