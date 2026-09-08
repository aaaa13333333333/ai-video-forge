import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "schedule_post",
  title: "Schedule a post",
  description:
    "Add an entry to the signed-in user's content calendar for a given date, platform and optional project.",
  inputSchema: {
    title: z.string().trim().describe("What is being posted."),
    scheduledFor: z.string().describe("Date in YYYY-MM-DD form."),
    platform: z.string().optional().describe("TikTok, YouTube, Instagram, etc."),
    scheduledTime: z.string().optional().describe("Optional time in HH:MM form."),
    projectId: z.string().optional().describe("Optional project id to link."),
    notes: z.string().optional().describe("Optional note for the entry."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ title, scheduledFor, platform, scheduledTime, projectId, notes }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledFor))
      return {
        content: [{ type: "text", text: "scheduledFor must look like 2026-09-30" }],
        isError: true,
      };
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("scheduled_posts")
      .insert({
        user_id: ctx.getUserId(),
        title: title.slice(0, 160),
        scheduled_for: scheduledFor,
        platform: platform ?? "TikTok",
        scheduled_time: scheduledTime ?? null,
        project_id: projectId ?? null,
        notes: notes ?? null,
        status: "Draft",
      })
      .select("id, title, scheduled_for, platform, status")
      .single();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Scheduled "${data.title}" for ${data.scheduled_for}` }],
      structuredContent: { post: data },
    };
  },
});
