import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`panel p-5 ${className}`}>{children}</div>;
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  onClick,
  type = "button",
  className = "",
  disabled,
}: {
  children: ReactNode;
  variant?: "primary" | "ghost" | "outline";
  size?: "md" | "lg";
  onClick?: () => void;
  type?: "button" | "submit";
  className?: string;
  disabled?: boolean;
}) {
  const variants = {
    primary:
      "bg-primary text-primary-foreground font-semibold hover:brightness-110 disabled:opacity-50",
    outline: "border border-border text-foreground hover:bg-secondary",
    ghost: "text-muted-foreground hover:text-foreground hover:bg-secondary",
  } as const;
  const sizes = { md: "px-4 py-2 text-sm", lg: "px-6 py-3.5 text-base" } as const;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl transition-all ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function ChipGroup({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string | string[];
  onChange: (v: string) => void;
}) {
  const isActive = (o: string) => (Array.isArray(value) ? value.includes(o) : value === o);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={`chip-base ${
            isActive(o)
              ? "bg-primary text-primary-foreground border-primary font-semibold"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </h3>
      {children}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone: Record<string, string> = {
    Draft: "bg-secondary text-muted-foreground",
    Generated: "bg-primary/15 text-primary",
    Edited: "bg-primary/15 text-primary",
    Ready: "bg-primary text-primary-foreground",
    Published: "bg-secondary text-foreground",
    Queued: "bg-secondary text-muted-foreground",
    Rendering: "bg-primary/15 text-primary",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone[status] ?? "bg-secondary"}`}>
      {status}
    </span>
  );
}
