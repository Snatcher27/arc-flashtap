"use client";
import { useState } from "react";

const FULL = [
  "The freelancer sends the work (a link or text) by the due date.",
  "After the work is sent, the client has 3 days to review it: release the payment or raise a problem.",
  "If the client does neither in those 3 days, the freelancer can claim the payment.",
  "The client can release the payment at any time before the deal is settled.",
  "The freelancer can refund the client at any time before the deal is settled.",
  "If no work is sent by the due date, the client (or anyone) can return the money to the client.",
  "Only the client can raise a problem, and only during the 3-day review.",
  "With a problem raised, either side proposes a split. When both propose the same split, it pays out.",
  "FlashTap's arbiter can decide a split while the problem is open. If it hasn't 14 days after the problem was raised, anyone can split it 50/50.",
  "The money only ever goes to the client and the freelancer. FlashTap can't take it or move it anywhere else.",
  "The brief, the work and any reason are stored on Arc and are public.",
];

export default function EscrowRules({ due }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 rounded-2xl border border-line bg-field/60 p-4 text-sm">
      <p className="font-semibold">The rules</p>
      <ul className="mt-2 space-y-1 text-muted">
        <li>Money stays locked until the client releases it, or as the rules below say.</li>
        <li>No work by {due}: the client can take it back.</li>
        <li>Problem? Both agree a split, or FlashTap&apos;s arbiter decides within 14 days, else 50/50.</li>
      </ul>
      {open && (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-muted">
          {FULL.map((r) => <li key={r}>{r}</li>)}
        </ol>
      )}
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-2 min-h-10 font-semibold text-accent">
        {open ? "Hide rules" : "Read all rules"}
      </button>
    </div>
  );
}
