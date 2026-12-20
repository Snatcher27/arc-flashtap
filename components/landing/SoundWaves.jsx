import { Check, Fingerprint, Volume2 } from "lucide-react";

// Merchant phone chirps, a USDC coin travels back from the payer phone, merchant flips to Paid.
// CSS only; under prefers-reduced-motion the merchant phone simply shows Paid.
function Phone({ children, className = "" }) {
  return (
    <div className={`relative z-10 flex h-56 w-28 flex-col items-center justify-center rounded-[1.75rem] border-2 border-line bg-panel p-3 text-center shadow-2xl sm:h-64 sm:w-32 ${className}`}>
      <span className="absolute top-2 h-1.5 w-10 rounded-full bg-line" />
      {children}
    </div>
  );
}

export default function SoundWaves() {
  return (
    <div className="relative mx-auto flex w-full max-w-md items-center justify-between px-2" aria-hidden>
      <Phone className="ft-float">
        <span className="ft-flip-out flex flex-col items-center">
          <Volume2 className="text-accent" size={26} />
          <p className="mt-2 text-xs text-muted">Requesting</p>
          <p className="text-2xl font-bold">$5.00</p>
          <p className="text-xs text-muted">Chai</p>
        </span>
        <span className="ft-flip absolute inset-0 flex flex-col items-center justify-center rounded-[1.6rem] bg-panel opacity-0">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-success text-panel">
            <Check size={22} strokeWidth={3} />
          </span>
          <p className="mt-2 text-xs text-muted">Paid</p>
          <p className="text-2xl font-bold">$5.00</p>
          <p className="text-xs text-success">on Arc</p>
        </span>
      </Phone>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {[0, 0.8, 1.6].map((delay) => (
          <span key={delay} className="ft-wave absolute h-32 w-32 rounded-full sm:h-40 sm:w-40 border-2 border-accent/70" style={{ animationDelay: `${delay}s` }} />
        ))}
        <span className="h-3 w-3 rounded-full bg-accent shadow-[0_0_24px_6px_color-mix(in_srgb,var(--accent)_50%,transparent)]" />
        <span style={{ "--coin-from": "130px", "--coin-to": "-130px" }}
          className="ft-coin absolute z-20 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent-2 text-sm font-bold text-accent-fg opacity-0 shadow-lg shadow-accent/40">$</span>
      </div>

      <Phone className="ft-float [animation-delay:2s]">
        <Fingerprint className="text-accent" size={26} />
        <p className="mt-2 text-xs text-muted">Paying</p>
        <p className="text-2xl font-bold">$5.00</p>
        <p className="text-xs text-muted">Passkey</p>
      </Phone>
    </div>
  );
}
