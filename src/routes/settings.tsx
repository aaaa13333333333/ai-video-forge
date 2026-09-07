import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { listProviderSettings } from "@/lib/insights.functions";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui-kit";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings & AI Control Center | Mr Clipper" },
      {
        name: "description",
        content:
          "Configure AI providers, priority and fallbacks, model choices, credit costs, duration and resolution caps and queue limits.",
      },
      { property: "og:title", content: "Settings & AI Control Center" },
      { property: "og:description", content: "Provider priority, fallbacks and generation limits." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Settings />
    </RequireAuth>
  ),
});

const CAP_LABEL: Record<string, string> = {
  text: "Scripts, hooks & titles",
  analysis: "Video analysis & transcription",
  image: "Scene visuals & thumbnails",
  video: "AI video generation",
  voice: "Voiceover",
};

const LIMITS: [string, string][] = [
  ["Scene videos per project", "12 maximum"],
  ["Draft mode", "Low-resolution previews first, final only after you approve"],
  ["Uploaded source size", "Up to 500 MB per file"],
  ["Scenes per video", "Up to 24"],
  ["Clips per analysis", "Up to 8 moments"],
  ["Storage", "Private — only you can open your files"],
];

function Settings() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const load = useServerFn(listProviderSettings);
  const { data, isLoading } = useQuery({ queryKey: ["providers"], queryFn: () => load({}) });

  const signOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/" });
  };

  return (
    <AppShell>
      <PageHead
        eyebrow="Settings"
        title="AI Control Center"
        subtitle="Providers are interchangeable: Mr Clipper tries them in this order and falls through automatically if one is unavailable."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-lg">Account</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Signed in as</dt>
              <dd className="truncate font-medium">{session?.user.email ?? "—"}</dd>
            </div>
          </dl>
          <Button variant="outline" className="mt-4" onClick={() => void signOut()}>
            Sign out
          </Button>
        </Card>

        <Card>
          <h2 className="mb-4 text-lg">Generation limits</h2>
          <dl className="space-y-3 text-sm">
            {LIMITS.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-lg">Provider priority</h2>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading providers…</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {(data?.providers ?? []).map((group) => (
                <div key={group.capability} className="rounded-xl border border-border p-4">
                  <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {CAP_LABEL[group.capability] ?? group.capability}
                  </h3>
                  <ul className="space-y-2">
                    {group.providers.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{p.vendor}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {p.model}
                            {p.draft ? " · draft tier" : ""}
                          </span>
                        </span>
                        <span className="whitespace-nowrap rounded-full bg-primary/15 px-2.5 py-1 text-xs text-primary">
                          {p.role}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
