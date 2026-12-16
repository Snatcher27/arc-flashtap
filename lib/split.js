// Split a USDC amount (base units) into `people` shares; leftover units go to the first people.
export function splitAmount(total, people) {
  if (!Number.isInteger(people) || people < 1) throw new Error("Need at least one person");
  const n = BigInt(people);
  if (total < n) throw new Error("Amount too small to split");
  const base = total / n;
  const extra = Number(total % n);
  return Array.from({ length: people }, (_, i) => base + (i < extra ? 1n : 0n));
}
