import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function uploadMedia({
  userId,
  path,
  bytes,
  contentType,
}: {
  userId: string;
  path: string;
  bytes: Uint8Array;
  contentType: string;
}) {
  const fullPath = `${userId}/${path}`;
  const { error } = await supabaseAdmin.storage
    .from("media")
    .upload(fullPath, bytes as unknown as ArrayBufferLike as ArrayBuffer, {
      contentType,
      upsert: true,
    });
  if (error) throw new Error(`Could not save the file: ${error.message}`);
  return fullPath;
}

export async function signedUrl(path: string | null | undefined, seconds = 3600) {
  if (!path) return null;
  const { data } = await supabaseAdmin.storage.from("media").createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

export async function downloadMedia(path: string): Promise<Uint8Array> {
  const { data, error } = await supabaseAdmin.storage.from("media").download(path);
  if (error || !data) throw new Error(`Could not read the stored file: ${error?.message ?? path}`);
  return new Uint8Array(await data.arrayBuffer());
}

export async function signedUrls(paths: (string | null | undefined)[], seconds = 3600) {
  const out: Record<string, string> = {};
  await Promise.all(
    paths
      .filter((p): p is string => !!p)
      .map(async (p) => {
        const url = await signedUrl(p, seconds);
        if (url) out[p] = url;
      }),
  );
  return out;
}
