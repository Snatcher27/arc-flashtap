import { decodeFunctionResult, encodeAbiParameters, encodeEventTopics, encodeFunctionResult, zeroAddress } from "viem";
import { describe, expect, it } from "vitest";
import {
  ARBITER_WINDOW_S,
  dealIdFromLogs,
  needUsdc,
  REVIEW_WINDOW_S,
  STATUS,
  disputedQueue,
  dueDateToChain,
  escrowActions,
  escrowFromUrl,
  escrowUrl,
  fallbackLeft,
  hireFromUrl,
  hireUrl,
  maxDueDay,
  newestIds,
  nextFundStep,
  normalizeDeal,
  parseFreelancer,
  percent,
  queueRows,
  settledNotice,
  splitAmounts,
  statusLabel,
  timeline,
} from "./escrow";
import { escrowAbi } from "./escrowAbi";

const FREELANCER = "0x9336e3F0B913C4316Fc75918fDb88aA5e1fe49Dc";
const CLIENT = "0x990920169dfe938385d190f0a4e81838f822763e";
const STRANGER = "0x1111111111111111111111111111111111111111";

const DUE = 1_800_000_000;
const SENT = DUE - 100;
const DISPUTED = SENT + 50;

const deal = (status, over = {}) => ({
  status,
  freelancer: FREELANCER,
  client: status === "Open" || status === "Cancelled" ? zeroAddress : CLIENT,
  amount: 250_000_000n,
  dueDate: DUE,
  submittedAt: ["Submitted", "Disputed"].includes(status) ? SENT : 0,
  disputedAt: status === "Disputed" ? DISPUTED : 0,
  clientProposal: null,
  freelancerProposal: null,
  ...over,
});

// [freelancer, client, stranger]
const check = (d, nowS, [f, c, s]) => {
  expect(escrowActions(d, FREELANCER, nowS)).toEqual(f);
  expect(escrowActions(d, CLIENT, nowS)).toEqual(c);
  expect(escrowActions(d, STRANGER, nowS)).toEqual(s);
  expect(escrowActions(d, null, nowS)).toEqual([]);
};

describe("constants", () => {
  it("matches the contract", () => {
    expect(STATUS).toEqual(["None", "Open", "Funded", "Submitted", "Disputed", "Released", "Refunded", "Split", "Cancelled"]);
    expect(REVIEW_WINDOW_S).toBe(3 * 86400);
    expect(ARBITER_WINDOW_S).toBe(14 * 86400);
  });
});

describe("escrowActions", () => {
  it("offers nothing on an Open deal: the client creates and pays in one step", () => {
    check(deal("Open"), DUE, [[], [], []]);
    check(deal("Open"), DUE + 1, [[], [], []]);
  });
  it("Locked, before the due date", () => {
    check(deal("Funded"), DUE, [["submit", "refund"], ["release"], []]);
  });
  it("Locked, after the due date, no work", () => {
    check(deal("Funded"), DUE + 1, [["refund"], ["release", "refund"], ["refund"]]);
  });
  it("Work sent, review window open", () => {
    check(deal("Submitted"), SENT + REVIEW_WINDOW_S - 1, [["refund"], ["release", "dispute"], []]);
  });
  it("Work sent, review window over", () => {
    check(deal("Submitted"), SENT + REVIEW_WINDOW_S, [["claim", "refund"], ["release"], []]);
  });
  it("Problem raised, no proposals", () => {
    check(deal("Disputed"), DISPUTED, [["refund", "propose"], ["release", "propose"], []]);
  });
  it("offers agree only when the other side has proposed, including 0%", () => {
    check(deal("Disputed", { clientProposal: 0 }), DISPUTED, [["refund", "propose", "agree"], ["release", "propose"], []]);
    check(deal("Disputed", { freelancerProposal: 0 }), DISPUTED, [["refund", "propose"], ["release", "propose", "agree"], []]);
  });
  it("Problem raised, arbiter window over", () => {
    const d = deal("Disputed", { clientProposal: 1, freelancerProposal: 2 });
    check(d, DISPUTED + ARBITER_WINDOW_S - 1, [["refund", "propose", "agree"], ["release", "propose", "agree"], []]);
    check(d, DISPUTED + ARBITER_WINDOW_S, [
      ["refund", "propose", "agree", "fallback"],
      ["release", "propose", "agree", "fallback"],
      ["fallback"],
    ]);
  });
  it("offers nothing on settled, cancelled or missing deals, even with old proposals", () => {
    for (const status of ["None", "Released", "Refunded", "Split", "Cancelled"]) {
      check(deal(status, { clientProposal: 5000, freelancerProposal: 4000 }), DUE * 2, [[], [], []]);
    }
  });
  it("uses chain time, not the phone clock", () => {
    const d = deal("Submitted");
    expect(escrowActions(d, FREELANCER, SENT + REVIEW_WINDOW_S - 1)).not.toContain("claim");
    expect(escrowActions(d, FREELANCER, SENT + REVIEW_WINDOW_S)).toContain("claim");
  });
  it("compares addresses without case", () => {
    expect(escrowActions(deal("Funded"), CLIENT.toUpperCase().replace("0X", "0x"), DUE)).toEqual(["release"]);
    expect(escrowActions(deal("Funded"), FREELANCER.toLowerCase(), DUE)).toEqual(["submit", "refund"]);
  });
});

describe("normalizeDeal", () => {
  const notes = { terms: "Logo", work: "https://x.test", reason: "late", verdict: "" };
  const raw = {
    freelancer: FREELANCER,
    client: CLIENT,
    amount: 250_000_000n,
    dueDate: DUE,
    submittedAt: SENT,
    disputedAt: DISPUTED,
    freelancerBps: 0,
    status: 4,
  };
  it("flattens a decoded getDeal result and decodes proposals", () => {
    const data = encodeFunctionResult({ abi: escrowAbi, functionName: "getDeal", result: [raw, notes, 1, 0] });
    const out = normalizeDeal(decodeFunctionResult({ abi: escrowAbi, functionName: "getDeal", data }));
    expect(out).toEqual({
      ...notes,
      status: "Disputed",
      freelancer: FREELANCER,
      client: expect.any(String),
      amount: 250_000_000n,
      dueDate: DUE,
      submittedAt: SENT,
      disputedAt: DISPUTED,
      freelancerBps: 0,
      clientProposal: 0,
      freelancerProposal: null,
    });
    expect(out.client.toLowerCase()).toBe(CLIENT.toLowerCase());
  });
});

describe("nextFundStep", () => {
  it("approves below the amount, locks at or above it", () => {
    expect(nextFundStep(249_999_999n, 250_000_000n)).toBe("approve");
    expect(nextFundStep(250_000_000n, 250_000_000n)).toBe("lock");
    expect(nextFundStep(250_000_001n, 250_000_000n)).toBe("lock");
  });
});

describe("escrow links", () => {
  it("builds a relative or absolute link", () => {
    expect(escrowUrl({ net: "testnet", id: 12, name: "Anuj Studio" })).toBe("/escrow?net=testnet&id=12&n=Anuj%20Studio");
    expect(escrowUrl({ net: "testnet", id: 12n, origin: "https://flashtap.test", name: "" })).toBe(
      "https://flashtap.test/escrow?net=testnet&id=12",
    );
  });
  const from = (query) => escrowFromUrl(new URLSearchParams(query));
  it("reads a link back", () => {
    expect(from("net=testnet&id=12&n=A")).toEqual({ net: "testnet", id: 12 });
    expect(from("net=mainnet&id=9999999999")).toEqual({ net: "mainnet", id: 9999999999 });
  });
  it("rejects bad ids and networks", () => {
    for (const q of ["id=0", "id=-1", "id=1e3", "id=01", "id=12345678901", ""]) expect(from(`net=testnet&${q}`)).toBeNull();
    expect(from("id=1")).toBeNull();
    expect(from("net=devnet&id=1")).toBeNull();
    expect(from("net=toString&id=1")).toBeNull();
  });
});

describe("parseFreelancer", () => {
  const BAD = { ok: false, error: "Paste the freelancer's wallet address (0x…)." };
  const upper = (a) => `0x${a.slice(2).toUpperCase()}`;
  it("trims and checksums a pasted address", () => {
    const ok = { ok: true, address: FREELANCER };
    expect(parseFreelancer(`  ${FREELANCER.toLowerCase()} \n`, CLIENT)).toEqual(ok);
    expect(parseFreelancer(upper(FREELANCER), undefined)).toEqual(ok);
  });
  it("rejects anything that isn't a usable address", () => {
    const typo = FREELANCER.replace("F0B9", "f0B9");
    for (const text of ["", "0x123", "anuj.eth", typo, zeroAddress]) expect(parseFreelancer(text, CLIENT)).toEqual(BAD);
  });
  it("rejects your own address in any case", () => {
    expect(parseFreelancer(upper(FREELANCER), FREELANCER.toLowerCase())).toEqual({
      ok: false,
      error: "That's your own address. Use the freelancer's.",
    });
  });
});

describe("hire links", () => {
  const from = (query) => hireFromUrl(new URLSearchParams(query));
  const back = (url) => from(url.slice(url.indexOf("?")));
  it("builds a relative or absolute link", () => {
    expect(hireUrl({ address: FREELANCER, name: "Anuj Studio" })).toBe(`/request?hire=${FREELANCER}&n=Anuj%20Studio`);
    expect(hireUrl({ address: FREELANCER, name: "", origin: "https://flashtap.test" })).toBe(
      `https://flashtap.test/request?hire=${FREELANCER}`,
    );
  });
  it("reads a link back", () => {
    const name = "Anuj & Co #1 ✨";
    expect(back(hireUrl({ address: FREELANCER, name }))).toEqual({ address: FREELANCER, name });
    expect(from(`hire=${FREELANCER.toLowerCase()}`)).toEqual({ address: FREELANCER, name: "" });
  });
  it("trims the name and cuts it to 40 characters without splitting one", () => {
    expect(from(`hire=${FREELANCER}&n=${"a".repeat(60)}`).name).toBe("a".repeat(40));
    expect(from(`hire=${FREELANCER}&n=%20%20Anuj%20`).name).toBe("Anuj");
    expect(back(hireUrl({ address: FREELANCER, name: "✨🎨".repeat(30) })).name).toBe("✨🎨".repeat(20));
  });
  it("cleans control characters out of the name", () => {
    expect(from(`hire=${FREELANCER}&n=Anuj%0AStudio%00%20%20Co`).name).toBe("Anuj Studio Co");
    expect(from(`hire=${FREELANCER}&n=%00%0A`).name).toBe("");
  });
  it("rejects a missing, malformed or zero hire", () => {
    for (const q of ["", "n=Anuj", "hire=", "hire=0x123", "hire=anuj", `hire=${zeroAddress}`]) expect(from(q)).toBeNull();
  });
});

describe("splitAmounts", () => {
  it("rounds the freelancer's share down and gives the client the rest", () => {
    expect(splitAmounts(250_000_000n, 3333)).toEqual({ toFreelancer: 83_325_000n, toClient: 166_675_000n });
    expect(splitAmounts(3n, 5000)).toEqual({ toFreelancer: 1n, toClient: 2n });
  });
});

describe("timeline", () => {
  const view = (d) => timeline(d).map((s) => [s.label, s.done, s.at]);
  it("starts at paid: a new deal has no unpaid step", () => {
    expect(view(deal("Funded"))).toEqual([["Paid into escrow", true, null], ["Work sent", false, null], ["Paid", false, null]]);
  });
  it("follows the deal", () => {
    expect(view(deal("Open"))).toEqual([["Paid into escrow", false, null], ["Work sent", false, null], ["Paid", false, null]]);
    expect(view(deal("Funded"))).toEqual([["Paid into escrow", true, null], ["Work sent", false, null], ["Paid", false, null]]);
    expect(view(deal("Disputed"))).toEqual([["Paid into escrow", true, null], ["Work sent", true, SENT], ["Paid", false, null]]);
  });
  it("names the final step after how it ended", () => {
    expect(view(deal("Released"))).toEqual([["Paid into escrow", true, null], ["Work sent", false, null], ["Paid", true, null]]);
    expect(view(deal("Refunded"))[2]).toEqual(["Refunded", true, null]);
    expect(view(deal("Split", { submittedAt: SENT }))).toEqual([["Paid into escrow", true, null], ["Work sent", true, SENT], ["Split", true, null]]);
    expect(view(deal("Cancelled"))).toEqual([["Paid into escrow", false, null], ["Work sent", false, null], ["Cancelled", true, null]]);
  });
  it("has stable keys", () => {
    expect(timeline(deal("Open")).map((s) => s.key)).toEqual(["locked", "work", "end"]);
  });
});

describe("dueDateToChain", () => {
  it("is the last second of that day in UTC", () => {
    expect(dueDateToChain("2027-01-05")).toBe(Date.UTC(2027, 0, 5, 23, 59, 59) / 1000);
  });
});

describe("statusLabel", () => {
  it("names every status in plain words", () => {
    expect(STATUS.slice(1).map(statusLabel)).toEqual([
      "Waiting for payment",
      "Paid into escrow",
      "Work sent",
      "Problem raised",
      "Paid out",
      "Refunded",
      "Split",
      "Cancelled",
    ]);
  });
});

describe("maxDueDay", () => {
  it("is 364 days after today's UTC date", () => {
    expect(maxDueDay(Date.parse("2026-12-24T12:00:00Z"))).toBe("2027-12-23");
  });

  it("stays within the contract's 365 days even just after UTC midnight", () => {
    const now = Date.parse("2026-12-24T00:00:00Z");
    expect(dueDateToChain(maxDueDay(now))).toBeLessThanOrEqual(now / 1000 + 365 * 86400);
  });
});

describe("percent", () => {
  it("shows basis points as a short percentage", () => {
    expect(percent(5000)).toBe("50%");
    expect(percent(3750)).toBe("37.5%");
    expect(percent(1)).toBe("0.01%");
    expect(percent(10000)).toBe("100%");
  });
});

describe("newestIds", () => {
  it("lists deal ids newest first, at most 200", () => {
    expect(newestIds(0n)).toEqual([]);
    expect(newestIds(3n)).toEqual([3n, 2n, 1n]);
    const many = newestIds(250n);
    expect(many).toHaveLength(200);
    expect([many[0], many.at(-1)]).toEqual([250n, 51n]);
  });
});

describe("disputedQueue", () => {
  it("keeps only disputed deals, oldest dispute first", () => {
    const rows = [
      { id: 4, deal: deal("Disputed", { disputedAt: DISPUTED + 10 }) },
      { id: 3, deal: deal("Submitted") },
      { id: 2, deal: deal("Disputed", { disputedAt: DISPUTED }) },
      { id: 1, deal: deal("Split") },
    ];
    expect(disputedQueue(rows).map((r) => r.id)).toEqual([2, 4]);
  });
});

describe("fallbackLeft", () => {
  const opens = DISPUTED + ARBITER_WINDOW_S;
  it("counts whole days, then hours, then minutes, rounding down", () => {
    expect(fallbackLeft(DISPUTED, DISPUTED)).toBe("14 days left");
    expect(fallbackLeft(DISPUTED, opens - 9 * 86400 - 5)).toBe("9 days left");
    expect(fallbackLeft(DISPUTED, opens - 86400)).toBe("1 day left");
    expect(fallbackLeft(DISPUTED, opens - 86399)).toBe("23 hours left");
    expect(fallbackLeft(DISPUTED, opens - 3600)).toBe("1 hour left");
    expect(fallbackLeft(DISPUTED, opens - 3599)).toBe("59 minutes left");
    expect(fallbackLeft(DISPUTED, opens - 1)).toBe("less than a minute left");
  });
  it("says so once anyone can split", () => {
    expect(fallbackLeft(DISPUTED, opens)).toBe("50/50 is open now — anyone can split");
    expect(fallbackLeft(DISPUTED, opens + 999)).toBe("50/50 is open now — anyone can split");
  });
});

describe("queueRows", () => {
  const raw = (status, disputedAt) => [
    { status: STATUS.indexOf(status), freelancer: FREELANCER, client: CLIENT, amount: 1n, dueDate: DUE, submittedAt: SENT, disputedAt, freelancerBps: 0 },
    { terms: `deal at ${disputedAt}`, work: "", reason: "", verdict: "" }, 0, 0,
  ];
  const ok = (result) => ({ status: "success", result });
  it("keeps each result with the id it was read for, disputed only, oldest first", () => {
    const rows = queueRows([9n, 8n, 7n], [ok(raw("Disputed", DISPUTED + 5)), ok(raw("Funded", 0)), ok(raw("Disputed", DISPUTED))]);
    expect(rows.map((r) => [r.id, r.deal.terms])).toEqual([[7, `deal at ${DISPUTED}`], [9, `deal at ${DISPUTED + 5}`]]);
  });
  it("fails as a whole if any deal didn't load, so the last full list is kept", () => {
    expect(() => queueRows([2n, 1n], [ok(raw("Disputed", DISPUTED)), { status: "failure", error: new Error("x") }])).toThrow();
  });
});

describe("settledNotice", () => {
  it("speaks up only when the deal is no longer disputed", () => {
    expect(settledNotice(4, "Split")).toBe("Deal #4 was already settled.");
    expect(settledNotice(4, "Released")).toBe("Deal #4 was already settled.");
    expect(settledNotice(4, "Disputed")).toBeNull();
  });
});

describe("dealIdFromLogs", () => {
  const ESCROW = "0x2222222222222222222222222222222222222222";
  const created = (id, client, address = ESCROW) => ({
    address,
    topics: encodeEventTopics({ abi: escrowAbi, eventName: "DealCreated", args: { id: BigInt(id), client, freelancer: FREELANCER } }),
    data: encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "string" }], [5_000_000n, BigInt(DUE), "Logo"]),
  });
  const read = (logs) => dealIdFromLogs(logs, { escrow: ESCROW.toUpperCase().replace("0X", "0x"), client: CLIENT.toUpperCase().replace("0X", "0x") });
  it("takes our own deal from our escrow contract", () => {
    expect(read([created(7, STRANGER), created(8, CLIENT, STRANGER), created(9, CLIENT)])).toBe(9);
  });
  it("is null when no deal of ours was created", () => {
    expect(read([])).toBeNull();
    expect(read([created(7, STRANGER), created(8, CLIENT, STRANGER)])).toBeNull();
  });
});

describe("needUsdc", () => {
  it("says how much is needed when the balance is short", () => {
    expect(needUsdc(10_000_000n, 25_000_000n)).toBe("You need $25.00 USDC. You have $10.00 on Arc.");
    expect(needUsdc(0n, 1n)).toBe("You need $0.000001 USDC. You have $0.00 on Arc.");
  });
  it("is null when the balance covers it", () => {
    expect(needUsdc(25_000_000n, 25_000_000n)).toBeNull();
    expect(needUsdc(26_000_000n, 25_000_000n)).toBeNull();
  });
  it("asks for the gas reserve on top, and says so", () => {
    expect(needUsdc(25_000_000n, 25_000_000n, 10_000n)).toBe(
      "You need $25.01 USDC (includes $0.01 for network fees). You have $25.00 on Arc.",
    );
    expect(needUsdc(25_010_000n, 25_000_000n, 10_000n)).toBeNull();
  });
});
