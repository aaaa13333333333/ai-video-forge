import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { listProjects } from "@/lib/library.functions";

export const Route = createFileRoute("/projects")({
  head: () => ({
    meta: [
      { title: "Projects — All Your Videos & Clips | Mr Clipper" },
      {
        name: "description",
        content: "Every generated video, clip set and repurposed version in one place, by status.",
      },
      { property: "og:title", content: "Projects — All Your Videos & Clips" },
      { property: "og:description", content: "Track drafts, renders and published videos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Projects />
    </RequireAuth>
  ),
});

function Projects() {
  const fetchProjects = useServerFn(listProjects);
  const { data, isLoading } = useQuery({ queryKey: ["projects"], queryFn: () => fetchProjects() });

  return (
    <AppShell>
      <PageHead
        eyebrow="Projects"
        title="Everything you've made"
        subtitle="Generated videos and clip sets, newest first."
      />
      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : !data?.length ? (
        <Card>
          <p className="text-muted-foreground">
            No projects yet — start with the AI Video Maker or the AI Clipper.
          </p>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.map((p) => (
            <li key={p.id}>
              <Link
                to="/project/$id"
                params={{ id: p.id }}
                className="block rounded-xl border border-border p-4 transition-colors hover:bg-secondary"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="font-semibold">{p.title}</span>
                  <StatusPill status={p.status ?? "Draft"} />
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {[
                    p.kind === "clip" ? "AI Clipper" : "AI Video Maker",
                    p.format,
                    p.length,
                    p.style,
                    p.platform,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
