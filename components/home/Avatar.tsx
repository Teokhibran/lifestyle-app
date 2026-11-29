// Simple flat avatar (docs/10: presets and gear come with the game). Decorative inside a labelled link.
export function Avatar({ size = 72 }: { size?: number }) {
  return (
    <div className="flex items-center justify-center rounded-[20px] bg-line" style={{ width: size, height: size }}>
      <svg width={size * 0.78} height={size * 0.78} viewBox="0 0 56 56" aria-hidden>
        <circle cx="28" cy="22" r="11" fill="#F2C9A0" />
        <rect x="16" y="14" width="24" height="5" rx="2" fill="#F43F5E" />
        <path d="M10 54c2-12 9-18 18-18s16 6 18 18z" fill="#8B5CF6" />
      </svg>
    </div>
  );
}
