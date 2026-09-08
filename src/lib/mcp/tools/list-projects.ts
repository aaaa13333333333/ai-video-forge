import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_projects",
  title: "List projects",
  description:
    "List the signed-in user's Mr Clipper projects (AI Video Maker videos and AI Clipper jobs), newest first.",
  inputSchema: {
    limit: z.number().int().optional().describe("How many projects to return, up to 50."),
    kind: z.string().optional().describe("Filter by project kind: 'create' or 'clip'."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, kind }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const take = Math.min(Math.max(limit ?? 20, 1), 50);
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("projects")
      .select("id, title, kind, status, platform, format, length, style, created_at, video_path")
      .order("created_at", { ascending: false })
      .limit(take);
    if (kind) query = query.eq("kind", kind);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const projects = (data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      kind: p.kind,
      status: p.status,
      platform: p.platform,
      format: p.format,
      length: p.length,
      style: p.style,
      hasFinishedVideo: !!p.video_path,
      createdAt: p.created_at,
    }));
    return {
      content: [{ type: "text", text: JSON.stringify(projects, null, 2) }],
      structuredContent: { projects },
    };
  },
});
