"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Fingerprint, Lock, Store, Users } from "lucide-react";
import { nextCard, STACK_CARDS } from "@/lib/landing";

const ICONS = { "Tap to pay": Fingerprint, Escrow: Lock, Split: Users, Merchant: Store };
// Fixed card colours in both themes, from the night and brand tokens; "paper" stays white.
const TONES = {
  night: "border-night-fg/20 bg-night text-night-fg",
  brand: "border-brand-fg/10 bg-brand text-brand-fg",
  paper: "border-brand-fg/10 bg-[#FFFFFF] text-brand-fg",
};
const SUB = { night: "text-night-muted", brand: "text-brand-fg/70", paper: "text-[#4B4B4B]" };
const CHIP = { night: "bg-brand text-brand-fg", brand: "bg-night text-brand", paper: "bg-brand text-brand-fg" };
// Fan position by depth: 0 is the front card. A narrow stack (under 28rem, measured on the stack itself,
// not the viewport) gets wider cards and a tighter fan.
const FAN_SM = [
  "translate(0,0) rotate(-3deg)",
  "translate(5%,-2%) rotate(3deg)",
  "translate(8%,-3%) rotate(6.5deg)",
  "translate(13%,-4%) rotate(10deg)",
];
const FAN = [
  "translate(0,0) rotate(-3deg)",
  "translate(14%,-3%) rotate(4deg)",
  "translate(23%,-5%) rotate(9deg)",
  "translate(32%,-6%) rotate(14deg)",
];
const STEP_MS = 3500;

function StackCard({ card, depth }) {
  const Icon = ICONS[card.title];
  return (
    <div
      aria-hidden={depth !== 0}
      className={`absolute left-[6%] top-[6%] flex aspect-[4/5] w-[70%] origin-bottom-left flex-col overflow-hidden rounded-3xl border p-4 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] transition-transform duration-700 ease-[cubic-bezier(.2,.8,.2,1)] [transform:var(--fan-sm)] motion-reduce:transition-none @md:w-[58%] @md:p-6 @md:[transform:var(--fan)] ${TONES[card.tone]}`}
      style={{ "--fan-sm": FAN_SM[depth], "--fan": FAN[depth], zIndex: STACK_CARDS.length - depth }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-sm font-bold uppercase tracking-wider">{card.title}</span>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${CHIP[card.tone]}`}><Icon size={18} /></span>
      </div>
      <p className={`mt-auto text-xs uppercase tracking-widest ${SUB[card.tone]}`}>{card.label}</p>
      <p className="font-display text-[2rem] font-extrabold leading-tight tracking-tight @md:text-5xl">{card.amount}</p>
      <p className={`mt-1 text-sm font-semibold ${SUB[card.tone]}`}>{card.status}</p>
      <ul className="mt-3 space-y-1 border-t border-current/15 pt-3 text-xs @md:mt-4 @md:space-y-1.5 @md:pt-4 @md:text-sm">
        {card.checks.map((line) => (
          <li key={line} className="flex items-start gap-2">
            <Check size={14} strokeWidth={3} className="mt-px shrink-0" /> {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Fanned stack of FlashTap product cards; the front card moves to the back every 3.5 s.
// Pauses while a mouse hovers it or focus is inside it, and while the tab is hidden; stops for good once
// someone picks a card; static under reduced motion.
export default function CardStack({ className = "" }) {
  const [front, setFront] = useState(0);
  const hovered = useRef(false);
  const focused = useRef(false);
  const picked = useRef(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (picked.current || hovered.current || focused.current || document.visibilityState === "hidden") return;
      setFront((i) => nextCard(i, STACK_CARDS.length));
    }, STEP_MS);
    return () => clearInterval(id);
  }, []);

  // Touch fires pointerleave on lift, so only a hovering pointer (mouse, pen) counts as hover.
  const pick = (i) => { picked.current = true; setFront(i); };

  const n = STACK_CARDS.length;
  return (
    <div
      className={`@container ${className}`}
      onPointerEnter={(e) => { if (e.pointerType !== "touch") hovered.current = true; }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") hovered.current = false; }}
      onFocus={() => { focused.current = true; }}
      onBlur={(e) => { focused.current = e.currentTarget.contains(e.relatedTarget); }}
    >
      <div className="relative mx-auto aspect-[20/21] w-full max-w-lg @md:aspect-[10/9]">
        {STACK_CARDS.map((card, i) => <StackCard key={card.title} card={card} depth={(i - front + n) % n} />)}
      </div>
      <div className="mt-4 flex justify-center gap-2" role="group" aria-label="Product cards">
        {STACK_CARDS.map((card, i) => (
          <button
            key={card.title}
            type="button"
            aria-label={`Show ${card.title}`}
            aria-pressed={i === front}
            onClick={() => pick(i)}
            className="flex h-11 items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className={`block h-2 rounded-full transition-all ${i === front ? "w-8 bg-fg" : "w-2 bg-line"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
