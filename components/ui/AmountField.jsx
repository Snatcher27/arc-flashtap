"use client";
import { parseUsdc } from "@/lib/money";

export default function AmountField({ value, onChange, label = "Amount", autoFocus = false }) {
  const parsed = value === "" ? null : parseUsdc(value);
  const error = parsed && !parsed.ok ? parsed.error : "";
  return (
    <label className="block">
      <span className="text-sm text-muted">{label}</span>
      <div className={`mt-2 flex items-baseline gap-2 rounded-2xl border bg-field px-4 py-3 ${error ? "border-red-500" : "border-line focus-within:border-accent"}`}>
        <span className="text-3xl font-semibold text-subtle">$</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder="0.00"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(",", "."))}
          aria-invalid={!!error}
          className="w-full bg-transparent text-4xl font-semibold outline-none placeholder:text-subtle"
        />
        <span className="text-sm font-medium text-subtle">USDC</span>
      </div>
      <span className="mt-1 block min-h-5 text-sm text-red-400" role={error ? "alert" : undefined}>{error}</span>
    </label>
  );
}
