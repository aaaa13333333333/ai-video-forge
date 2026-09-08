/**
 * Remembers playback links for stored videos in the browser so an already
 * loaded video starts playing again straight away instead of being fetched
 * and re-linked every time a page opens.
 */

import { useCallback, useEffect, useState } from "react";

const KEY = "mrclipper.media.urls.v1";
const SAFETY_MS = 6 * 60 * 60 * 1000; // treat links as stale 6h before they die

type Entry = { url: string; expires: number };
type Store = Record<string, Entry>;

function read(): Store {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Store;
  } catch {
    return {};
  }
}

function write(store: Store) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* storage full or blocked — links are simply re-fetched next time */
  }
}

/** Links already known to be good, read straight from the browser. */
export function cachedMediaUrls(paths: (string | null | undefined)[]) {
  const store = read();
  const now = Date.now();
  const out: Record<string, string> = {};
  for (const p of paths) {
    if (!p) continue;
    const hit = store[p];
    if (hit && hit.expires > now) out[p] = hit.url;
  }
  return out;
}

/** Stores fresh links with their lifetime so they can be reused. */
export function rememberMediaUrls(urls: Record<string, string>, seconds: number) {
  const store = read();
  const expires = Date.now() + seconds * 1000 - SAFETY_MS;
  for (const [path, url] of Object.entries(urls)) store[path] = { url, expires };
  // Drop anything that has already run out so the store stays small.
  const now = Date.now();
  for (const [path, entry] of Object.entries(store)) {
    if (entry.expires <= now) delete store[path];
  }
  write(store);
}

/** Hints the browser to keep the video bytes so scrubbing needs no re-download. */
export function warmVideo(url: string | undefined | null) {
  if (!url || typeof document === "undefined") return;
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.as = "video";
  link.href = url;
  document.head.appendChild(link);
}

/**
 * Gives every requested file a playback link: cached ones are available on the
 * first render, anything missing or stale is refreshed once in the background.
 */
export function useMediaUrls(
  paths: (string | null | undefined)[],
  sign: (input: { data: { paths: string[] } }) => Promise<{
    urls: Record<string, string>;
    expiresIn: number;
  }>,
) {
  const wanted = paths.filter((p): p is string => !!p);
  const key = wanted.join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});

  const refresh = useCallback(
    async (list: string[]) => {
      if (!list.length) return;
      const r = await sign({ data: { paths: list } });
      rememberMediaUrls(r.urls, r.expiresIn);
      setUrls((prev) => ({ ...prev, ...r.urls }));
    },
    [sign],
  );

  useEffect(() => {
    const list = key ? key.split("|") : [];
    const cached = cachedMediaUrls(list);
    setUrls(cached);
    const missing = list.filter((p) => !cached[p]);
    void refresh(missing).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { urls, refresh };
}
