// "My invoices": kept in this browser only, per payee address. Bigints stored as strings.
const EVENT = "flashtap:invoices";
export const invoicesKey = (me) => `flashtap:invoices:${me.toLowerCase()}`;

export function loadInvoices(me) {
  try {
    const list = JSON.parse(localStorage.getItem(invoicesKey(me)) ?? "[]");
    return list.map((x) => ({
      ...x,
      request: { ...x.request, amount: BigInt(x.request.amount) },
      createdBlock: BigInt(x.createdBlock),
    }));
  } catch {
    return [];
  }
}

export function saveInvoice(me, { request, invoice, createdBlock, createdAt }) {
  const rest = loadInvoices(me).filter((x) => x.request.id !== request.id);
  const list = [{ request, invoice, createdBlock, createdAt }, ...rest].sort((a, b) => b.createdAt - a.createdAt);
  localStorage.setItem(invoicesKey(me), JSON.stringify(list, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeInvoices(cb) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export const readInvoicesRaw = (me) => (me ? localStorage.getItem(invoicesKey(me)) : null);
