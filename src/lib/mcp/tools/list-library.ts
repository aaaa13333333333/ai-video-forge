import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_library",
  title: "List library items",
  description:
    "List the signed-in user's saved library items: rendered videos, Shorts, images, thumbnails, voiceovers, scripts and brand assets.",
  inputSchema: {
    kind: z
      .string()
      .optional()
      .describe("Filter by kind: video, image, audio, thumbnail, brand or script."),
    limit: z.number().int().optional().describe("How many items to return, up to 50."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ kind, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const take = Math.min(Math.max(limit ?? 20, 1), 50);
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("assets")
      .select("id, kind, name, tags, project_id, created_at")
      .order("created_at", { ascending: false })
      .limit(take);
    if (kind) query = query.eq("kind", kind);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const items = data ?? [];
    return {
      content: [{ type: "text", text: JSON.stringify(items, null, 2) }],
      structuredContent: { items },
    };
  },
});
