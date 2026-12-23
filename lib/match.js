import { getAbiItem, getAddress, isAddress, parseAbiItem, zeroAddress } from "viem";
import { gatewayMinterAbi } from "./abis";
import { ARC_USDC, chainByDomain } from "./chains";
import { decodeMintInput } from "./gateway";
import { tagsIn } from "./tag";

const KEY = "flashtap:merchant";
const same = (a, b) => typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();

export function matchPayment(request, payment) {
  if (payment.kind === "gateway") {
    const d = payment.decoded;
    return !!d && same(d.requestId, request.id) && same(d.recipient, request.to) && d.value >= request.amount;
  }
  if (payment.kind === "transfer") return same(payment.to, request.to) && payment.value === request.amount;
  return false;
}

export function serializeMerchantState(request, fromBlock) {
  return JSON.stringify({ request: { ...request, amount: request.amount.toString() }, fromBlock: fromBlock.toString() });
}

export function restoreMerchantState(json) {
  try {
    const { request, fromBlock } = JSON.parse(json);
    if (!request || !isAddress(request.to) || !/^0x[0-9a-f]{8}$/i.test(request.id)) return null;
    return { request: { ...request, to: getAddress(request.to), amount: BigInt(request.amount) }, fromBlock: BigInt(fromBlock) };
  } catch {
    return null;
  }
}

// sessionStorage-backed store, read with useSyncExternalStore so a reload restores the active request.
const changed = () => window.dispatchEvent(new Event(KEY));
export function saveMerchantState(request, fromBlock) {
  sessionStorage.setItem(KEY, serializeMerchantState(request, fromBlock));
  changed();
}
export function clearMerchantState() {
  sessionStorage.removeItem(KEY);
  changed();
}
export const readMerchantRaw = () => sessionStorage.getItem(KEY);
export function subscribeMerchantState(cb) {
  window.addEventListener(KEY, cb);
  return () => window.removeEventListener(KEY, cb);
}

export const ATTESTATION_USED = getAbiItem({ abi: gatewayMinterAbi, name: "AttestationUsed" });
export const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

// One pass over [fromBlock, toBlock] on Arc. Gateway mints are matched by the request id in the
// attestation; their own USDC Transfer logs (and any mint from 0x0) never count as a direct payment.
// Has this exact request already been paid between the blocks? Only proof counts: a Gateway mint carrying its id,
// or a USDC transfer of its exact amount tagged with its id. An untagged transfer of the same amount may be anyone's.
export async function scanForPayment(client, net, request, fromBlock, toBlock) {
  const range = { fromBlock, toBlock };
  const [minted, transfers] = await Promise.all([
    client.getLogs({ address: net.gatewayMinter, event: ATTESTATION_USED, args: { recipient: request.to }, ...range }),
    client.getLogs({ address: ARC_USDC, event: TRANSFER, args: { to: request.to }, ...range }),
  ]);
  for (const log of minted) {
    const tx = await client.getTransaction({ hash: log.transactionHash });
    const decoded = decodeMintInput(tx.input, request.to);
    if (decoded && matchPayment(request, { kind: "gateway", decoded }))
      return { kind: "gateway", sourceKey: chainByDomain(net.id, decoded.sourceDomain)?.key ?? null, txHash: log.transactionHash };
  }
  const mintTxs = new Set(minted.map((l) => l.transactionHash));
  for (const log of transfers) {
    if (log.args.from === zeroAddress || mintTxs.has(log.transactionHash)) continue;
    if (!matchPayment(request, { kind: "transfer", to: log.args.to, value: log.args.value })) continue;
    const tx = await client.getTransaction({ hash: log.transactionHash });
    if (tagsIn(tx.input).includes(request.id.toLowerCase())) return { kind: "transfer", sourceKey: "arc", txHash: log.transactionHash };
  }
  return null;
}

const PAID_LOOKBACK = 200_000n; // without a creation block: about a day on Arc Testnet (~2 blocks a second)
const PAID_FORWARD = 1_210_000n; // with one: about a week after the request was made
const PAID_SPAN = 9_000n;
// Arc's public RPC answers "Request exceeds defined limit" when a phone sends too much at once (the app also
// polls balances and activity), so spans go two at a time and a failed span is retried with a backoff.
const PAID_PARALLEL = 2;
// A rate limit can last several seconds after a burst, so a span gets ~11 s of retries before the check gives up.
const PAID_TRIES = 6;
const backoff = (i) => new Promise((r) => setTimeout(r, Math.min(4000, 500 * 2 ** i)));

async function withRetry(fn, wait) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= PAID_TRIES - 1) throw e;
      await wait(i);
    }
  }
}

// Payer-side check before paying: newest blocks first, stop at the first proof. Throws if it couldn't check.
// With `from` (the link's creation block) it scans forward from there, where a payment most likely is, for about a
// week; without it, back from the latest block for about a day.
export async function findPaid(client, net, request, latest, { from = null, wait = backoff, onProgress = null } = {}) {
  const spans = [];
  if (typeof from === "bigint" && from > 0n && from <= latest) {
    const top = from + PAID_FORWARD - 1n < latest ? from + PAID_FORWARD - 1n : latest;
    for (let start = from; start <= top; start += PAID_SPAN) spans.push([start, start + PAID_SPAN - 1n < top ? start + PAID_SPAN - 1n : top]);
  } else {
    const lowest = latest >= PAID_LOOKBACK ? latest - PAID_LOOKBACK + 1n : 0n;
    for (let end = latest; end >= lowest; end -= PAID_SPAN) {
      const start = end - PAID_SPAN + 1n;
      spans.push([start > lowest ? start : lowest, end]);
      if (start <= lowest) break;
    }
  }
  for (let i = 0; i < spans.length; i += PAID_PARALLEL) {
    const hits = await Promise.all(spans.slice(i, i + PAID_PARALLEL).map(([f, t]) => withRetry(() => scanForPayment(client, net, request, f, t), wait)));
    const hit = hits.find(Boolean);
    if (hit) return hit;
    onProgress?.(Math.min(1, (i + PAID_PARALLEL) / spans.length));
  }
  return null;
}

// Every payment to `to` between the blocks: Gateway mints (with their request id) and plain USDC transfers.
// With `values`, transfers of those amounts also carry the request ids they are tagged with (one extra read each).
export async function collectPayments(client, net, to, fromBlock, toBlock, { values = [] } = {}) {
  const range = { fromBlock, toBlock };
  const minted = await client.getLogs({ address: net.gatewayMinter, event: ATTESTATION_USED, args: { recipient: to }, ...range });
  const out = [];
  for (const log of minted) {
    const tx = await client.getTransaction({ hash: log.transactionHash });
    const decoded = decodeMintInput(tx.input, to);
    if (decoded)
      out.push({
        kind: "gateway", requestId: decoded.requestId, to: decoded.recipient, value: decoded.value,
        sourceKey: chainByDomain(net.id, decoded.sourceDomain)?.key ?? null, block: log.blockNumber, txHash: log.transactionHash,
      });
  }
  const mintTxs = new Set(minted.map((l) => l.transactionHash));
  const transfers = await client.getLogs({ address: ARC_USDC, event: TRANSFER, args: { to }, ...range });
  for (const log of transfers) {
    if (log.args.from === zeroAddress || mintTxs.has(log.transactionHash)) continue;
    const p = { kind: "transfer", to: log.args.to, value: log.args.value, block: log.blockNumber, txHash: log.transactionHash };
    if (values.includes(p.value)) p.tags = tagsIn((await client.getTransaction({ hash: log.transactionHash })).input);
    out.push(p);
  }
  return out;
}
