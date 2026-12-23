import { fromBase64Url, requestFromUrl, requestToUrl, toBase64Url } from "./payload";

// Invoice details ride in the link as i=, next to the unchanged request payload r=.
// Display only: recipient and amount always come from r=.
const NAME_MAX = 40;
const FOR_MAX = 140;
const DUE = /^\d{4}-\d{2}-\d{2}$/;

const cut = (text, max) => Array.from(String(text ?? "")).slice(0, max).join("");

// Today's date in the user's own time zone, as the date input writes it (YYYY-MM-DD).
export function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// A new invoice can't be due before today. Same-format dates compare as strings.
export const dueInPast = (due, today = localDay()) => !!due && due < today;

function clean({ name, forText, due }) {
  const out = { name: cut(name, NAME_MAX).trim(), forText: cut(forText, FOR_MAX).trim() };
  if (typeof due === "string" && DUE.test(due)) out.due = due;
  return out;
}

export function encodeInvoice(invoice) {
  const { name, forText, due } = clean(invoice);
  return toBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, n: name, f: forText, ...(due ? { d: due } : {}) })));
}

export function decodeInvoice(text) {
  if (!text) return null;
  const bytes = fromBase64Url(text);
  if (!bytes) return null;
  try {
    const o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (o?.v !== 1) return null;
    const inv = clean({ name: o.n, forText: o.f, due: o.d });
    return inv.name ? inv : null;
  } catch {
    return null;
  }
}

export const invoiceToUrl = (request, invoice, origin, block = null) => `${requestToUrl(request, origin, "", block)}&i=${encodeInvoice(invoice)}`;

export const invoiceFromUrl = (searchParams) => decodeInvoice(searchParams.get("i"));

// The link's invoice belongs to the link's request only, never to a request heard or scanned later.
export function invoiceFor(searchParams, req) {
  const linked = requestFromUrl(searchParams);
  return req && linked && linked.id === req.id ? invoiceFromUrl(searchParams) : null;
}
