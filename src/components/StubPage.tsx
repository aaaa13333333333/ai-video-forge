import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";

export function StubPage({
  eyebrow,
  title,
  subtitle,
  items,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  items: { t: string; d: string }[];
}) {
  return (
    <AppShell>
      <PageHead eyebrow={eyebrow} title={title} subtitle={subtitle} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => (
          <Card key={i.t} className="transition-colors hover:border-primary">
            <div className="font-semibold">{i.t}</div>
            <div className="mt-2 text-sm text-muted-foreground">{i.d}</div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
