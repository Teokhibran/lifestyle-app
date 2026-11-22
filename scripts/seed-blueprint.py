#!/usr/bin/env python3
"""Load docs/seed/blueprint-*.md into blueprint_sections for one user (default: first ALLOWED_EMAILS entry).

Usage: python3 scripts/seed-blueprint.py [email] | psql "$SUPABASE_DB_URL"
Upserts by (user_id, key); safe to re-run. Program and Current numbers go to exercises later, not here.
"""
import glob, re, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
env = dict(l.split("=", 1) for l in (root / ".env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
email = (sys.argv[1] if len(sys.argv) > 1 else env["ALLOWED_EMAILS"].split(",")[0]).strip().lower()
src = sorted(glob.glob(str(root / "docs/seed/blueprint-*.md*")))[-1]
text = pathlib.Path(src).read_text()

KEYS = {  # heading -> (key, title, position)
    "Goal and targets": ("goal_notes", "Goal and targets", 1),
    "Schedule and gyms": ("schedule_notes", "Schedule and gyms", 2),
    "Cooking": ("cooking", "Cooking", 3),
    "Stores and budget": ("stores_prices", "Stores and prices", 4),
    "His rules": ("rules", "Rules", 5),
    "Last week": ("last_week", "Last week", 6),
}
# The budget is now shared with his wife (Nov 22): say so instead of the old $60.
FIXES = [("- Weekly food budget: $60 (groceries + eating out, Sun to Sat). He said $30-60; $30 can't cover the protein target.",
          "- Weekly food budget: shared with his wife since Nov 22, 2026 (see the app's budget; $100 a week for both). Before that $60 for him alone.")]
for a, b in FIXES:
    text = text.replace(a, b)

parts = re.split(r"^## (.+)$", text, flags=re.M)
print("begin;")
for i in range(1, len(parts), 2):
    head, body = parts[i].strip(), parts[i + 1].strip()
    if head not in KEYS:
        continue
    key, title, pos = KEYS[head]
    assert "$bp$" not in body
    print(f"""insert into public.blueprint_sections (user_id, key, title, body_md, position)
select id, '{key}', '{title}', $bp${body}$bp$, {pos} from auth.users where lower(email) = '{email}'
on conflict (user_id, key) do update set title = excluded.title, body_md = excluded.body_md, position = excluded.position;""")
print("select key, length(body_md) from public.blueprint_sections order by position;")
print("commit;")
