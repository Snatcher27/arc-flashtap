// Escrow rules for the screens. The contract (contracts/src/FlashTapEscrow.sol) is the judge: these mirror its
// checks so a button is only offered when the transaction would succeed. Times are chain time in seconds.
import { getAddress, isAddress, parseEventLogs, zeroAddress } from "viem";
import { NETWORKS } from "./chains";
import { escrowAbi } from "./escrowAbi";
import { formatUsdc } from "./money";
import { cleanName } from "./profile";

// Same order as the Solidity enum.
export const STATUS = ["None", "Open", "Funded", "Submitted", "Disputed", "Released", "Refunded", "Split", "Cancelled"];
export const REVIEW_WINDOW_S = 3 * 86400;
export const ARBITER_WINDOW_S = 14 * 86400;
const BPS = 10_000n;
const STATUS_LABELS = {
  Open: "Waiting for payment",
  Funded: "Paid into escrow",
  Submitted: "Work sent",
  Disputed: "Problem raised",
  Released: "Paid out",
  Refunded: "Refunded",
  Split: "Split",
  Cancelled: "Cancelled",
};
export const statusLabel = (status) => STATUS_LABELS[status];
export const TERMS_MAX_BYTES = 280;
const ID = /^[1-9]\d{0,9}$/;

// The contract stores a proposal as bps + 1, 0 = none.
const proposal = (stored) => (Number(stored) === 0 ? null : Number(stored) - 1);

export function normalizeDeal([deal, notes, clientProposal, freelancerProposal]) {
  return {
    status: STATUS[deal.status],
    freelancer: deal.freelancer,
    client: deal.client,
    amount: BigInt(deal.amount),
    dueDate: Number(deal.dueDate),
    submittedAt: Number(deal.submittedAt),
    disputedAt: Number(deal.disputedAt),
    freelancerBps: Number(deal.freelancerBps),
    terms: notes.terms,
    work: notes.work,
    reason: notes.reason,
    verdict: notes.verdict,
    clientProposal: proposal(clientProposal),
    freelancerProposal: proposal(freelancerProposal),
  };
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export function escrowActions(deal, viewer, nowS) {
  if (!viewer) return [];
  const { status } = deal;
  const isFreelancer = same(viewer, deal.freelancer);
  const isClient = !isFreelancer && deal.client !== zeroAddress && same(viewer, deal.client);
  const party = isFreelancer || isClient;
  const overdue = nowS > deal.dueDate;
  const reviewOver = nowS >= deal.submittedAt + REVIEW_WINDOW_S;
  const disputed = status === "Disputed";
  const otherProposal = isFreelancer ? deal.clientProposal : deal.freelancerProposal;
  const unsettled = status === "Funded" || status === "Submitted" || disputed;

  // Listed in the order the buttons appear.
  const allowed = {
    submit: status === "Funded" && isFreelancer && !overdue,
    release: unsettled && isClient,
    claim: status === "Submitted" && isFreelancer && reviewOver,
    refund: (unsettled && isFreelancer) || (status === "Funded" && overdue),
    dispute: status === "Submitted" && isClient && !reviewOver,
    propose: disputed && party,
    agree: disputed && party && otherProposal !== null,
    fallback: disputed && nowS >= deal.disputedAt + ARBITER_WINDOW_S,
  };
  return Object.keys(allowed).filter((action) => allowed[action]);
}

// Shown, and checked before any wallet prompt, when the client can't cover the deal. Null when they can.
// `reserve` is what the wallet keeps back for gas (Arc gas is paid in USDC).
export const needUsdc = (balance, amount, reserve = 0n) => {
  if (balance >= amount + reserve) return null;
  const fees = reserve > 0n ? ` (includes $${formatUsdc(reserve)} for network fees)` : "";
  return `You need $${formatUsdc(amount + reserve)} USDC${fees}. You have $${formatUsdc(balance)} on Arc.`;
};

export const nextFundStep = (allowance, amount) => (allowance >= amount ? "lock" : "approve");

export function escrowUrl({ net, id, origin = "", name = "" }) {
  return `${origin}/escrow?net=${net}&id=${id}${name ? `&n=${encodeURIComponent(name)}` : ""}`;
}

export function escrowFromUrl(searchParams) {
  const net = searchParams.get("net");
  const id = searchParams.get("id");
  return Object.hasOwn(NETWORKS, net) && ID.test(id) ? { net, id: Number(id) } : null;
}

// A checksummed address, or null. A wrong mixed-case checksum is a typo; all one case carries no checksum to check.
function toAddress(text) {
  const oneCase = /^0x([0-9a-f]{40}|[0-9A-F]{40})$/.test(text);
  if (!(oneCase || isAddress(text)) || text === zeroAddress) return null;
  return getAddress(text);
}

export function parseFreelancer(text, me) {
  const address = toAddress(text.trim());
  if (!address) return { ok: false, error: "Paste the freelancer's wallet address (0x…)." };
  if (me && same(me, address)) return { ok: false, error: "That's your own address. Use the freelancer's." };
  return { ok: true, address };
}

// The link a freelancer shares so a client can hire and pay them.
export function hireUrl({ address, name, origin = "" }) {
  return `${origin}/request?hire=${address}${name ? `&n=${encodeURIComponent(name)}` : ""}`;
}

export function hireFromUrl(searchParams) {
  const address = toAddress(searchParams.get("hire") ?? "");
  if (!address) return null;
  return { address, name: cleanName(searchParams.get("n") ?? "") };
}

// The id of the deal this wallet just created. One passkey transaction can carry other wallets' operations too, so
// only a DealCreated from our escrow contract with this wallet as the client counts.
export function dealIdFromLogs(logs, { escrow, client }) {
  const log = parseEventLogs({ abi: escrowAbi, eventName: "DealCreated", logs }).find(
    (l) => same(l.address, escrow) && same(l.args.client, client),
  );
  return log ? Number(log.args.id) : null;
}

// The freelancer's share rounds down and the client gets the rest, as in the contract.
export function splitAmounts(amount, bps) {
  const toFreelancer = (amount * BigInt(bps)) / BPS;
  return { toFreelancer, toClient: amount - toFreelancer };
}

const ENDINGS = { Released: "Paid", Refunded: "Refunded", Split: "Split", Cancelled: "Cancelled" };

// The contract keeps no time for paying in or settling, so only "Work sent" has one.
export function timeline(deal) {
  return [
    { key: "locked", label: "Paid into escrow", done: deal.client !== zeroAddress, at: null },
    { key: "work", label: "Work sent", done: deal.submittedAt > 0, at: deal.submittedAt || null },
    { key: "end", label: ENDINGS[deal.status] ?? "Paid", done: deal.status in ENDINGS, at: null },
  ];
}

export const dueDateToChain = (day) => Date.parse(`${day}T23:59:59Z`) / 1000;

// Last day the due-date picker offers. Counted in UTC, like dueDateToChain, so it stays within the contract's 365 days.
export const maxDueDay = (nowMs = Date.now()) => new Date(nowMs + 364 * 86_400_000).toISOString().slice(0, 10);

export const percent = (bps) => `${Number((bps / 100).toFixed(2))}%`;

// The arbiter screen reads the newest deals and keeps the disputed ones, oldest dispute first.
const SCAN_MAX = 200;
export const newestIds = (count) => Array.from({ length: Math.min(Number(count), SCAN_MAX) }, (_, i) => BigInt(count) - BigInt(i));
export const disputedQueue = (rows) => rows.filter((r) => r.deal.status === "Disputed").sort((a, b) => a.deal.disputedAt - b.deal.disputedAt);

// One read's results, paired with the ids they were read for. A deal that didn't load could be a disputed one, so
// the whole read fails and the screen keeps its last full list.
export function queueRows(ids, results) {
  return disputedQueue(
    ids.map((id, i) => {
      if (results[i]?.status !== "success") throw new Error(`Couldn't read escrow #${id}`);
      return { id: Number(id), deal: normalizeDeal(results[i].result) };
    }),
  );
}

// Shown when settling failed because someone else got there first. Null while the deal is still disputed.
export const settledNotice = (id, status) => (status === "Disputed" ? null : `Deal #${id} was already settled.`);

// Time until anyone may split a disputed deal 50/50, rounded down so it never promises more than there is.
export function fallbackLeft(disputedAt, nowS) {
  const left = disputedAt + ARBITER_WINDOW_S - nowS;
  if (left <= 0) return "50/50 is open now — anyone can split";
  for (const [size, unit] of [[86400, "day"], [3600, "hour"], [60, "minute"]]) {
    const n = Math.floor(left / size);
    if (n) return `${n} ${unit}${n === 1 ? "" : "s"} left`;
  }
  return "less than a minute left";
}
