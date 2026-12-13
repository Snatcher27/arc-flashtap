"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { groupAddress } from "@/lib/format";

export default function AddressView({ address, name }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard?.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <div className="rounded-2xl border border-line bg-black p-4">
      {name && <div className="mb-1 font-semibold">{name}</div>}
      <div className="flex items-start justify-between gap-3">
        <code className="break-all font-mono text-sm leading-6 text-zinc-200">{groupAddress(address)}</code>
        <button onClick={copy} aria-label="Copy address" className="shrink-0 rounded-xl p-2 text-zinc-400 hover:text-white">
          {copied ? <Check size={18} /> : <Copy size={18} />}
        </button>
      </div>
    </div>
  );
}
