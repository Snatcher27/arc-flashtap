// Circle + check that draw themselves (CSS stroke-dashoffset). Fully drawn under reduced motion.
export default function DrawCheck({ size = 56, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" fill="none" stroke="currentColor" strokeWidth="3.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle className="ft-draw" cx="26" cy="26" r="23" pathLength="1" />
      <path className="ft-draw ft-draw-late" d="M15 27 l7 7 l15 -16" pathLength="1" />
    </svg>
  );
}
