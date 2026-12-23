import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { NETWORKS } from "@/lib/chains";
import { SOURCES, classifyPayment } from "@/lib/stats";
import { recordPayment, storeReady } from "@/lib/statsStore";

const HASH = /^0x[0-9a-fA-F]{64}$/;

// The app reports a finished payment here. We read the transaction on Arc ourselves and count it only if it is real.
export async function POST(request) {
  if (!storeReady()) return NextResponse.json({ error: "Stats storage is not set up" }, { status: 503 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const net = NETWORKS[body?.net];
  if (!net || !HASH.test(body?.tx ?? "")) return NextResponse.json({ error: "Need net and tx" }, { status: 400 });
  const source = SOURCES.includes(body.source) ? body.source : "other";
  const client = createPublicClient({ chain: net.arc, transport: http() });
  let tx;
  let receipt;
  try {
    [tx, receipt] = await Promise.all([client.getTransaction({ hash: body.tx }), client.getTransactionReceipt({ hash: body.tx })]);
  } catch {
    return NextResponse.json({ error: "Transaction not found on Arc yet" }, { status: 404 });
  }
  const payment = classifyPayment(net, tx, receipt);
  if (!payment) return NextResponse.json({ error: "Not a FlashTap payment" }, { status: 422 });
  const block = await client.getBlock({ blockNumber: receipt.blockNumber });
  const counted = await recordPayment(net.id, { hash: body.tx, source, ...payment, at: Number(block.timestamp) * 1000 });
  return NextResponse.json({ counted });
}
