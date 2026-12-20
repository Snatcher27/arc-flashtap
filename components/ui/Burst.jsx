// Six dots radiating once from the centre of the parent (which must be relative).
const DIRS = [0, 60, 120, 180, 240, 300].map((deg) => {
  const r = (deg * Math.PI) / 180;
  return { "--dx": `${Math.round(Math.cos(r) * 70)}px`, "--dy": `${Math.round(Math.sin(r) * 70)}px` };
});

export default function Burst({ className = "bg-current" }) {
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      {DIRS.map((style, i) => <span key={i} style={style} className={`ft-burst absolute h-2 w-2 rounded-full ${className}`} />)}
    </span>
  );
}
