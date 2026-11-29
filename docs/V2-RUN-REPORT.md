# v2 run report (Nov 29)

Branch `v2`, pushed after every phase; not merged. Preview (always the newest `v2` commit):
**https://lifestyle-app-git-v2-teo-e58a.vercel.app**. It sits behind Vercel's login, so open it in a browser where you're signed in to Vercel.

## Done
| Phase | Commit | Checks |
|---|---|---|
| 7b Look B (bright and playful) | `Phase 7b done` | build, lint, typecheck, tests pass |
| 8 Game core | `Phase 8 done` | " |
| 9 Training, game-ified | `Phase 9 done` | " |
| 10 Cookbook | `Phase 10 done` | " |
| 11 Plan board | `Phase 11 done` | " |
| 12 Boss, shop, habits, wrap | `Phase 12 done` | " (130 unit tests) |

Every phase's migrations are applied to the database with `npm run db:push`. They only add tables, columns and functions; the live app on `main` still works with them. The one data change: both `settings.theme` rows went from `dark` to `bright`, as Phase 7b says. The live app's code reads that as dark until you merge.

Checks I could run here are ticked in `docs/08-build-plan.md`; the ones that need your iPhone or the second account are marked "(to test)".

## Before you test the preview
1. **Claude on the preview.** `ANTHROPIC_API_KEY` is set for Production only in Vercel, so on the preview the Log, recipe reading and Ideas will say the key isn't working. Everything else works. To test Claude there, add the key to Preview (`npx vercel env add ANTHROPIC_API_KEY preview`) and redeploy the branch. Or test those parts after merging.
2. **Daily game job.** After merging, run `./scripts/setup-reminder-cron.sh` once. It adds a silent once-a-day `/api/cron/game` job (09:05 UTC) that closes yesterday for both of you. Until then, a day is still closed the first time you open Home the next morning.
3. Your game starts at level 1 with 0 XP (no back-dated XP). Streaks start from the last 60 days of logs. Your wife hasn't opened the app since the household was made: she has no game row and no partner chip shows yet. Her first open creates both.

## What to test on the iPhone
**7b look**
- The Home Screen app opens bright; the status bar strip matches and nothing is cut off at the bottom. Re-add the icon to get the new purple one.
- Settings → Look switches between Bright, Dark and Follow iPhone.

**8 game**
- Log a meal (Log, or Today → Quick add): you get +10 XP. The Log shows a "+10 XP · … protein 70%" line under the reply.
- Hitting protein ticks its quest; all three quests open the chest (+50 XP, +10 coins).
- Next morning, Home shows yesterday's Day report (each account sees its own).
- Profile (tap the purple card): avatar editor, stats hex, streaks heatmap, badges. Settings → Game.
- With your wife's account: the partner chip shows name, level and streaks only.

**9 training**
- Train → today's session → Start · set logger: targets are prefilled. Tick a set and the rest timer runs. Finish shows the next targets (bench → 99), PRs in gold and XP.
- Train → Lifts shows "Lv" per lift and PR rows in gold.

**10 cookbook**
- Cookbook shows your 11 rotation recipes (seeded). Open one and try: servings stepper, Cook (cooking mode, timer, portions → leftovers), Log eaten, star rating.
- Import a recipe-site link, a YouTube link, a TikTok with and without an ingredient caption (the second should ask for a video), a video file and photos. Needs the key on the preview (see above).
- A recipe with rice shows your swap, and not your wife's unless her rules mention rice.
- Settings → Shortcut: set up "Save to Lifestyle", then Share a link from Safari.

**11 plan board**
- Plan → Fill my week. Every day should land in range with protein near target. Then Reshuffle; lock a card first and check it stays.
- Tap a card: Ate it logs the row and fills the bars. Ate it, but… opens the Log prefilled.
- Grocery list: both boards feed it (test with your wife's board), ticks stay, Cheaper swaps. Lock week pays +60 XP.
- Home → Next up shows the planned meal with Ate it; the leftovers strip shows after cooking.

**12 boss, shop, habits**
- Home shows the team boss card. Saturday's Wrap shows the boss fight first; the second person to wrap sees the settled result.
- Shop: add a reward; buying uses only the buyer's coins.
- Settings → Habits: add one. It shows as a quest on Home; Done pays its XP once a day.

## Skipped or partial
- **Explorer badge (3 cities):** can't unlock; the app has no location data.
- **Steps:** there's no steps data. The END stat uses cardio sessions instead, and Home's third bar is training.
- **Reduce motion:** follows the iPhone setting; there's no app switch. **Titles** can't be edited, only XP values.
- **Readability:** imports strip the HTML themselves instead of using `@mozilla/readability` + `jsdom` (too heavy for serverless).
- **Instagram:** the caption comes from the page's preview text (there's no open oEmbed).
- **Bot-blocking sites:** some recipe sites block the app's honest fetcher (allrecipes answered 403). Use Photo, Video or Manual for those. Pretending to be a browser was not allowed here.
- **Batches across both boards:** a batch can't be placed on the partner's board for them (each board is private). The partner adds the same recipe or a leftover on their own board; the grocery list buys the batch once.
- **Start week:** after Claude's stock check it now fills the board in code. The prompt itself is unchanged, so Claude still writes the v1 cooking/grocery fields too.
- **Live Claude calls:** 1 in total during this run (one recipe import, about a tenth of a cent). Everything else is covered by unit tests.

## Decisions to check (all in `docs/DECISIONS.md`)
1. **Game writes:** game tables are read-only for the phone; XP is written only by server code with the service-role key.
2. **Weight badges** count from the week the game started, not from your start weight (no back-dated rewards). Otherwise the first meal would have paid the −1 and −3 kg badges.
3. **Boss budget attack:** full while spend is under budget, so every week starts at 20% damage.
4. **Fill my week:** slot shares 27/33/32/8%, servings 0.5–2, batches of 2–4 on cook days. The budget per person is the household budget split evenly between members.
5. **Grocery stores** come from a small keyword map (Aldi, Trader Joe's, Mariano's, Target), not from your blueprint's store notes.
6. **Recipe Claude calls** are logged as messages with mode `recipe`, so Usage and the $3 cap include them.
7. **Level-up** shows at most once a day. Habit quests don't count toward the chest.

## Test data
Test rows I made while checking (a snack entry, board slots, a habit, a shop item, XP events, a reward badge) were removed again. Your game state is back to 0 XP. The 11 seeded recipes and this week's boss row were kept on purpose.
