import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "create_project",
  title: "Create a video project",
  description:
    "Create a new AI Video Maker project from an idea or prompt. It appears as a draft in Mr Clipper, ready for script and video generation there.",
  inputSchema: {
    title: z.string().trim().describe("Short project name."),
    prompt: z.string().trim().describe("The idea, topic or brief for the video."),
    platform: z.string().optional().describe("TikTok, YouTube Shorts, Instagram Reels, etc."),
    format: z.string().optional().describe("e.g. '9:16 Vertical'."),
    length: z.string().optional().describe("e.g. '45s'."),
    style: z.string().optional().describe("e.g. 'Motivational', 'Educational'."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ title, prompt, platform, format, length, style }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("projects")
      .insert({
        user_id: ctx.getUserId(),
        kind: "create",
        title: title.slice(0, 120) || "Untitled project",
        prompt,
        mode: "Idea to Video",
        platform: platform ?? "TikTok",
        format: format ?? "9:16 Vertical",
        length: length ?? "45s",
        style: style ?? "Motivational",
        status: "Draft",
        meta: { source: "mcp" },
      })
      .select("id, title, status")
      .single();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Created draft project ${data.id} — "${data.title}"` }],
      structuredContent: { project: data },
    };
  },
});
