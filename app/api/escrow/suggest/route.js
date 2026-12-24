import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { NETWORKS } from "@/lib/chains";
import { normalizeDeal } from "@/lib/escrow";
import { escrowAbi } from "@/lib/escrowAbi";
import { safeFetchText } from "@/lib/safeFetch";
import { askForSplit, buildPrompt, limitKeys, overLimit, readWork } from "@/lib/suggest";
import { countHits, storeReady } from "@/lib/statsStore";

// Work page (8 s at most) plus the model (100 s at most, see SUGGEST_TIMEOUT_MS), with room to spare.
export const maxDuration = 120;

const ID = /^[1-9]\d{0,9}$/;
const error = (message, status) => NextResponse.json({ error: message }, { status });

// Ask the AI for a fair split of a disputed deal. The deal is read from the contract here, never taken from the
// browser. The answer is only shown on screen: this server has no wallet key and sends nothing on-chain.
export async function POST(request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return error("The AI suggestion isn't available yet", 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return error("Bad JSON", 400);
  }
  const net = Object.hasOwn(NETWORKS, body?.net ?? "") ? NETWORKS[body.net] : null;
  if (!net || !ID.test(String(body?.id ?? ""))) return error("Need net and id", 400);
  if (!net.escrow) return error("Escrow is on Arc Testnet only for now", 404);
  const id = Number(body.id);

  let deal;
  try {
    const client = createPublicClient({ chain: net.arc, transport: http() });
    deal = normalizeDeal(await client.readContract({ address: net.escrow, abi: escrowAbi, functionName: "getDeal", args: [BigInt(id)] }));
  } catch {
    return error("Arc didn't answer. Try again.", 502);
  }
  if (deal.status === "None") return error("No escrow with this number", 404);
  if (deal.status !== "Disputed") return error("A suggestion is only offered while a problem is open", 409);

  // Per deal per hour and per network per day. Without the store there is no limit; the route still works.
  if (storeReady()) {
    let counts;
    try {
      counts = await countHits(limitKeys(net.id, id));
    } catch {
      return error("Couldn't check the suggestion limit. Try again.", 503);
    }
    const limited = overLimit(counts);
    if (limited) return error(limited, 429);
  }

  const workText = await readWork(deal.work, (url) => safeFetchText(url));

  let suggestion;
  try {
    suggestion = await askForSplit({ apiKey, prompt: buildPrompt({ terms: deal.terms, work: deal.work, workText, reason: deal.reason }) });
  } catch (e) {
    console.error("escrow suggest:", e.message);
    return error("The AI didn't answer. Try again in a minute.", 502);
  }
  if (!suggestion) return error("The AI couldn't suggest a split for this one.", 502);
  return NextResponse.json(suggestion, { headers: { "cache-control": "no-store" } });
}
