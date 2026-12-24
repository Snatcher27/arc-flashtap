import { createConnector } from "wagmi";
import { createPublicClient, http, numberToHex } from "viem";
import { arcTestnet } from "./chains";
import { ARC_TESTNET_PATH, CLIENT_URL, PASSKEY_KEY, passkeyUsername, restoreCredential, routeRpc, serializeCredential, sponsorshipRefused, waitUserOp } from "./passkey";

const SIGN_METHODS = new Set(["personal_sign", "eth_sign", "eth_signTypedData_v4"]);
const clientKey = () => process.env.NEXT_PUBLIC_CIRCLE_CLIENT_KEY;
const toCall = ({ to, data, value }) => ({ to, data: data ?? "0x", value: value ? BigInt(value) : 0n });

// A wagmi connector for a Circle Modular Wallet (passkey smart account) on Arc Testnet.
// Sends become sponsored user operations; signatures go through Circle's EIP-1193 provider; reads use the public RPC.
export function passkeyConnector() {
  let session = null;

  async function open(credential) {
    const sdk = await import("@circle-fin/modular-wallets-core");
    const { createBundlerClient, toWebAuthnAccount } = await import("viem/account-abstraction");
    const transport = sdk.toModularTransport(`${CLIENT_URL}${ARC_TESTNET_PATH}`, clientKey());
    const client = createPublicClient({ chain: arcTestnet, transport });
    const account = await sdk.toCircleSmartAccount({ client, owner: toWebAuthnAccount({ credential }) });
    const bundler = createBundlerClient({ account, chain: arcTestnet, transport });
    const read = createPublicClient({ chain: arcTestnet, transport: http() });
    session = { account, bundler, read, signer: new sdk.EIP1193Provider(bundler, read) };
    return session;
  }

  async function ensure() {
    if (session) return session;
    const credential = restoreCredential(localStorage.getItem(PASSKEY_KEY));
    if (!credential) throw new Error("Passkey wallet is not connected");
    return open(credential);
  }

  async function sendUserOp(s, calls) {
    let hash;
    try {
      hash = await s.bundler.sendUserOperation({ calls, paymaster: true });
    } catch (e) {
      if (!sponsorshipRefused(e)) throw e;
      // Gas on Arc is paid in USDC, which the wallet holds: pay it (~$0.01) instead of failing the payment.
      console.warn("Circle did not sponsor gas; the wallet pays it", e);
      hash = await s.bundler.sendUserOperation({ calls });
    }
    return waitUserOp(s.bundler, hash);
  }

  const provider = {
    async request({ method, params }) {
      const s = await ensure();
      if (method === "eth_accounts" || method === "eth_requestAccounts") return [s.account.address];
      if (method === "eth_chainId") return numberToHex(arcTestnet.id);
      if (routeRpc(method) === "userop") {
        // eth_sendTransaction carries one tx; flashtap_sendCalls carries a list that goes in one user operation.
        const txs = method === "flashtap_sendCalls" ? params[0] : [params[0]];
        return sendUserOp(s, txs.map(toCall));
      }
      if (SIGN_METHODS.has(method)) {
        const res = await s.signer.request({ jsonrpc: "2.0", id: 1, method, params });
        if (res?.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
        return res.result;
      }
      return s.read.request({ method, params });
    },
    on() {},
    removeListener() {},
  };

  return createConnector((config) => ({
    id: "circlePasskey",
    name: "Passkey",
    type: "circlePasskey",
    async connect({ mode = "login", username, isReconnecting } = {}) {
      let credential = restoreCredential(localStorage.getItem(PASSKEY_KEY));
      if (!isReconnecting || !credential) {
        const sdk = await import("@circle-fin/modular-wallets-core");
        const passkeyTransport = sdk.toPasskeyTransport(CLIENT_URL, clientKey());
        const made = await sdk.toWebAuthnCredential({
          transport: passkeyTransport,
          mode: mode === "register" ? sdk.WebAuthnMode.Register : sdk.WebAuthnMode.Login,
          ...(mode === "register" ? { username: passkeyUsername(username, crypto.randomUUID().slice(0, 6)) } : {}),
        });
        credential = { id: made.id, publicKey: made.publicKey };
        localStorage.setItem(PASSKEY_KEY, serializeCredential(credential));
        session = null;
      }
      const s = await open(credential);
      return { accounts: [s.account.address], chainId: arcTestnet.id };
    },
    async disconnect() {
      localStorage.removeItem(PASSKEY_KEY);
      session = null;
    },
    async getAccounts() {
      return [(await ensure()).account.address];
    },
    async getChainId() {
      return arcTestnet.id;
    },
    async getProvider() {
      return provider;
    },
    async isAuthorized() {
      return typeof localStorage !== "undefined" && !!restoreCredential(localStorage.getItem(PASSKEY_KEY));
    },
    async switchChain({ chainId }) {
      if (chainId !== arcTestnet.id) throw new Error("Passkey wallets work on Arc Testnet only");
      return arcTestnet;
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {
      config.emitter.emit("disconnect");
    },
  }));
}
