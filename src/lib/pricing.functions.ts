import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FALLBACK_RATES, type Rates } from "./cost";

type ModelEntry = {
  id?: string;
  pricing?: { video_duration?: Record<string, { cost_per_second?: string }> };
};

/**
 * Live per-second video rates from the AI gateway, so the cost shown next to each
 * finished video tracks what the provider actually charges.
 */
export const getVideoRates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) return { rates: FALLBACK_RATES, live: false };
    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/models", {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!res.ok) return { rates: FALLBACK_RATES, live: false };
      const body = (await res.json()) as { data?: ModelEntry[] } | ModelEntry[];
      const list = Array.isArray(body) ? body : (body.data ?? []);
      const rates: Rates = {};
      for (const model of list) {
        const durations = model.pricing?.video_duration;
        if (!model.id || !durations) continue;
        const table: Record<string, number> = {};
        for (const [res_, value] of Object.entries(durations)) {
          const cost = Number(value?.cost_per_second ?? 0);
          if (cost > 0) table[res_] = cost;
        }
        // Some listings report a normalised (token-scaled) rate for the newest
        // video model; keep the known table when the number is clearly off-scale.
        const seven = table["720p"] ?? 0;
        if (seven > 0 && seven < 0.01) continue;
        if (Object.keys(table).length) rates[model.id] = table;
      }
      return { rates: { ...FALLBACK_RATES, ...rates }, live: true };
    } catch {
      return { rates: FALLBACK_RATES, live: false };
    }
  });
