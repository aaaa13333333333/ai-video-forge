import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_project",
  title: "Get project details",
  description:
    "Read one of the signed-in user's projects with its script, hook, scenes and clips (moments cut from a source video).",
  inputSchema: { projectId: z.string().describe("The project id returned by list_projects.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    const [project, scenes, clips] = await Promise.all([
      supabase
        .from("projects")
        .select(
          "id, title, kind, status, prompt, hook, script, platform, format, length, style, voice, tone, language, created_at",
        )
        .eq("id", projectId)
        .maybeSingle(),
      supabase
        .from("scenes")
        .select("idx, start_s, end_s, narration, visual, transition, camera, overlay")
        .eq("project_id", projectId)
        .order("idx", { ascending: true }),
      supabase
        .from("clips")
        .select("id, idx, start_s, end_s, hook, title, description, hashtags, score, reason")
        .eq("project_id", projectId)
        .order("idx", { ascending: true }),
    ]);
    if (project.error)
      return { content: [{ type: "text", text: project.error.message }], isError: true };
    if (!project.data)
      return { content: [{ type: "text", text: "No project with that id" }], isError: true };
    const result = {
      project: project.data,
      scenes: scenes.data ?? [],
      clips: clips.data ?? [],
    };
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      structuredContent: result,
    };
  },
});
