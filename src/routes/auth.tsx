import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { Button, Card } from "@/components/ui-kit";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ next: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Sign in — Mr Clipper" },
      {
        name: "description",
        content: "Sign in to your Mr Clipper workspace to create, clip and store videos.",
      },
      { property: "og:title", content: "Sign in — Mr Clipper" },
      { property: "og:description", content: "Access your video library and AI workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Auth,
});

function Auth() {
  const navigate = useNavigate();
  const { next } = useSearch({ from: "/auth" });
  const { session } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const target = next && next.startsWith("/") ? next : "/";

  useEffect(() => {
    if (session) navigate({ to: target });
  }, [session, navigate, target]);

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}${target}` },
        });
        if (error) throw error;
        toast.success("Account created — you're in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      // Keep the page the visitor was heading for (e.g. an app-connection request).
      redirect_uri: `${window.location.origin}${target}`,
    });
    if (result.error) {
      toast.error("Google sign-in failed");
      return;
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-12">
      <Card className="w-full max-w-sm space-y-5 p-7">
        <div>
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary font-display text-lg text-primary-foreground">
            M
          </span>
          <h1 className="mt-4 text-2xl">
            {mode === "signin" ? "Welcome back" : "Create your workspace"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your videos, scripts and brand assets stay in your own library.
          </p>
        </div>
        <div className="space-y-3">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-input bg-background px-4 py-3 outline-none focus:border-primary"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-xl border border-input bg-background px-4 py-3 outline-none focus:border-primary"
          />
        </div>
        <Button className="w-full" size="lg" onClick={submit} disabled={busy}>
          {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
        </Button>
        <Button variant="outline" className="w-full" onClick={google}>
          Continue with Google
        </Button>
        <button
          className="w-full text-sm text-muted-foreground hover:text-foreground"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "No account yet? Sign up" : "Already have an account? Sign in"}
        </button>
      </Card>
    </div>
  );
}
