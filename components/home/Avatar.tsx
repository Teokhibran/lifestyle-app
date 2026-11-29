// Friendly flat cartoon avatar (docs/06, look B). Presets change skin and hair; colour is the shirt.
// Gear (headband, belt, gloves, cape) unlocks with levels (docs/10).
export type AvatarLook = { preset?: number; color?: string; gear?: string[]; loot?: string[] };

const SKIN = ["#F2C9A0", "#E0AC7E", "#C68642", "#8D5524", "#FFDBAC", "#D9A066"];
const HAIR = ["#3B2A20", "#1E2033", "#6B4226", "#2B1B10", "#B5651D", "#4A3020"];
export const AVATAR_COLORS = ["#22C55E", "#6D28D9", "#0EA5E9", "#E11D48", "#F97316", "#FACC15"];

export function Avatar({ size = 76, look = {}, tile = "var(--accent-tint)" }: { size?: number; look?: AvatarLook; tile?: string }) {
  const p = Math.abs(look.preset ?? 0) % SKIN.length;
  const shirt = look.color ?? AVATAR_COLORS[0];
  const gear = new Set(look.gear ?? ["headband"]);
  return (
    <div className="flex shrink-0 items-center justify-center rounded-[24px]" style={{ width: size, height: size, background: tile }}>
      <svg width={size * 0.8} height={size * 0.8} viewBox="0 0 56 56" aria-hidden>
        {gear.has("cape") && <path d="M12 56c0-14 6-20 16-20s16 6 16 20z" fill="#E11D48" opacity="0.85" />}
        <path d="M9 56c2-12 9-17 19-17s17 5 19 17z" fill={shirt} />
        {gear.has("belt") && <rect x="14" y="50" width="28" height="4" rx="2" fill="#1E2033" />}
        <circle cx="28" cy="22" r="12" fill={SKIN[p]} />
        <path d="M16 20c0-8 5-12 12-12s12 4 12 12c-3-4-7-5-12-5s-9 1-12 5z" fill={HAIR[p]} />
        <circle cx="23.5" cy="22" r="1.8" fill="#1E2033" />
        <circle cx="32.5" cy="22" r="1.8" fill="#1E2033" />
        <path d="M23 28q5 4 10 0" stroke="#1E2033" strokeWidth="2" fill="none" strokeLinecap="round" />
        {gear.has("headband") && <rect x="15" y="13" width="26" height="6" rx="3" fill="#F43F5E" />}
        {gear.has("crown") && <path d="M18 9l3 4 4-6 3 6 4-6 3 6 3-4v5H18z" fill="#FACC15" />}
        {gear.has("sunglasses") && <rect x="20" y="19" width="16" height="5" rx="2.5" fill="#1E2033" />}
        {gear.has("medal") && <circle cx="28" cy="46" r="4" fill="#FACC15" stroke="#A16207" strokeWidth="1.5" />}
        {gear.has("star badge") && <path d="M40 42l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#FACC15" />}
        {gear.has("gloves") && (
          <>
            <circle cx="11" cy="52" r="4" fill="#FACC15" />
            <circle cx="45" cy="52" r="4" fill="#FACC15" />
          </>
        )}
      </svg>
    </div>
  );
}
