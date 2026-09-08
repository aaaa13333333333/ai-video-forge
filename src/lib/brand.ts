/**
 * Brand Kit styling shared by the wizard, the templates and the renderers.
 * Browser-safe: no server imports.
 */

export type BrandKitRow = {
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
  default_voice?: string | null;
  default_style?: string | null;
  default_platform?: string | null;
} | null;

export type BrandStyle = {
  brandName: string | null;
  primaryColor: string;
  secondaryColor: string;
  displayFont: string;
  captionFont: string;
  captionStyle: string | null;
  watermarkPosition: string;
  watermarkOpacity: number;
  logoUrl: string | null;
  introText: string | null;
  outroText: string | null;
};

export const DEFAULT_BRAND: BrandStyle = {
  brandName: null,
  primaryColor: "#FFD400",
  secondaryColor: "#0A0A0A",
  displayFont: "Archivo Black",
  captionFont: "Space Grotesk",
  captionStyle: null,
  watermarkPosition: "Bottom right",
  watermarkOpacity: 70,
  logoUrl: null,
  introText: null,
  outroText: null,
};

/** Turns a stored brand kit row (+ signed logo URL) into render-ready styling. */
export function brandFromKit(kit: BrandKitRow, logoUrl?: string | null): BrandStyle {
  if (!kit) return { ...DEFAULT_BRAND, logoUrl: logoUrl ?? null };
  return {
    brandName: kit.brand_name?.trim() || null,
    primaryColor: kit.primary_color || DEFAULT_BRAND.primaryColor,
    secondaryColor: kit.secondary_color || DEFAULT_BRAND.secondaryColor,
    displayFont: kit.display_font || DEFAULT_BRAND.displayFont,
    captionFont: kit.caption_font || DEFAULT_BRAND.captionFont,
    captionStyle: kit.caption_style?.trim() || null,
    watermarkPosition: kit.watermark_position || DEFAULT_BRAND.watermarkPosition,
    watermarkOpacity:
      typeof kit.watermark_opacity === "number"
        ? kit.watermark_opacity
        : DEFAULT_BRAND.watermarkOpacity,
    logoUrl: logoUrl ?? null,
    introText: kit.intro_text?.trim() || null,
    outroText: kit.outro_text?.trim() || null,
  };
}

/** CSS font stack for a brand font name. */
export function fontStack(name: string) {
  return `"${name}", "Space Grotesk", system-ui, sans-serif`;
}

/** Brand-aware wizard defaults: template first, then Brand Kit, then app default. */
export function brandedDefaults(
  template:
    | {
        prompt: string;
        mode: string;
        platform: string;
        format: string;
        length: string;
        style: string;
        voice: string;
        tone: string;
        captionStyle: string;
        music: string;
      }
    | undefined,
  kit: BrandKitRow,
) {
  return {
    prompt: template?.prompt ?? "",
    mode: template?.mode ?? "Idea to Video",
    platform: template?.platform ?? kit?.default_platform ?? "TikTok",
    format: template?.format ?? "9:16 Vertical",
    length: template?.length ?? "45s",
    style: template?.style ?? kit?.default_style ?? "Motivational",
    voice: template?.voice ?? kit?.default_voice ?? "Male",
    tone: template?.tone ?? "Storytelling",
    captionStyle: kit?.caption_style ?? template?.captionStyle ?? "Mr Clipper Bold",
    music: template?.music ?? "AI decides",
  };
}
