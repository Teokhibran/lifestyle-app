// Short-lived links to private photos (receipts bucket). Signed URLs last 1 hour (docs/02).
import type { Session } from "./session";

export async function signedUrl(db: Session["supabase"], path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await db.storage.from("receipts").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** Signed links for many paths in one call; missing ones map to null. */
export async function signedUrls(db: Session["supabase"], paths: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  if (!paths.length) return out;
  const { data } = await db.storage.from("receipts").createSignedUrls(paths, 3600);
  for (const p of paths) out[p] = null;
  for (const d of data ?? []) if (d.path) out[d.path] = d.signedUrl ?? null;
  return out;
}
