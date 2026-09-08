import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell, PageHead } from "@/components/AppShell";
import { Button, Card, ChipGroup } from "@/components/ui-kit";
import { RequireAuth } from "@/components/RequireAuth";
import { listAssets, deleteAsset, registerAsset } from "@/lib/library.functions";
import { getVideoRates } from "@/lib/pricing.functions";
import { costFromMeta, estimateCost, formatCredits, FALLBACK_RATES } from "@/lib/cost";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "Library — Videos, Scripts, Voiceovers & Brand Assets | Mr Clipper" },
      {
        name: "description",
        content:
          "Every generated video, scene visual, thumbnail, voiceover, script and brand asset stored in one reusable library.",
      },
      { property: "og:title", content: "Library — Reusable Video Assets" },
      {
        property: "og:description",
        content: "Store and reuse videos, scripts, voiceovers, thumbnails and brand files.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Library />
    </RequireAuth>
  ),
});

const KINDS = ["All", "Video", "Image", "Thumbnail", "Audio", "Script", "Brand"] as const;

function Library() {
  const [kind, setKind] = useState<string>("All");
  const [search, setSearch] = useState("");
  const fetchAssets = useServerFn(listAssets);
  const remove = useServerFn(deleteAsset);
  const register = useServerFn(registerAsset);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["assets", kind, search],
    queryFn: () => fetchAssets({ data: { kind, search } }),
  });

  const fetchRates = useServerFn(getVideoRates);
  const { data: pricing } = useQuery({
    queryKey: ["video-rates"],
    queryFn: () => fetchRates(),
    staleTime: 60 * 60 * 1000,
  });
  const rates = pricing?.rates ?? FALLBACK_RATES;

  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed from your library");
      qc.invalidateQueries({ queryKey: ["assets"] });
    },
  });

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error("Please sign in again");
      const path = `${userId}/uploads/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
      const { error } = await supabase.storage.from("media").upload(path, file);
      if (error) throw error;
      const kindGuess = file.type.startsWith("video")
        ? "video"
        : file.type.startsWith("audio")
          ? "audio"
          : "image";
      await register({
        data: { kind: kindGuess as "video", name: file.name, path, tags: ["upload"] },
      });
      toast.success("Added to your library");
      qc.invalidateQueries({ queryKey: ["assets"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const assets = data?.assets ?? [];

  /** Estimated credits for each rendered video, keyed by asset id. */
  const costs = new Map<string, ReturnType<typeof estimateCost>>();
  for (const a of assets) {
    if (a.kind !== "video") continue;
    const input = costFromMeta(a.meta);
    if (input) costs.set(a.id, estimateCost(input, rates));
  }
  const totalCredits = [...costs.values()].reduce((sum, c) => sum + c.credits, 0);

  return (
    <AppShell>
      <PageHead
        eyebrow="Library"
        title="Your reusable assets"
        subtitle="Generated videos, scene visuals, thumbnails, voiceovers, scripts and brand files — reusable across every project."
      />

      {costs.size > 0 ? (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs uppercase tracking-wider text-primary">Render cost</div>
            <div className="text-lg font-semibold">
              ≈ {formatCredits(totalCredits)} credits across {costs.size} video
              {costs.size === 1 ? "" : "s"}
            </div>
          </div>
          <p className="max-w-sm text-xs text-muted-foreground">
            Estimated from each video&apos;s length and quality at current generation rates. Higher
            quality and longer videos cost more.
          </p>
        </Card>
      ) : null}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <ChipGroup options={KINDS} value={kind} onChange={setKind} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name"
          className="rounded-xl border border-input bg-background px-4 py-2 text-sm outline-none focus:border-primary"
        />
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? "Uploading…" : "Upload asset"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept="video/*,image/*,audio/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">Loading your library…</p>
      ) : assets.length === 0 ? (
        <Card>
          <p className="text-muted-foreground">
            Nothing here yet. Generate a video or upload a file and it lands in your library
            automatically.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((a) => {
            const url = a.path ? data?.urls?.[a.path] : undefined;
            const cost = costs.get(a.id);
            return (
              <Card key={a.id} className="space-y-3">
                {a.kind === "video" && url ? (
                  <video src={url} controls className="w-full rounded-lg bg-surface-2" />
                ) : a.kind === "audio" && url ? (
                  <audio src={url} controls className="w-full" />
                ) : url ? (
                  <img src={url} alt={a.name} className="w-full rounded-lg bg-surface-2" />
                ) : a.content ? (
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-xs text-muted-foreground">
                    {a.content}
                  </pre>
                ) : null}
                <div>
                  <div className="truncate font-semibold">{a.name}</div>
                  <div className="text-xs uppercase tracking-wider text-primary">{a.kind}</div>
                  {cost ? (
                    <div className="mt-2 flex items-baseline justify-between rounded-lg bg-surface-2 px-3 py-2">
                      <span className="text-sm font-semibold">
                        ≈ {formatCredits(cost.credits)} credits
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {cost.exact ? "" : "~"}
                        {Math.round(cost.seconds)}s
                        {(a.meta as { resolution?: string } | null)?.resolution
                          ? ` · ${(a.meta as { resolution?: string }).resolution}`
                          : ""}
                      </span>
                    </div>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  {url ? (
                    <a
                      href={url}
                      download
                      className="rounded-xl border border-border px-3 py-1.5 text-sm hover:bg-secondary"
                    >
                      Download
                    </a>
                  ) : null}
                  <Button variant="ghost" onClick={() => del.mutate(a.id)}>
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
