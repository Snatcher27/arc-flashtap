import { getAddress, parseEventLogs, zeroAddress } from "viem";
import { ARC_USDC, chainByDomain } from "./chains";
import { decodeMintInput } from "./gateway";
import { ATTESTATION_USED, TRANSFER } from "./match";

const at = (log, address) => log.address?.toLowerCase() === address.toLowerCase();

// A receipt is read only from chain data: a Gateway mint (AttestationUsed + attestation in the input)
// or a direct USDC transfer on Arc. Anything else, or an unknown hash, is not a FlashTap payment.
export async function readReceipt(client, net, txHash) {
  try {
    const receipt = await client.getTransactionReceipt({ hash: txHash });
    const time = async () => Number((await client.getBlock({ blockNumber: receipt.blockNumber })).timestamp);
    const used = parseEventLogs({ abi: [ATTESTATION_USED], logs: receipt.logs.filter((l) => at(l, net.gatewayMinter)) });
    if (used.length) {
      const tx = await client.getTransaction({ hash: txHash });
      const d = decodeMintInput(tx.input, used[0].args.recipient);
      if (!d) return null;
      const sourceKey = chainByDomain(net.id, d.sourceDomain)?.key ?? null;
      return { kind: "gateway", from: d.depositor, to: d.recipient, value: d.value, sourceKey, time: await time(), txHash };
    }
    const transfer = parseEventLogs({ abi: [TRANSFER], logs: receipt.logs.filter((l) => at(l, ARC_USDC)) }).find(
      (l) => l.args.from !== zeroAddress,
    );
    if (!transfer) return null;
    const { from, to, value } = transfer.args;
    return { kind: "transfer", from: getAddress(from), to: getAddress(to), value, sourceKey: "arc", time: await time(), txHash };
  } catch {
    return null;
  }
}
