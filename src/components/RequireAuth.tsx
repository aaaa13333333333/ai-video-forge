import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { AppShell, PageHead } from "@/components/AppShell";
import { Card } from "@/components/ui-kit";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const path = useRouterState({ select: (s) => s.location.href });

  if (loading) {
    return (
      <AppShell>
        <p className="text-muted-foreground">Loading…</p>
      </AppShell>
    );
  }

  if (!session) {
    return (
      <AppShell>
        <PageHead
          eyebrow="Sign in required"
          title="Sign in to continue"
          subtitle="Your projects, generated videos and library are private to your account."
        />
        <Card className="max-w-md">
          <Link
            to="/auth"
            search={{ next: path }}
            className="inline-flex rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground"
          >
            Sign in or create an account
          </Link>
        </Card>
      </AppShell>
    );
  }

  return <>{children}</>;
}
