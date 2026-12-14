import { formatUnits } from "viem";
import { USDC_DECIMALS } from "./chains";

// Bridge Kit chain identifiers (from @circle-fin/bridge-kit/chains). Destination is always Arc.
export const BRIDGE_ROUTES = {
  testnet: {
    to: "Arc_Testnet",
    from: [
      { id: "Ethereum_Sepolia", name: "Ethereum Sepolia", chainId: 11155111 },
      { id: "Base_Sepolia", name: "Base Sepolia", chainId: 84532 },
      { id: "Avalanche_Fuji", name: "Avalanche Fuji", chainId: 43113 },
    ],
  },
  mainnet: {
    to: "Arc",
    from: [
      { id: "Ethereum", name: "Ethereum", chainId: 1 },
      { id: "Base", name: "Base", chainId: 8453 },
    ],
  },
};

export const bridgeAmount = (value) => formatUnits(value, USDC_DECIMALS);

// Circle's forwarder mints on Arc for us and takes its relay fee (~0.02 USDC) from the bridged amount.
export const MIN_BRIDGE = 100000n;
export const bridgeAmountError = (value) =>
  value < MIN_BRIDGE ? "Bridge at least 0.10 USDC (Circle's relay fee is a few cents)" : null;

export const initialBridgeSteps = [
  { key: "approve", label: "Approve USDC", state: "todo" },
  { key: "burn", label: "Burn on source chain", state: "todo" },
  { key: "fetchAttestation", label: "Circle attests (CCTP)", state: "todo" },
  { key: "mint", label: "Circle mints on Arc", state: "todo" },
];

const KEY_FOR = { approve: "approve", burn: "burn", fetchAttestation: "fetchAttestation", reAttest: "fetchAttestation", mint: "mint" };

// Bridge Kit dispatches one event per finished step: { method, values: { state, txHash, errorMessage } }.
export function bridgeStepsReducer(steps, e) {
  if (e.type === "START") return initialBridgeSteps.map((s, i) => ({ ...s, state: i === 0 ? "active" : "todo" }));
  if (e.type === "RESET") return initialBridgeSteps;
  if (e.type === "FAIL") return steps.map((s) => (s.state === "active" ? { ...s, state: "error" } : s));
  if (e.type !== "STEP") return steps;
  const i = steps.findIndex((s) => s.key === KEY_FOR[e.method]);
  if (i < 0) return steps;
  const ok = e.values?.state === "success" || e.values?.state === "noop";
  return steps.map((s, j) => {
    if (j === i) return { ...s, state: ok ? "done" : e.values?.state === "error" ? "error" : "active", txHash: e.values?.txHash ?? s.txHash };
    if (j === i + 1 && ok && s.state === "todo") return { ...s, state: "active" };
    return s;
  });
}
