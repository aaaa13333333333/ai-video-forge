import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import logoAsset from "@/assets/mr-clipper-logo.png.asset.json";

const NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/create", label: "AI Video Maker" },
  { to: "/clipper", label: "AI Clipper" },
  { to: "/factory", label: "Content Factory" },
  { to: "/projects", label: "Projects" },
  { to: "/studio", label: "Video Studio" },
  { to: "/library", label: "Library" },
  { to: "/templates", label: "Templates" },
  { to: "/brand-kit", label: "Brand Kit" },
  { to: "/calendar", label: "Content Calendar" },
  { to: "/analytics", label: "Analytics" },
  { to: "/billing", label: "Billing" },
  { to: "/settings", label: "Settings" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="lg:sticky lg:top-0 lg:h-screen lg:w-64 shrink-0 border-b border-border lg:border-b-0 lg:border-r bg-surface/60 backdrop-blur">
        <div className="flex items-center gap-2 px-5 py-5">
          <img
            src={logoAsset.url}
            alt="Mr Clipper logo"
            className="h-10 w-10 rounded-lg object-cover"
          />
          <div className="leading-tight">
            <div className="font-display text-sm tracking-tight">MR CLIPPER</div>
            <div className="text-[11px] text-muted-foreground">Create. Clip. Repurpose.</div>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 lg:flex-col lg:overflow-visible">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground data-[status=active]:font-semibold"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12">{children}</main>
    </div>
  );
}

export function PageHead({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="mb-8">
      {eyebrow ? (
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="text-3xl sm:text-4xl">{title}</h1>
      {subtitle ? <p className="mt-3 max-w-2xl text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}
