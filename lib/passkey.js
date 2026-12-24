// Pure helpers for Circle Modular Wallets (passkey smart accounts). No SDK import here.
export const PASSKEY_KEY = "flashtap:passkey";
export const PASSKEY_ACK_KEY = "flashtap:passkey:ack";
export const CLIENT_URL = "https://modular-sdk.circle.com/v1/rpc/w3s/buidl";
export const ARC_TESTNET_PATH = "/arcTestnet";

export function passkeyAvailable(networkId, clientKey) {
  if (networkId !== "testnet") return { ok: false, reason: "Not available on Mainnet yet" };
  if (!clientKey) return { ok: false, reason: "Passkey wallets are not set up" };
  return { ok: true };
}

export const serializeCredential = ({ id, publicKey }) => JSON.stringify({ id, publicKey });

export function restoreCredential(json) {
  try {
    const c = JSON.parse(json);
    if (typeof c?.id !== "string" || typeof c?.publicKey !== "string" || !c.id || !c.publicKey) return null;
    return { id: c.id, publicKey: c.publicKey };
  } catch {
    return null;
  }
}

// Passkey wallets live on Arc only and sponsored sends are plain calls, so cross-chain flows are off.
export function passkeyCapabilities(isPasskey) {
  return { gatewayPay: !isPasskey, deposit: !isPasskey, bridge: !isPasskey, directPay: true };
}

export const routeRpc = (method) => (method === "eth_sendTransaction" || method === "flashtap_sendCalls" ? "userop" : "provider");

// Circle's paymaster refused to pay the gas ("Paymaster RPC sponsorship is not enabled for this account."). It says so
// while the user operation is being prepared, before anything is sent, so the payment can safely be retried unsponsored.
export function sponsorshipRefused(e) {
  for (let err = e; err; err = err.cause)
    for (const t of [err.details, err.shortMessage, err.message]) if (typeof t === "string" && /sponsorship is not enabled/i.test(t)) return true;
  return false;
}

// viem hides Circle's message behind "An unknown RPC error occurred."; dig it out of details/cause.
export function passkeyErrorMessage(e) {
  const generic = /unknown rpc error/i;
  let text = null;
  for (let err = e; err && !text; err = err.cause) {
    for (const t of [err.details, err.shortMessage, err.message]) {
      if (typeof t === "string" && t && !generic.test(t)) {
        text = t;
        break;
      }
    }
  }
  text = text || "Could not open your passkey wallet";
  if (/invalid credentials/i.test(text))
    return `Circle rejected this app's client key. Check the key and its allowed domain in Circle Console. (${text})`;
  return text;
}

// Circle usernames: 5–50 chars of [A-Za-z0-9_@.:+-]. A random suffix keeps two "Anuj" wallets apart.
export function passkeyUsername(input, suffix) {
  const base = (input ?? "")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^A-Za-z0-9_@.:+-]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const tail = `_${suffix}`;
  return `${(base || "flashtap").slice(0, 50 - tail.length)}${tail}`;
}

// A user operation can be included while its inner call reverted: only `success` means the payment happened.
export function userOpTxHash({ success, receipt }) {
  if (!success) throw new Error("Payment reverted");
  return receipt.transactionHash;
}

export function passkeyBlocked(isPasskey, networkId) {
  return isPasskey && networkId !== "testnet" ? "Passkey wallets work on Arc Testnet only. Switch to Testnet to use this wallet." : null;
}

const USEROP_TIMEOUT_MS = 120_000;
// Wait for a sponsored user operation, but never forever: a stuck bundler must not leave a spinner running.
export async function waitUserOp(bundler, hash) {
  try {
    return userOpTxHash(await bundler.waitForUserOperationReceipt({ hash, timeout: USEROP_TIMEOUT_MS }));
  } catch (e) {
    if (e?.name === "WaitForUserOperationReceiptTimeoutError") throw new Error("Payment not confirmed after 2 minutes. Check Activity before paying again.");
    throw e;
  }
}
