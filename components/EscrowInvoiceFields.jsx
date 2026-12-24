import { TERMS_MAX_BYTES } from "@/lib/escrow";

// The escrow parts of the invoice form. `available` is false where no escrow contract is set (mainnet).
export function EscrowSwitch({ available, on, onChange, disabled }) {
  if (!available) return <p className="mt-4 text-sm text-subtle">Escrow is on Arc Testnet only for now</p>;
  return (
    <label className="mt-4 flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-line px-4">
      <span className="text-sm font-semibold text-fg">Hold payment in escrow</span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--accent)]" />
    </label>
  );
}

export function TermsCount({ bytes }) {
  return (
    <p className={`mt-1 text-right text-xs ${bytes > TERMS_MAX_BYTES ? "text-danger" : "text-subtle"}`}>
      {bytes}/{TERMS_MAX_BYTES} bytes
    </p>
  );
}
