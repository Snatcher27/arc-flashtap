import {
  bytesToHex,
  decodeFunctionData,
  getAddress,
  hexToBigInt,
  hexToBytes,
  maxUint256,
  pad,
  parseUnits,
  zeroAddress,
} from "viem";
import { gatewayMinterAbi } from "./abis";
import { USDC_DECIMALS } from "./chains";

export const maxFeeFor = (value) => (value > 10_000000n ? 2_010000n : value / 10n);

export function buildBurnIntent(net, { sourceKey, payer, recipient, value, requestId }) {
  const source = net.sources[sourceKey];
  const random = crypto.getRandomValues(new Uint8Array(28));
  return {
    maxBlockHeight: maxUint256,
    maxFee: maxFeeFor(value),
    spec: {
      version: 1,
      sourceDomain: source.domain,
      destinationDomain: net.sources.arc.domain,
      sourceContract: net.gatewayWallet,
      destinationContract: net.gatewayMinter,
      sourceToken: source.usdc,
      destinationToken: net.sources.arc.usdc,
      sourceDepositor: payer,
      destinationRecipient: recipient,
      sourceSigner: payer,
      destinationCaller: zeroAddress,
      value,
      salt: requestId + bytesToHex(random).slice(2),
      hookData: "0x",
    },
  };
}

const TransferSpec = [
  { name: "version", type: "uint32" },
  { name: "sourceDomain", type: "uint32" },
  { name: "destinationDomain", type: "uint32" },
  { name: "sourceContract", type: "bytes32" },
  { name: "destinationContract", type: "bytes32" },
  { name: "sourceToken", type: "bytes32" },
  { name: "destinationToken", type: "bytes32" },
  { name: "sourceDepositor", type: "bytes32" },
  { name: "destinationRecipient", type: "bytes32" },
  { name: "sourceSigner", type: "bytes32" },
  { name: "destinationCaller", type: "bytes32" },
  { name: "value", type: "uint256" },
  { name: "salt", type: "bytes32" },
  { name: "hookData", type: "bytes" },
];
const BurnIntent = [
  { name: "maxBlockHeight", type: "uint256" },
  { name: "maxFee", type: "uint256" },
  { name: "spec", type: "TransferSpec" },
];
const ADDRESS_FIELDS = [
  "sourceContract",
  "destinationContract",
  "sourceToken",
  "destinationToken",
  "sourceDepositor",
  "destinationRecipient",
  "sourceSigner",
  "destinationCaller",
];
const toBytes32 = (address) => pad(address.toLowerCase(), { size: 32 });

export function burnIntentTypedData(intent) {
  const spec = { ...intent.spec };
  for (const f of ADDRESS_FIELDS) spec[f] = toBytes32(spec[f]);
  return {
    domain: { name: "GatewayWallet", version: "1" },
    types: { TransferSpec, BurnIntent },
    primaryType: "BurnIntent",
    message: { maxBlockHeight: intent.maxBlockHeight, maxFee: intent.maxFee, spec },
  };
}

async function api(net, path, init) {
  const res = await fetch(`${net.gatewayApi}${path}`, init);
  if (!res.ok) throw new Error(`Gateway API ${res.status}: ${await res.text()}`);
  return res.json();
}
const postJson = (body) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)),
});

export async function fetchGatewayBalances(net, address) {
  const sources = Object.values(net.sources);
  const data = await api(net, "/balances", postJson({ token: "USDC", sources: sources.map((s) => ({ domain: s.domain, depositor: address })) }));
  const out = Object.fromEntries(sources.map((s) => [s.key, 0n]));
  for (const b of data.balances ?? []) {
    const s = sources.find((x) => x.domain === b.domain);
    if (s) out[s.key] = parseUnits(b.balance, USDC_DECIMALS);
  }
  return out;
}

export function chooseSource(balances, value) {
  const need = value + maxFeeFor(value);
  if ((balances.arc ?? 0n) >= need) return { ok: true, sourceKey: "arc" };
  const ranked = Object.entries(balances).sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0));
  if (ranked.length && ranked[0][1] >= need) return { ok: true, sourceKey: ranked[0][0] };
  const total = ranked.reduce((sum, [, v]) => sum + v, 0n);
  return { ok: false, reason: total >= need ? "split" : "insufficient" };
}

export async function submitTransfer(net, intent, signature) {
  const { message } = burnIntentTypedData(intent);
  const data = await api(net, "/transfer", postJson([{ burnIntent: message, signature }]));
  const r = Array.isArray(data) ? data[0] : data;
  return { transferId: r.transferId, attestation: r.attestation, signature: r.signature };
}

export async function waitForAttestation(net, transferId, { intervalMs = 1500, timeoutMs = 120000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const r = await api(net, `/transfers/${transferId}`);
    if (r.attestation && r.signature) return { attestation: r.attestation, signature: r.signature };
    if (r.status === "FAILED") throw new Error("Gateway transfer failed");
    await new Promise((ok) => setTimeout(ok, intervalMs));
  }
  throw new Error("Gateway attestation timed out");
}

// Byte layouts from circlefin/evm-gateway-contracts src/lib/Attestations.sol and TransferSpec.sol.
const ATTESTATION_MAGIC = 0xff6fb334;
const ATTESTATION_SET_MAGIC = 0x1e12db71;
const SPEC = 40;

function readAttestation(bytes, at) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + at);
  if (view.getUint32(0) !== ATTESTATION_MAGIC) return null;
  const specLen = view.getUint32(36);
  const s = at + SPEC;
  if (s + specLen > bytes.length || specLen < 340) return null;
  const specView = new DataView(bytes.buffer, bytes.byteOffset + s);
  return {
    next: s + specLen,
    sourceDomain: specView.getUint32(8),
    recipient: getAddress(bytesToHex(bytes.slice(s + 176 + 12, s + 208))),
    depositor: getAddress(bytesToHex(bytes.slice(s + 144 + 12, s + 176))),
    value: hexToBigInt(bytesToHex(bytes.slice(s + 272, s + 304))),
    requestId: bytesToHex(bytes.slice(s + 304, s + 308)),
  };
}

export function decodeMintInput(txInput, recipient) {
  try {
    const { functionName, args } = decodeFunctionData({ abi: gatewayMinterAbi, data: txInput });
    if (functionName !== "gatewayMint") return null;
    const bytes = hexToBytes(args[0]);
    const magic = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
    let found = [];
    if (magic === ATTESTATION_MAGIC) {
      const a = readAttestation(bytes, 0);
      if (a) found = [a];
    } else if (magic === ATTESTATION_SET_MAGIC) {
      const count = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4);
      let at = 8;
      for (let i = 0; i < count; i++) {
        const a = readAttestation(bytes, at);
        if (!a) return null;
        found.push(a);
        at = a.next;
      }
    }
    const want = getAddress(recipient);
    const hit = found.find((a) => a.recipient === want);
    if (!hit) return null;
    const { next: _next, ...result } = hit;
    return result;
  } catch {
    return null;
  }
}

export const totalOf = (balances) => Object.values(balances ?? {}).reduce((sum, v) => sum + v, 0n);
