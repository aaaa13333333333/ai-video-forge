import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, StatusPill } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { listSchedule, schedulePost, updateSchedule, deleteSchedule } from "@/lib/schedule.functions";

export const Route = createFileRoute("/calendar")({
  head: () => ({
    meta: [
      { title: "Content Calendar — Plan & Publish | Mr Clipper" },
      {
        name: "description",
        content:
          "Organise generated videos by date, platform, status, campaign and series, from draft to published.",
      },
      { property: "og:title", content: "Content Calendar — Plan & Publish" },
      { property: "og:description", content: "One schedule for every platform and series." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <CalendarPage />
    </RequireAuth>
  ),
});

const PLATFORMS = ["TikTok", "YouTube Shorts", "Instagram Reels", "YouTube", "LinkedIn", "X"];
const STATUSES = ["Draft", "Generated", "Ready", "Published"];

const iso = (d: Date) => d.toISOString().slice(0, 10);

function startOfWeek(offsetWeeks: number) {
  const d = new Date();
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day + offsetWeeks * 7);
  d.setHours(12, 0, 0, 0);
  return d;
}

function CalendarPage() {
  const load = useServerFn(listSchedule);
  const create = useServerFn(schedulePost);
  const patch = useServerFn(updateSchedule);
  const remove = useServerFn(deleteSchedule);
  const qc = useQueryClient();

  const [week, setWeek] = useState(0);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("TikTok");
  const [projectId, setProjectId] = useState("");

  const from = startOfWeek(week);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(from);
    d.setDate(from.getDate() + i);
    return d;
  });
  const to = days[6] as Date;

  const { data, isLoading } = useQuery({
    queryKey: ["schedule", iso(from), iso(to)],
    queryFn: () => load({ data: { from: iso(from), to: iso(to) } }),
  });

  const add = useMutation({
    mutationFn: (date: string) =>
      create({
        data: {
          title: title.trim(),
          platform,
          scheduled_for: date,
          ...(projectId ? { project_id: projectId } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("Added to your calendar");
      setTitle("");
      setProjectId("");
      setOpenDay(null);
      qc.invalidateQueries({ queryKey: ["schedule"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add it"),
  });

  const advance = useMutation({
    mutationFn: (v: { id: string; status: string }) => patch({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["schedule"] }),
  });

  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["schedule"] });
    },
  });

  const posts = data?.posts ?? [];
  const projects = data?.projects ?? [];

  const label = `${from.toLocaleDateString(undefined, { day: "numeric", month: "short" })} – ${to.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;

  return (
    <AppShell>
      <PageHead
        eyebrow="Content Calendar"
        title="Plan the week"
        subtitle="Pick a day, attach one of your videos and move it from draft to published."
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => setWeek((w) => w - 1)}>
          ← Previous
        </Button>
        <span className="text-sm font-semibold">{label}</span>
        <Button variant="outline" onClick={() => setWeek((w) => w + 1)}>
          Next →
        </Button>
        {week !== 0 && (
          <Button variant="ghost" onClick={() => setWeek(0)}>
            This week
          </Button>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your plan…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {days.map((d) => {
            const key = iso(d);
            const items = posts.filter((p) => p.scheduled_for === key);
            return (
              <Card key={key} className="min-h-36">
                <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}
                </div>
                <div className="space-y-2">
                  {items.map((i) => {
                    const next = STATUSES[Math.min(STATUSES.indexOf(String(i.status)) + 1, STATUSES.length - 1)] as string;
                    return (
                      <div key={i.id as string} className="rounded-lg border border-border p-2 text-xs">
                        <div className="font-medium">{i.title as string}</div>
                        <div className="mt-1 text-muted-foreground">{i.platform as string}</div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <StatusPill status={String(i.status)} />
                          <div className="flex gap-1">
                            {String(i.status) !== "Published" && (
                              <button
                                title={`Mark as ${next}`}
                                className="rounded px-1.5 text-primary hover:bg-secondary"
                                onClick={() => advance.mutate({ id: i.id as string, status: next })}
                              >
                                →
                              </button>
                            )}
                            <button
                              title="Remove"
                              className="rounded px-1.5 text-muted-foreground hover:bg-secondary"
                              onClick={() => del.mutate(i.id as string)}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {openDay === key ? (
                    <div className="space-y-2 rounded-lg border border-primary/40 p-2">
                      <input
                        autoFocus
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="What are you posting?"
                        className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs outline-none focus:border-primary"
                      />
                      <select
                        value={projectId}
                        onChange={(e) => {
                          setProjectId(e.target.value);
                          const p = projects.find((x) => x.id === e.target.value);
                          if (p && !title) setTitle(p.title as string);
                        }}
                        className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs outline-none focus:border-primary"
                      >
                        <option value="">No project attached</option>
                        {projects.map((p) => (
                          <option key={p.id as string} value={p.id as string}>
                            {p.title as string}
                          </option>
                        ))}
                      </select>
                      <select
                        value={platform}
                        onChange={(e) => setPlatform(e.target.value)}
                        className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs outline-none focus:border-primary"
                      >
                        {PLATFORMS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <Button
                          className="flex-1"
                          disabled={add.isPending || title.trim().length < 2}
                          onClick={() => add.mutate(key)}
                        >
                          Add
                        </Button>
                        <Button variant="ghost" onClick={() => setOpenDay(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setOpenDay(key)}
                      className="w-full rounded-lg border border-dashed border-border py-2 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                    >
                      + Plan a post
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
