import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card, StatusPill } from "@/components/ui-kit";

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
  component: Calendar,
});

const DAYS = [
  { d: "Mon 8", items: [{ t: "Discipline short", p: "TikTok", s: "Ready" }] },
  { d: "Tue 9", items: [{ t: "Budget rule", p: "Reels", s: "Generated" }] },
  { d: "Wed 10", items: [{ t: "Podcast clip 3", p: "Shorts", s: "Edited" }] },
  {
    d: "Thu 11",
    items: [
      { t: "Roman Empire", p: "YouTube", s: "Draft" },
      { t: "Series ep. 5", p: "LinkedIn", s: "Draft" },
    ],
  },
  { d: "Fri 12", items: [{ t: "Product promo", p: "X", s: "Published" }] },
  { d: "Sat 13", items: [] },
  { d: "Sun 14", items: [] },
];

function Calendar() {
  return (
    <AppShell>
      <PageHead
        eyebrow="Content Calendar"
        title="Plan the week"
        subtitle="Organise by date, platform, status, campaign or series."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
        {DAYS.map((day) => (
          <Card key={day.d} className="min-h-36">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {day.d}
            </div>
            <div className="space-y-2">
              {day.items.map((i) => (
                <div key={i.t} className="rounded-lg border border-border p-2 text-xs">
                  <div className="font-medium">{i.t}</div>
                  <div className="mt-1 text-muted-foreground">{i.p}</div>
                  <div className="mt-2">
                    <StatusPill status={i.s} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
