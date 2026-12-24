import { shortAddress } from "@/lib/format";
import { formatUsdc } from "@/lib/money";
import { percent, splitAmounts } from "@/lib/escrow";

// Chain times are seconds. The due date is the end of a UTC day, so show it as that day.
export const dueText = (s) => new Date(s * 1000).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" });
export const timeText = (s) => new Date(s * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export const nameOf = (name, address) => name || shortAddress(address);

// "60% to Anuj Studio ($15), 40% back to the client ($10)"
export function splitText(amount, bps, freelancerName) {
  const { toFreelancer, toClient } = splitAmounts(amount, bps);
  return `${percent(bps)} to ${freelancerName} ($${formatUsdc(toFreelancer)}), ${percent(10_000 - bps)} back to the client ($${formatUsdc(toClient)})`;
}
