import { FileText } from "lucide-react";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Invoice details from the link (i=). Display only: who gets paid and how much always come from r=.
export default function InvoiceView({ invoice }) {
  const overdue = invoice.due && invoice.due < today();
  return (
    <div className="mb-4 rounded-2xl border border-line bg-black/30 p-4 text-left">
      <div className="flex items-center gap-2 text-sm text-zinc-400">
        <FileText size={16} className="text-accent" /> Invoice
      </div>
      <dl className="mt-2 space-y-1 text-sm">
        <div className="flex gap-2"><dt className="w-12 shrink-0 text-zinc-500">From</dt><dd className="font-semibold text-white break-words">{invoice.name}</dd></div>
        {invoice.forText && <div className="flex gap-2"><dt className="w-12 shrink-0 text-zinc-500">For</dt><dd className="text-zinc-200 break-words">{invoice.forText}</dd></div>}
        {invoice.due && (
          <div className="flex gap-2">
            <dt className="w-12 shrink-0 text-zinc-500">Due</dt>
            <dd className={overdue ? "text-red-400" : "text-zinc-200"}>{invoice.due}{overdue && " · Overdue"}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
