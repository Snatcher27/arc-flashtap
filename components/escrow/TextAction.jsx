"use client";
import { useState } from "react";
import Button from "../ui/Button";

const MAX = 500;

export const textBytes = (text) => new TextEncoder().encode(text.trim()).length;

// A field for text that goes on-chain: the public notice, the box and the byte count (1–500).
export function PublicTextField({ label, placeholder, value, onChange }) {
  const bytes = textBytes(value);
  return (
    <>
      <p className="text-xs text-warn">This is stored on Arc and is public.</p>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} aria-label={label}
        className="mt-2 w-full rounded-xl border border-line bg-field p-3 text-sm" />
      <p className={`text-right text-xs ${bytes > MAX ? "text-danger" : "text-subtle"}`}>{bytes}/{MAX} bytes</p>
    </>
  );
}

export const textFits = (text) => textBytes(text) >= 1 && textBytes(text) <= MAX;

// The work or a problem's reason: 1–500 bytes, stored on Arc for anyone to read.
export default function TextAction({ label, placeholder, busy, onSend, onClose }) {
  const [text, setText] = useState("");
  return (
    <div className="mt-3 rounded-2xl border border-line p-4">
      <PublicTextField label={label} placeholder={placeholder} value={text} onChange={setText} />
      <Button className="mt-2 w-full" disabled={!textFits(text)} loading={busy} onClick={() => onSend(text.trim())}>{label}</Button>
      <Button variant="ghost" className="w-full" disabled={busy} onClick={onClose}>Close</Button>
    </div>
  );
}
