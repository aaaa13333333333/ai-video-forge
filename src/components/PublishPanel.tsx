import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button, Card, StatusPill } from "@/components/ui-kit";
import {
  checkTikTokStatus,
  disconnectTikTok,
  getPublishPack,
  publishTikTok,
  startTikTokConnect,
} from "@/lib/publish.functions";

/**
 * Publish panel: sends the finished video straight to the person's own TikTok
 * account with caption + hashtags, and hands them a ready-to-upload pack for
 * YouTube (file, title, description, hashtags, thumbnail).
 */
export function PublishPanel({ projectId }: { projectId: string }) {
  const pack = useServerFn(getPublishPack);
  const connect = useServerFn(startTikTokConnect);
  const disconnect = useServerFn(disconnectTikTok);
  const publish = useServerFn(publishTikTok);
  const status = useServerFn(checkTikTokStatus);

  const [clipId, setClipId] = useState<string>("");
  const [caption, setCaption] = useState<string>("");
  const [postId, setPostId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["publish-pack", projectId, clipId],
    queryFn: () =>
      pack({ data: { projectId, ...(clipId ? { clipId } : {}) } }),
  });
  const data = query.data;

  useEffect(() => {
    if (data?.caption) setCaption(data.caption);
  }, [data?.caption]);

  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get("tiktok");
    if (!flag) return;
    if (flag === "connected") toast.success("Your TikTok account is connected.");
    else if (flag === "cancelled") toast.info("TikTok connection cancelled.");
    else toast.error("TikTok could not be connected. Please try again.");
    const url = new URL(window.location.href);
    url.searchParams.delete("tiktok");
    window.history.replaceState({}, "", url.toString());
  }, []);

  const connecting = useMutation({
    mutationFn: () => connect({ data: { origin: window.location.origin, projectId } }),
    onSuccess: (r) => {
      window.location.href = r.url;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const unlinking = useMutation({
    mutationFn: () => disconnect({}),
    onSuccess: () => {
      toast.success("TikTok disconnected.");
      void query.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const posting = useMutation({
    mutationFn: () =>
      publish({ data: { projectId, ...(clipId ? { clipId } : {}), caption } }),
    onSuccess: (r) => {
      setPostId(r.postId);
      setLiveStatus(r.mode === "direct" ? "Posting on TikTok…" : "Sent to your TikTok drafts");
      toast.success(
        r.mode === "direct"
          ? "Uploaded — TikTok is processing your video."
          : "Sent to your TikTok inbox. Open TikTok to finish posting.",
      );
      void query.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (!postId) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await status({ data: { postId } });
        if (!alive) return;
        setLiveStatus(
          r.status === "published"
            ? "Live on TikTok"
            : r.status === "failed"
              ? "TikTok rejected this video"
              : "TikTok is processing your video…",
        );
        if (r.status === "published" || r.status === "failed") return;
      } catch {
        return;
      }
      if (alive) setTimeout(() => void tick(), 6000);
    };
    void tick();
    return () => {
      alive = false;
    };
  }, [postId, status]);

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  const hashtags = (data?.hashtags ?? []).join(" ");

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg">Publish</h2>
        <span className="text-xs text-muted-foreground">TikTok + YouTube</span>
      </div>

      {query.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your video details…</p>
      ) : !data ? (
        <p className="text-sm text-muted-foreground">Nothing to publish yet.</p>
      ) : (
        <>
          {data.clips.length ? (
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wide text-muted-foreground">
                What to publish
              </label>
              <select
                className="w-full rounded-md border border-border bg-background p-2 text-sm"
                value={clipId}
                onChange={(e) => setClipId(e.target.value)}
              >
                <option value="">Full video</option>
                {data.clips.map((c) => (
                  <option key={c.id} value={c.id} disabled={!c.hasVideo}>
                    {c.label}
                    {c.hasVideo ? "" : " — export first"}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-xs uppercase tracking-wide text-muted-foreground">
              Caption + hashtags
            </label>
            <textarea
              className="min-h-28 w-full rounded-md border border-border bg-background p-3 text-sm"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={2200}
            />
            <p className="text-[11px] text-muted-foreground">{caption.length}/2200</p>
          </div>

          {!data.hasVideo ? (
            <p className="text-sm text-muted-foreground">
              Export the finished video above, then publish it here.
            </p>
          ) : null}

          <div className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">TikTok</p>
                <p className="text-xs text-muted-foreground">
                  {data.tiktok.connected
                    ? `Connected${data.tiktok.username ? ` as ${data.tiktok.username}` : ""}`
                    : "Publishes to your own account"}
                </p>
              </div>
              {data.tiktok.connected ? (
                <Button
                  variant="ghost"
                  onClick={() => unlinking.mutate()}
                  disabled={unlinking.isPending}
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => connecting.mutate()}
                  disabled={connecting.isPending || !data.tiktok.available}
                >
                  {connecting.isPending ? "Opening TikTok…" : "Connect TikTok"}
                </Button>
              )}
            </div>
            {!data.tiktok.available ? (
              <p className="text-xs text-muted-foreground">
                TikTok publishing needs your TikTok app details before it can be switched on.
              </p>
            ) : null}
            <Button
              onClick={() => posting.mutate()}
              disabled={
                posting.isPending || !data.tiktok.connected || !data.hasVideo || !caption.trim()
              }
            >
              {posting.isPending ? "Uploading to TikTok…" : "Publish to TikTok"}
            </Button>
            {liveStatus ? <StatusPill>{liveStatus}</StatusPill> : null}
          </div>

          <div className="rounded-lg border border-border p-3 space-y-3">
            <div>
              <p className="text-sm font-semibold">YouTube</p>
              <p className="text-xs text-muted-foreground">
                Download the video and paste the details below into YouTube — it takes about a
                minute.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => data.videoUrl && window.open(data.videoUrl, "_blank")}
                disabled={!data.videoUrl}
              >
                ⬇ Download video
              </Button>
              {data.thumbnailUrl ? (
                <Button
                  variant="ghost"
                  onClick={() => window.open(data.thumbnailUrl as string, "_blank")}
                >
                  ⬇ Thumbnail
                </Button>
              ) : null}
            </div>
            <div className="space-y-2 text-sm">
              <Row label="Title" value={data.title} onCopy={copy} />
              <Row label="Description" value={data.description} onCopy={copy} multiline />
              <Row label="Hashtags" value={hashtags} onCopy={copy} />
            </div>
            <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
              <li>Open YouTube and choose Create → Upload video.</li>
              <li>Pick the file you just downloaded.</li>
              <li>Paste the title, description and hashtags.</li>
              <li>Add the thumbnail, then publish as a Short or a normal video.</li>
            </ol>
          </div>

          {data.history.length ? (
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Publish history
              </p>
              {data.history.map((h) => (
                <div key={h.id} className="flex items-center justify-between text-xs">
                  <span className="capitalize">{h.platform}</span>
                  <span className="text-muted-foreground">{h.status.replace(/_/g, " ")}</span>
                  {h.url ? (
                    <a className="underline" href={h.url} target="_blank" rel="noreferrer">
                      View
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

function Row({
  label,
  value,
  onCopy,
  multiline,
}: {
  label: string;
  value: string;
  onCopy: (text: string, label: string) => Promise<void>;
  multiline?: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        <button
          type="button"
          className="text-xs underline"
          onClick={() => void onCopy(value ?? "", label)}
        >
          Copy
        </button>
      </div>
      <p
        className={`rounded-md border border-border bg-background p-2 text-xs ${
          multiline ? "max-h-24 overflow-auto whitespace-pre-wrap" : "truncate"
        }`}
      >
        {value || "—"}
      </p>
    </div>
  );
}
