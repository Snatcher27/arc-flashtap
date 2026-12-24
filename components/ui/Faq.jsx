import { Plus } from "lucide-react";

// Native <details> accordion: works without JavaScript. items: [{ q, a }].
export default function Faq({ items, className = "" }) {
  return (
    <div className={className}>
      {items.map(({ q, a }) => (
        <details key={q} className="group border-b border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
            {q}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line" aria-hidden>
              <Plus className="ft-faq-plus h-4 w-4" />
            </span>
          </summary>
          <p className="pb-4 text-muted">{a}</p>
        </details>
      ))}
    </div>
  );
}
