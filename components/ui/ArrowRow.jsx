import Link from "next/link";
import { ArrowRight } from "lucide-react";

// List row with a square arrow button; the whole row is the link.
export default function ArrowRow({ href, title, text, className = "", ...props }) {
  return (
    <Link href={href} {...props} className={`group flex items-center justify-between gap-4 border-b border-line py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}>
      <span className="min-w-0">
        <span className="block font-display text-lg font-bold">{title}</span>
        {text && <span className="mt-1 block text-sm text-muted">{text}</span>}
      </span>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line transition-colors group-hover:border-brand group-hover:bg-brand group-hover:text-brand-fg" aria-hidden>
        <ArrowRight className="h-4 w-4" />
      </span>
    </Link>
  );
}
