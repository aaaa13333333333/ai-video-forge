import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { saveTikTokConnection } from "@/lib/publish.server";

/**
 * TikTok sends the person back here after they approve the connection. The
 * one-time state we created is the only thing that ties the visit to a user.
 */
export const Route = createFileRoute("/api/public/tiktok/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const back = (message: string, projectId?: string | null) =>
          new Response(null, {
            status: 302,
            headers: {
              Location: projectId
                ? `/project/${projectId}?tiktok=${message}`
                : `/settings?tiktok=${message}`,
            },
          });

        if (!code || !state) return back("cancelled");

        const { data: row } = await supabaseAdmin
          .from("oauth_states")
          .select("*")
          .eq("state", state)
          .eq("provider", "tiktok")
          .maybeSingle();
        if (!row) return back("expired");
        await supabaseAdmin.from("oauth_states").delete().eq("state", state);
        if (Date.now() - Date.parse(row.created_at) > 15 * 60 * 1000) {
          return back("expired", row.project_id);
        }

        try {
          await saveTikTokConnection({
            userId: row.user_id,
            code,
            redirectUri: `${url.origin}/api/public/tiktok/callback`,
          });
          return back("connected", row.project_id);
        } catch (err) {
          console.error("TikTok connection failed:", err);
          return back("failed", row.project_id);
        }
      },
    },
  },
});
