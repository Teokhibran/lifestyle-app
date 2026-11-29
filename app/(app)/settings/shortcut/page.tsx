import { SubScreen } from "@/components/SubScreen";

export const metadata = { title: "Shortcut" };

// Settings → Shortcut (docs/11): iOS doesn't put Home Screen web apps in the Share sheet, so a Shortcut does it.
export default function ShortcutPage() {
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://lifestyle-app-gules.vercel.app";
  return (
    <SubScreen title="Save to Lifestyle">
      <p className="text-sm text-muted">Share a recipe link from Safari, YouTube, TikTok or Instagram straight into the cookbook import.</p>
      <ol className="card flex list-decimal flex-col gap-2 p-4 pl-9 text-sm">
        <li>Open the <strong>Shortcuts</strong> app → <strong>+</strong> (new shortcut).</li>
        <li>Tap the <strong>ⓘ</strong> button at the bottom and turn on <strong>Show in Share Sheet</strong>. Set it to receive <strong>URLs</strong> and <strong>Text</strong>.</li>
        <li>
          Add the action <strong>URL</strong> with: <code className="break-all">{base}/api/import-share?url=</code> then insert the <strong>Shortcut Input</strong> variable right after <code>url=</code>.
        </li>
        <li>Add the action <strong>Open URLs</strong>.</li>
        <li>Name it <strong>Save to Lifestyle</strong> and tap Done.</li>
      </ol>
      <p className="text-sm text-muted">Then in any app: Share → Save to Lifestyle. It opens the import screen with the link and starts reading it. iOS opens it in Safari (where you&apos;re also signed in), not in the Home Screen app.</p>
      <p className="text-sm text-muted">Videos saved to Photos: Cookbook → Video.</p>
    </SubScreen>
  );
}
