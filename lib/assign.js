// One on-chain payment settles at most one open request.
// Gateway mints carry the exact request id; plain transfers go to the oldest open request
// with the same recipient and value that existed when the transfer landed.
export function assignPayments(requests, payments) {
  const result = new Map();
  const used = new Set();
  const byId = new Map(requests.map((r) => [r.id.toLowerCase(), r]));

  for (const p of payments) {
    const r = p.kind === "gateway" ? byId.get(p.requestId?.toLowerCase()) : null;
    if (!r || result.has(r.id) || p.value < r.amount || p.to.toLowerCase() !== r.to.toLowerCase()) continue;
    result.set(r.id, { kind: "gateway", txHash: p.txHash, exact: true, sourceKey: p.sourceKey ?? null });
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

// What a live request screen must watch so it never takes a payment meant for an older open invoice:
// the request itself plus this browser's older invoices to the same address for the same amount.
export function watchSet(invoices, request, fromBlock) {
  const older = invoices
    .filter((x) => x.request.id !== request.id && x.request.network === request.network)
    .filter((x) => x.request.to.toLowerCase() === request.to.toLowerCase() && x.request.amount === request.amount)
    .filter((x) => x.createdBlock <= fromBlock)
    .map((x) => ({ ...x.request, createdBlock: x.createdBlock, createdAt: x.createdAt }));
  const oldestAt = older.reduce((m, x) => Math.min(m, x.createdAt), Infinity);
  return [...older, { ...request, createdBlock: fromBlock, createdAt: Math.max(Date.now(), oldestAt + 1) }].sort((a, b) => a.createdAt - b.createdAt);
}
