import { decodeErrorResult } from "viem";
import { escrowAbi } from "./escrowAbi";
import { errorReason } from "./errorReason";

// Plain words for the contract's errors. A deadline revert (chain time moved past an edge) gets its own line per action.
const CREATE_RULES = "That doesn't fit the rules: brief 1–280 bytes, due date within 364 days.";
const BY_ACTION = {
  TooLate: {
    create: CREATE_RULES,
    fund: "The due date has passed, so this invoice can't be paid now.",
    submit: "The due date has passed, so work can't be sent now. The client can take a refund.",
    dispute: "The 3-day review window is over, so a problem can't be raised now. The freelancer can claim the payment.",
  },
  TooEarly: {
    claim: "The client's 3-day review window isn't over yet. Try again after it ends.",
    refund: "Only the freelancer can refund before the due date has passed.",
    fallback: "The arbiter still has time: a 50/50 split opens 14 days after the problem was raised.",
  },
  InvalidParams: { create: CREATE_RULES },
};
const GENERAL = {
  TooLate: "Too late: the deadline for this has passed.",
  TooEarly: "Too early: this isn't open yet.",
  WrongStatus: "This deal has changed since the page loaded. Check it again.",
  NotAllowed: "This wallet can't do that on this deal.",
  InvalidParams: "That doesn't fit the rules: text must be 1–500 bytes, and a split 0–100%.",
};

function errorName(e) {
  for (let err = e; err; err = err.cause) {
    if (err.data?.errorName) return err.data.errorName;
    if (typeof err.data === "string" && err.data.length >= 10) {
      try {
        return decodeErrorResult({ abi: escrowAbi, data: err.data }).errorName;
      } catch {
        // not one of ours
      }
    }
  }
  return null;
}

// The wallet layers word their own failures for payments ("Payment reverted", "…Check Activity before paying
// again"). On the escrow page say what happened to the deal instead.
// A create has no deal page to refresh yet. Only a revert proves the money stayed put; an unconfirmed one may still land.
const WALLET = [
  [/^(Payment|Transaction) reverted$/, "The transaction failed on Arc. Nothing was moved.", "The transaction failed on Arc. No USDC was locked."],
  [/^Payment not confirmed/, "Not confirmed yet. Refresh the deal before trying again.", "Not confirmed yet. Check your Escrow list before trying again."],
];

function walletText(e, action) {
  for (let err = e; err; err = err.cause) {
    const hit = WALLET.find(([re]) => re.test(err.message ?? ""));
    if (hit) return action === "create" ? hit[2] : hit[1];
  }
  return null;
}

export function escrowError(e, action) {
  const name = errorName(e);
  return BY_ACTION[name]?.[action] ?? GENERAL[name] ?? walletText(e, action) ?? errorReason(e);
}
