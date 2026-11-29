import { redirect } from "next/navigation";

// GET /api/import-share?url=… → the import screen with the link (iOS Shortcut "Save to Lifestyle").
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("url") ?? "";
  const url = raw.match(/https?:\/\/\S+/)?.[0] ?? "";
  redirect(url ? `/cookbook/import?url=${encodeURIComponent(url)}` : "/cookbook/import");
}
