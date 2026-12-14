import { Check, Volume2 } from "lucide-react";

// Two phones with a chirp travelling between them. CSS only; static under prefers-reduced-motion.
function Phone({ children, className = "" }) {
  return (
    <div className={`relative z-10 flex h-56 w-28 flex-col items-center justify-center rounded-[1.75rem] border-2 border-zinc-700 bg-panel p-3 text-center shadow-2xl sm:h-64 sm:w-32 ${className}`}>
      <span className="absolute top-2 h-1.5 w-10 rounded-full bg-zinc-700" />
      {children}
    </div>
  );
}

export default function SoundWaves() {
  return (
    <div className="relative mx-auto flex w-full max-w-md items-center justify-between px-2" aria-hidden>
      <Phone className="ft-float">
        <Volume2 className="text-accent" size={26} />
        <p className="mt-2 text-xs text-zinc-400">Requesting</p>
        <p className="text-2xl font-bold">$5.00</p>
        <p className="text-xs text-zinc-400">Chai</p>
      </Phone>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {[0, 0.8, 1.6].map((delay) => (
          <span key={delay} className="ft-wave absolute h-32 w-32 rounded-full sm:h-40 sm:w-40 border-2 border-accent/70" style={{ animationDelay: `${delay}s` }} />
        ))}
        <span className="h-3 w-3 rounded-full bg-accent shadow-[0_0_24px_6px_rgba(250,204,21,0.5)]" />
      </div>

      <Phone className="ft-float [animation-delay:2s]">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-black">
          <Check size={22} strokeWidth={3} />
        </span>
        <p className="mt-2 text-xs text-zinc-400">Paid</p>
        <p className="text-2xl font-bold">$5.00</p>
        <p className="text-xs text-emerald-400">on Arc</p>
      </Phone>
    </div>
  );
}
