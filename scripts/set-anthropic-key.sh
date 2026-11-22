#!/usr/bin/env bash
# Saves the Anthropic API key without showing it: into .env.local (local dev) and Vercel (production + preview).
# Get a key at https://console.anthropic.com/settings/keys, then run: ./scripts/set-anthropic-key.sh
set -euo pipefail
cd "$(dirname "$0")/.."

read -rsp "Paste your Anthropic API key (it won't show), then press Enter: " KEY
echo
case "$KEY" in
  sk-ant-*) ;;
  *) echo "That doesn't look like an Anthropic key (it should start with sk-ant-). Nothing saved." >&2; exit 1 ;;
esac

# .env.local: replace the line, or add it.
if grep -q '^ANTHROPIC_API_KEY=' .env.local 2>/dev/null; then
  tmp="$(mktemp)"
  awk -v k="$KEY" 'BEGIN{FS=OFS="="} /^ANTHROPIC_API_KEY=/{print "ANTHROPIC_API_KEY=" k; next} {print}' .env.local > "$tmp"
  cat "$tmp" > .env.local && rm -f "$tmp"
else
  printf 'ANTHROPIC_API_KEY=%s\n' "$KEY" >> .env.local
fi
echo "Saved in .env.local."

for env in production preview; do
  printf '%s' "$KEY" | npx --no-install vercel env add ANTHROPIC_API_KEY --environment "$env" --sensitive --force >/dev/null 2>&1 \
    && echo "Saved in Vercel ($env)." \
    || echo "Could not save in Vercel ($env). Add ANTHROPIC_API_KEY in the Vercel dashboard instead." >&2
done
echo "Done. Tell Claude Code it's set; the next deploy picks it up."
