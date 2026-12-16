import { getAbiItem, getAddress, isAddress, parseAbiItem, zeroAddress } from "viem";
import { gatewayMinterAbi } from "./abis";
import { ARC_USDC, chainByDomain } from "./chains";
import { decodeMintInput } from "./gateway";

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
export async function scanForPayment(client, net, request, fromBlock, toBlock) {
  const range = { fromBlock, toBlock };
  const minted = await client.getLogs({ address: net.gatewayMinter, event: ATTESTATION_USED, args: { recipient: request.to }, ...range });
  for (const log of minted) {
    const tx = await client.getTransaction({ hash: log.transactionHash });
    const decoded = decodeMintInput(tx.input, request.to);
    if (decoded && matchPayment(request, { kind: "gateway", decoded }))
      return { kind: "gateway", sourceKey: chainByDomain(net.id, decoded.sourceDomain)?.key ?? null, txHash: log.transactionHash };
  }
  const mintTxs = new Set(minted.map((l) => l.transactionHash));
  const transfers = await client.getLogs({ address: ARC_USDC, event: TRANSFER, args: { to: request.to }, ...range });
  for (const log of transfers) {
    if (log.args.from === zeroAddress || mintTxs.has(log.transactionHash)) continue;
    if (matchPayment(request, { kind: "transfer", to: log.args.to, value: log.args.value }))
      return { kind: "transfer", sourceKey: "arc", txHash: log.transactionHash };
  }
  return null;
}

// Every payment to `to` between the blocks: Gateway mints (with their request id) and plain USDC transfers.
export async function collectPayments(client, net, to, fromBlock, toBlock) {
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
    out.push({ kind: "transfer", to: log.args.to, value: log.args.value, block: log.blockNumber, txHash: log.transactionHash });
  }
  return out;
}
