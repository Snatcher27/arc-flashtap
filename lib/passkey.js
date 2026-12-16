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

export const routeRpc = (method) => (method === "eth_sendTransaction" ? "userop" : "provider");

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
