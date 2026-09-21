/**
 * Dreamina Seedance 2.5 (BytePlus ModelArk) video generation.
 *
 * Seedance is not served by Lovable AI, so it runs against ByteDance's own
 * endpoint with the workspace's ARK key. Job ids are prefixed with "seedance:"
 * so polling and downloading route back here instead of to Lovable AI.
 */

const ARK_BASE = "https://ark.ap-southeast.bytepluses.com/api/v3";
export const SEEDANCE_MODEL = "dreamina-seedance-2-5-260628";
export const SEEDANCE_PREFIX = "seedance:";

export function seedanceEnabled() {
  return !!process.env["ARK_API_KEY"];
}

function arkKey() {
  const key = process.env["ARK_API_KEY"];
  if (!key) throw new Error("Seedance is not connected yet (missing ARK_API_KEY).");
  return key;
}

async function ark(path: string, init?: RequestInit) {
  const res = await fetch(`${ARK_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${arkKey()}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const raw = await res.text();
    let message = raw.slice(0, 400);
    try {
      const parsed = JSON.parse(raw);
      message = parsed.error?.message ?? parsed.message ?? message;
    } catch {
      /* keep raw */
    }
    throw new Error(`Seedance: ${message || res.status}`);
  }
  return res.json() as Promise<Record<string, unknown>>;
}

/** Starts a Seedance generation. Returns a prefixed job id. */
export async function startSeedanceJob({
  prompt,
  seconds = 8,
  resolution = "720p",
  aspectRatio = "9:16",
  referenceImageUrl,
}: {
  prompt: string;
  seconds?: number;
  resolution?: "360p" | "720p" | "1080p";
  aspectRatio?: "16:9" | "9:16";
  referenceImageUrl?: string;
}) {
  const content: Record<string, unknown>[] = [{ type: "text", text: prompt }];
  if (referenceImageUrl) {
    content.push({
      type: "image_url",
      image_url: { url: referenceImageUrl },
      role: "reference_image",
    });
  }
  const json = await ark("/contents/generations/tasks", {
    method: "POST",
    body: JSON.stringify({
      model: SEEDANCE_MODEL,
      content,
      // Seedance renders 4–30s clips; 360p is not offered, so drafts use 720p.
      duration: Math.min(30, Math.max(4, Math.round(seconds))),
      resolution: resolution === "360p" ? "720p" : resolution,
      ratio: aspectRatio,
      generate_audio: true,
    }),
  });
  const id = json["id"] as string | undefined;
  if (!id) throw new Error("Seedance returned no task id");
  return `${SEEDANCE_PREFIX}${id}`;
}

function taskId(id: string) {
  return id.startsWith(SEEDANCE_PREFIX) ? id.slice(SEEDANCE_PREFIX.length) : id;
}

export async function getSeedanceJob(id: string) {
  const json = await ark(`/contents/generations/tasks/${taskId(id)}`);
  const raw = String(json["status"] ?? "").toLowerCase();
  const status =
    raw === "succeeded" || raw === "success"
      ? "completed"
      : raw === "failed" || raw === "cancelled"
        ? "failed"
        : raw === "queued"
          ? "queued"
          : "in_progress";
  const content = (json["content"] ?? {}) as { video_url?: string };
  const error = json["error"] as { message?: string } | undefined;
  return {
    status,
    ...(error?.message ? { error: { message: error.message } } : {}),
    ...(content.video_url ? { videoUrl: content.video_url } : {}),
  };
}

export async function downloadSeedanceVideo(id: string) {
  const job = await getSeedanceJob(id);
  if (!job.videoUrl) throw new Error("Seedance has not finished this video yet.");
  const res = await fetch(job.videoUrl);
  if (!res.ok) throw new Error("Could not download the Seedance video.");
  return new Uint8Array(await res.arrayBuffer());
}
