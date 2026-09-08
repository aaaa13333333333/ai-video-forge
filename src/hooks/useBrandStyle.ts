import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getBrandKit } from "@/lib/brand.functions";
import { brandFromKit, type BrandKitRow, type BrandStyle } from "@/lib/brand";

/** The user's Brand Kit colours, fonts, logo and intro/outro text. */
export function useBrandStyle(): BrandStyle {
  const load = useServerFn(getBrandKit);
  const q = useQuery({ queryKey: ["brand-kit"], queryFn: () => load({}) });
  const kit = (q.data?.kit ?? null) as BrandKitRow;
  const logoUrl = kit?.logo_path ? (q.data?.urls?.[kit.logo_path] ?? null) : null;
  return brandFromKit(kit, logoUrl);
}
