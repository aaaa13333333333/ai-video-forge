/**
 * Publishing to social accounts.
 *
 * Each person connects their OWN TikTok account. The sign-in details are kept
 * server-side only (the browser never sees them) and refreshed automatically
 * when they expire.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const TIKTOK_AUTH = "https://www.tiktok.com/v2/auth/authorize/";
const TIKTOK_API = "https://open.tiktokapis.com/v2";
export const TIKTOK_SCOPES = "user.info.basic,video.publish,video.upload";

function creds() {
  const key = process.env["TIKTOK_CLIENT_KEY"];
  const secret = process.env["TIKTOK_CLIENT_SECRET"];
  if (!key || !secret) {
    throw new Error(
      "TikTok publishing is not set up yet. Add your TikTok app details in the project settings.",
    );
  }
  return { key, secret };
}

export function tiktokConfigured() {
  return !!process.env["TIKTOK_CLIENT_KEY"] && !!process.env["TIKTOK_CLIENT_SECRET"];
}

export function tiktokAuthUrl({
  redirectUri,
  state,
}: {
  redirectUri: string;
  state: string;
}) {
  const { key } = creds();
  const params = new URLSearchParams({
    client_key: key,
    scope: TIKTOK_SCOPES,
    response_type: "code",
    redirect_uri: redirectUri,
    state,
  });
  return `${TIKTOK_AUTH}?${params.toString()}`;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  open_id?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

async function tokenRequest(body: Record<string, string>) {
  const { key, secret } = creds();
  const res = await fetch(`${TIKTOK_API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: key, client_secret: secret, ...body }),
  });
  const json = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!res.ok || !json?.access_token) {
    const detail = json?.error_description ?? json?.error ?? (await res.text().catch(() => ""));
    console.error(`TikTok token request failed [${res.status}]: ${detail}`);
    throw new Error(`TikTok sign-in failed: ${detail || res.status}`);
  }
  return json;
}

/** Exchanges the code TikTok sends back and stores the connection. */
export async function saveTikTokConnection({
  userId,
  code,
  redirectUri,
}: {
  userId: string;
  code: string;
  redirectUri: string;
}) {
  const token = await tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });

  let username: string | null = null;
  try {
    const res = await fetch(`${TIKTOK_API}/user/info/?fields=open_id,display_name`, {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const info = (await res.json()) as { data?: { user?: { display_name?: string } } };
    username = info.data?.user?.display_name ?? null;
  } catch {
    /* the display name is a nicety, not required */
  }

  const { error } = await supabaseAdmin.from("social_accounts").upsert(
    {
      user_id: userId,
      provider: "tiktok",
      open_id: token.open_id ?? null,
      username,
      access_token: token.access_token as string,
      refresh_token: token.refresh_token ?? null,
      expires_at: new Date(Date.now() + (token.expires_in ?? 3600) * 1000).toISOString(),
      scopes: token.scope ?? TIKTOK_SCOPES,
    },
    { onConflict: "user_id,provider" },
  );
  if (error) throw new Error(error.message);
  return { username };
}

/** Returns a valid access token, refreshing it first when it is about to expire. */
async function accessToken(userId: string) {
  const { data: row } = await supabaseAdmin
    .from("social_accounts")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "tiktok")
    .maybeSingle();
  if (!row) throw new Error("Connect your TikTok account first.");

  const expires = row.expires_at ? Date.parse(row.expires_at) : 0;
  if (expires && expires - Date.now() > 120_000) return row.access_token as string;
  if (!row.refresh_token) return row.access_token as string;

  const token = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: row.refresh_token as string,
  });
  await supabaseAdmin
    .from("social_accounts")
    .update({
      access_token: token.access_token as string,
      refresh_token: token.refresh_token ?? row.refresh_token,
      expires_at: new Date(Date.now() + (token.expires_in ?? 3600) * 1000).toISOString(),
    })
    .eq("id", row.id);
  return token.access_token as string;
}

async function api<T>(path: string, token: string, body: unknown) {
  const res = await fetch(`${TIKTOK_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  type Envelope = { data?: T; error?: { code?: string; message?: string } };
  let json: Envelope | null = null;
  try {
    json = JSON.parse(text) as Envelope;
  } catch {
    /* non-JSON body is surfaced verbatim below */
  }
  const code = json?.error?.code;
  if (!res.ok || (code && code !== "ok")) {
    const message = json?.error?.message ?? text;
    console.error(`TikTok ${path} failed [${res.status}] ${code ?? ""}: ${message}`);
    throw new Error(`TikTok refused this request: ${message || res.status}`);
  }
  return (json?.data ?? {}) as T;
}

export type TikTokCreator = {
  creator_username?: string;
  privacy_level_options?: string[];
  max_video_post_duration_sec?: number;
};

export async function tiktokCreatorInfo(userId: string) {
  const token = await accessToken(userId);
  return api<TikTokCreator>("/post/publish/creator_info/query/", token, {});
}

/**
 * Sends the finished video to TikTok with its caption and hashtags.
 *
 * Apps TikTok has not reviewed yet can only deliver to the creator's TikTok
 * inbox (it appears as a draft ready to post). When the account allows direct
 * posting, the video is posted straight away at the chosen privacy level.
 */
export async function publishToTikTok({
  userId,
  bytes,
  caption,
  privacy,
  mode,
}: {
  userId: string;
  bytes: Uint8Array;
  caption: string;
  privacy?: string | undefined;
  mode: "direct" | "draft";
}) {
  const token = await accessToken(userId);
  const size = bytes.byteLength;
  const source_info = {
    source: "FILE_UPLOAD",
    video_size: size,
    chunk_size: size,
    total_chunk_count: 1,
  };

  const init = mode === "direct"
    ? await api<{ publish_id: string; upload_url: string }>(
        "/post/publish/video/init/",
        token,
        {
          post_info: {
            title: caption.slice(0, 2200),
            privacy_level: privacy ?? "SELF_ONLY",
            disable_duet: false,
            disable_comment: false,
            disable_stitch: false,
          },
          source_info,
        },
      )
    : await api<{ publish_id: string; upload_url: string }>(
        "/post/publish/inbox/video/init/",
        token,
        { source_info },
      );

  const upload = await fetch(init.upload_url, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(size),
      "Content-Range": `bytes 0-${size - 1}/${size}`,
    },
    body: bytes as unknown as ArrayBuffer as BodyInit,
  });
  if (!upload.ok) {
    const detail = await upload.text().catch(() => "");
    console.error(`TikTok upload failed [${upload.status}]: ${detail}`);
    throw new Error(`Uploading the video to TikTok failed [${upload.status}]: ${detail}`);
  }

  return { publishId: init.publish_id };
}

export async function tiktokPublishStatus({
  userId,
  publishId,
}: {
  userId: string;
  publishId: string;
}) {
  const token = await accessToken(userId);
  return api<{ status?: string; publicaly_available_post_id?: string[]; fail_reason?: string }>(
    "/post/publish/status/fetch/",
    token,
    { publish_id: publishId },
  );
}
