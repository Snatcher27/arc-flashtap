// FlashTap mark: a slanted F whose middle bar becomes a bolt. Fixed brand colours in both themes.
export default function Logo({ size = 32, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 104 104" className={`shrink-0 ${className}`} aria-hidden>
      <rect width="104" height="104" rx="24" fill="#0A0A0A" />
      <g transform="translate(50 52) scale(1.18) translate(-52 -55)">
        <path d="M41 22H80L76 34H37.6Z" fill="#FAFAFA" />
        <path d="M41 22H53L46 47H34Z" fill="#FAFAFA" />
        <path d="M34 47H68L55 61H64L35 88L44 64H29Z" fill="#C6F432" />
      </g>
    </svg>
  );
}
