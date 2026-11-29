# Mockup (look-and-feel reference)

Live canvas (tap through the screens with Play): https://claude.ai/artifact/VTTx9w5Lb1tp3hQduxS3wJ

The `.dc.html` files here are the source of those five phone screens (390 px wide):
`Main` = Home (HQ), `Plan` = week board + grocery list, `Cookbook`, `Recipe` = import preview, `Train` = set logger.
They use a design-tool runtime, so they won't open on their own in a browser. Read them as markup: colours, spacing, sizes, copy and layout are all inline styles. Build the real screens in Next.js + Tailwind to match; the numbers in them are sample data (Teo's, Nov 30). The game screens apply to both people; the boss and shop are shared.
