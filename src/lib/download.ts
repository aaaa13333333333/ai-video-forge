/**
 * Turns a stored-file link into one that always saves to disk with a real name.
 * Cross-origin links ignore the HTML download attribute, so the filename is
 * asked for in the URL itself.
 */
export function downloadUrl(url: string, name: string) {
  const safe =
    name
      .trim()
      .replace(/[^\w\s.-]/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 60) || "mr-clipper-video";
  const file = /\.\w{2,4}$/.test(safe) ? safe : `${safe}.mp4`;
  try {
    const u = new URL(url);
    u.searchParams.set("download", file);
    return u.toString();
  } catch {
    return url;
  }
}
