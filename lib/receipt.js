import { getAddress, parseAbiItem, parseEventLogs, zeroAddress } from "viem";
import { ARC_USDC, chainByDomain } from "./chains";
import { decodeMintInput } from "./gateway";
import { ATTESTATION_USED, TRANSFER } from "./match";

const USEROP = parseAbiItem(
  "event UserOperationEvent(bytes32 indexed userOpHash, address indexed sender, address indexed paymaster, uint256 nonce, bool success, uint256 actualGasCost, uint256 actualGasUsed)",
);
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();
const at = (log, address) => log.address?.toLowerCase() === address.toLowerCase();

const notFound = (e) => e?.name === "TransactionReceiptNotFoundError";

// A receipt is read only from chain data: a Gateway mint (AttestationUsed + attestation in the input)
// or a direct USDC transfer on Arc. Anything else, or an unknown hash, is not a FlashTap payment (null).
// RPC failures throw: "couldn't check" must never read as "not a payment".
export async function readReceipt(client, net, txHash) {
  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash: txHash });
  } catch (e) {
    if (notFound(e)) return null;
    throw e;
  }
  const time = async () => Number((await client.getBlock({ blockNumber: receipt.blockNumber })).timestamp);
  const used = parseEventLogs({ abi: [ATTESTATION_USED], logs: receipt.logs.filter((l) => at(l, net.gatewayMinter)) });
  if (used.length) {
    const tx = await client.getTransaction({ hash: txHash });
    const d = decodeMintInput(tx.input, used[0].args.recipient);
    if (!d) return null;
    const sourceKey = chainByDomain(net.id, d.sourceDomain)?.key ?? null;
    return { kind: "gateway", from: d.depositor, to: d.recipient, value: d.value, sourceKey, time: await time(), txHash };
  }
  // A payment is a USDC transfer the payer made on purpose: a direct USDC.transfer call from the
  // payer's wallet, or a successful user operation (passkey wallet) whose sender sent the USDC.
  // USDC moved inside other contract calls (Gateway deposits, swaps) is not a payment.
  const tx = await client.getTransaction({ hash: txHash });
  const senders = parseEventLogs({ abi: [USEROP], logs: receipt.logs }).filter((l) => l.args.success).map((l) => l.args.sender);
  // A plain native send (no calldata) is also a payment: Arc logs it as a USDC Transfer too.
  const direct = (l) => same(tx.from, l.args.from) && (same(tx.to, ARC_USDC) || ((tx.input ?? "0x") === "0x" && same(tx.to, l.args.to)));
  const transfer = parseEventLogs({ abi: [TRANSFER], logs: receipt.logs.filter((l) => at(l, ARC_USDC)) }).find(
    (l) => l.args.from !== zeroAddress && (direct(l) || senders.some((s) => same(s, l.args.from))),
  );
  if (!transfer) return null;
  const { from, to, value } = transfer.args;
  return { kind: "transfer", from: getAddress(from), to: getAddress(to), value, sourceKey: "arc", time: await time(), txHash };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// readReceipt with retries for flaky RPCs. A definite answer (receipt or null) is returned at once.
export async function readReceiptRetry(client, net, txHash, { tries = 3, wait = (i) => sleep(800 * 2 ** i) } = {}) {
  for (let i = 0; ; i++) {
    try {
      return await readReceipt(client, net, txHash);
    } catch (e) {
      if (i >= tries - 1) throw e;
      await wait(i);
    }
  }
}
