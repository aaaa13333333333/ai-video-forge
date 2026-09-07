import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function tally(rows: { k: string | null | undefined }[]) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = (r.k ?? "").trim();
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

export const getInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: projects }, { data: clips }, { data: assets }, { data: jobs }, { data: scenes }] =
      await Promise.all([
        context.supabase.from("projects").select("id,kind,platform,style,length,format,status,created_at"),
        context.supabase.from("clips").select("id,score,start_s,end_s,project_id"),
        context.supabase.from("assets").select("id,kind"),
        context.supabase.from("jobs").select("id,type,status,provider,created_at"),
        context.supabase.from("scenes").select("id,image_path,video_path,transition,camera"),
      ]);

    const p = projects ?? [];
    const c = clips ?? [];
    const s = scenes ?? [];

    const clipDurations = c
      .map((x) => Number(x.end_s ?? 0) - Number(x.start_s ?? 0))
      .filter((n) => n > 0);
    const avgClip = clipDurations.length
      ? Math.round(clipDurations.reduce((a, b) => a + b, 0) / clipDurations.length)
      : 0;
    const scores = c.map((x) => Number(x.score ?? 0)).filter((n) => n > 0);

    const since = Date.now() - 30 * 24 * 3600 * 1000;

    return {
      totals: {
        projects: p.length,
        createProjects: p.filter((x) => x.kind === "create").length,
        clipProjects: p.filter((x) => x.kind === "clip").length,
        clips: c.length,
        scenes: s.length,
        sceneVisuals: s.filter((x) => x.image_path).length,
        sceneVideos: s.filter((x) => x.video_path).length,
        assets: (assets ?? []).length,
        last30: p.filter((x) => new Date(x.created_at as string).getTime() > since).length,
        avgClipSeconds: avgClip,
        avgClipScore: scores.length
          ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
          : 0,
      },
      byPlatform: tally(p.map((x) => ({ k: x.platform }))),
      byStyle: tally(p.map((x) => ({ k: x.style }))),
      byLength: tally(p.map((x) => ({ k: x.length }))),
      byFormat: tally(p.map((x) => ({ k: x.format }))),
      byStatus: tally(p.map((x) => ({ k: x.status }))),
      byTransition: tally(s.map((x) => ({ k: x.transition }))),
      assetsByKind: tally((assets ?? []).map((x) => ({ k: x.kind }))),
      jobsByType: tally((jobs ?? []).map((x) => ({ k: x.type }))),
      jobsByStatus: tally((jobs ?? []).map((x) => ({ k: x.status }))),
      jobsByProvider: tally((jobs ?? []).map((x) => ({ k: x.provider }))),
      recentJobs: (jobs ?? [])
        .slice()
        .sort(
          (a, b) =>
            new Date(b.created_at as string).getTime() - new Date(a.created_at as string).getTime(),
        )
        .slice(0, 12),
      topClips: c
        .slice()
        .sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0))
        .slice(0, 5),
    };
  });

export const listProviderSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { providerSummary } = await import("./ai-providers.server");
    return { providers: providerSummary() };
  });
