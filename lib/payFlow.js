import { mergeHeard } from "./heard";
import { NETWORKS } from "./chains";

// source: where req came from ("link" | "qr" | "chirp"); only a shared link gets the already-paid check.
export const initialPay = { step: "idle", heard: [], req: null, source: null, path: null, error: null, txHash: null, settledMs: null };

const BUSY = ["switching", "signing", "attesting", "minting"];
const CANCELLED = {
  switching: "Network switch cancelled",
  signing: "Signature cancelled",
  attesting: "Cancelled",
  minting: "Transaction cancelled",
};
const NEXT = { gateway: { switching: "signing", signing: "attesting", attesting: "minting" }, direct: { switching: "minting" } };

function advance(s, from) {
  const to = NEXT[s.path]?.[from];
  return s.step === from && to ? { ...s, step: to } : s;
}

export function payReducer(s, e) {
  switch (e.type) {
    case "LISTEN":
      return { ...s, step: "listening", error: null };
    case "HEARD": {
      const heard = mergeHeard(s.heard, e.req);
      return { ...s, heard, step: s.step === "listening" ? "choosing" : s.step };
    }
    case "PICK": {
      const req = s.heard.find((r) => r.id === e.id);
      return req ? { ...s, req, source: "chirp", step: "confirm", error: null } : s;
    }
    case "OPEN":
      return { ...s, req: e.req, source: e.source ?? null, step: "confirm", error: null };
    case "CONFIRM":
      if (s.step !== "confirm" || !s.req) return s;
      if (s.req.network !== e.network)
        return { ...s, error: `This request is for ${NETWORKS[s.req.network].label}. Switch network to pay it.` };
      return { ...s, step: "switching", path: e.path, error: null };
    case "GAS_LOW":
      return s.step === "switching" || s.step === "confirm" ? { ...s, step: "confirm", error: "Need ~0.01 USDC on Arc for gas" } : s;
    case "SWITCHED":
      return advance(s, "switching");
    case "SIGNED":
      return advance(s, "signing");
    case "ATTESTED":
      return advance(s, "attesting");
    case "MINTED":
      return s.step === "minting" ? { ...s, step: "done", txHash: e.txHash, settledMs: e.settledMs } : s;
    case "REJECTED":
      return BUSY.includes(s.step) ? { ...s, step: "confirm", error: e.passkey ? "Passkey cancelled" : CANCELLED[s.step] } : s;
    case "FAILED":
      return BUSY.includes(s.step) ? { ...s, step: "confirm", error: e.message || "Payment failed" } : s;
    case "BACK":
      return { ...s, step: s.heard.length ? "choosing" : "idle", req: null, error: null };
    case "RESET":
      return initialPay;
    default:
      return s;
  }
}

export function isUserRejection(e) {
  for (let err = e; err; err = err.cause) {
    if (err.code === 4001 || err.name === "UserRejectedRequestError" || err.name === "NotAllowedError") return true;
    if (/user (rejected|denied|cancel)/i.test(err.message ?? "")) return true;
  }
  return false;
}
