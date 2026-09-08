import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listProjectsTool from "./tools/list-projects";
import getProjectTool from "./tools/get-project";
import createProjectTool from "./tools/create-project";
import listLibraryTool from "./tools/list-library";
import schedulePostTool from "./tools/schedule-post";

const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "mr-clipper",
  title: "Mr Clipper",
  version: "0.1.0",
  instructions:
    "Tools for Mr Clipper, an AI video creation and clipping studio. Use list_projects and get_project to read a creator's videos, scripts, scenes and Shorts; create_project to start a new video from an idea; list_library to see saved videos and assets; schedule_post to plan a post on the content calendar. Everything is scoped to the signed-in creator's own account.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listProjectsTool,
    getProjectTool,
    createProjectTool,
    listLibraryTool,
    schedulePostTool,
  ],
});
