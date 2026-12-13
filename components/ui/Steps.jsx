import { Check, X } from "lucide-react";

const DOT = {
  todo: "border-line text-zinc-600",
  active: "border-accent text-accent",
  done: "border-emerald-500 bg-emerald-500 text-black",
  error: "border-red-500 bg-red-500 text-white",
};

export default function Steps({ steps }) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-3">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${DOT[s.state]}`}>
            {s.state === "done" ? <Check size={14} /> : s.state === "error" ? <X size={14} /> : s.state === "active" ? <span className="h-2 w-2 animate-ping rounded-full bg-accent" /> : i + 1}
          </span>
          <span className={s.state === "todo" ? "text-zinc-500" : "text-white"}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
