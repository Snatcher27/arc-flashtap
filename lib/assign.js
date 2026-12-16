// One on-chain payment settles at most one open request.
// Gateway mints carry the exact request id; plain transfers go to the oldest open request
// with the same recipient and value that existed when the transfer landed.
export function assignPayments(requests, payments) {
  const result = new Map();
  const used = new Set();
  const ids = new Set(requests.map((r) => r.id));

  for (const p of payments) {
    if (p.kind !== "gateway" || !ids.has(p.requestId) || result.has(p.requestId)) continue;
    result.set(p.requestId, { kind: "gateway", txHash: p.txHash, exact: true });
    used.add(p);
  }

  const open = [...requests].sort((a, b) => a.createdAt - b.createdAt);
  const transfers = payments.filter((p) => p.kind === "transfer" && !used.has(p)).sort((a, b) => (a.block < b.block ? -1 : a.block > b.block ? 1 : 0));
  for (const t of transfers) {
    const r = open.find(
      (x) => !result.has(x.id) && x.to.toLowerCase() === t.to.toLowerCase() && x.amount === t.value && x.createdBlock <= t.block,
    );
    if (r) result.set(r.id, { kind: "transfer", txHash: t.txHash, exact: false });
  }
  return result;
}
