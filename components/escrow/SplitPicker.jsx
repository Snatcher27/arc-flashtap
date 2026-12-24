"use client";
import { useId, useState } from "react";
import Button from "../ui/Button";
import { splitText } from "./format";

// Pick the freelancer's share: a slider in 5% steps, or type any percentage (two decimals at most).
// The arbiter's screen passes its own button label, a verdict field as children, and no onClose.
export default function SplitPicker({ amount, freelancerName, busy, onPropose, onClose, label = "Propose this split", ready = true, children }) {
  const [pct, setPct] = useState("50");
  const pctId = useId();
  const n = Number(pct);
  const valid = pct.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 100;
  const bps = valid ? Math.round(n * 100) : null;

  return (
    <div className="mt-3 rounded-2xl border border-line p-4">
      <label className="block text-sm font-semibold" htmlFor={pctId}>Freelancer&apos;s share</label>
      <div className="mt-2 flex items-center gap-3">
        <input type="range" min="0" max="100" step="5" value={valid ? n : 50} onChange={(e) => setPct(e.target.value)} aria-label="Freelancer's share, in 5% steps" className="flex-1 accent-[var(--accent)]" />
        <div className="flex items-center gap-1">
          <input id={pctId} type="number" inputMode="decimal" min="0" max="100" step="0.01" value={pct} onChange={(e) => setPct(e.target.value)} className="w-20 rounded-xl border border-line bg-field px-2 py-2 text-right font-mono" />
          <span className="text-muted">%</span>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">{valid ? splitText(amount, bps, freelancerName) : "Enter a share from 0 to 100%."}</p>
      {children}
      <Button className="mt-3 w-full" disabled={!valid || !ready} loading={busy} onClick={() => onPropose(bps)}>{label}</Button>
      {onClose && <Button variant="ghost" className="w-full" disabled={busy} onClick={onClose}>Close</Button>}
    </div>
  );
}
