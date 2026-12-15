"use client";
import { useState, useSyncExternalStore } from "react";
import { useAccount, useConnect } from "wagmi";
import { Fingerprint, ShieldAlert } from "lucide-react";
import { PASSKEY_ACK_KEY, passkeyAvailable } from "@/lib/passkey";
import { isUserRejection } from "@/lib/payFlow";
import { useNetwork } from "@/lib/network";
import Button from "./ui/Button";
import Card from "./ui/Card";

const ACK_EVENT = "flashtap:passkey-ack";
const subscribeAck = (cb) => {
  window.addEventListener(ACK_EVENT, cb);
  return () => window.removeEventListener(ACK_EVENT, cb);
};

// Create or log in to a Circle passkey wallet; once connected, shows the one-time recovery warning.
export default function PasskeyCard() {
  const { isConnected, connector } = useAccount();
  const { connectors, connectAsync } = useConnect();
  const { network } = useNetwork();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const acked = useSyncExternalStore(subscribeAck, () => localStorage.getItem(PASSKEY_ACK_KEY) === "1", () => true);

  if (isConnected) {
    if (connector?.id !== "circlePasskey" || acked) return null;
    return (
      <Card className="border-amber-400/40">
        <div className="flex gap-3">
          <ShieldAlert className="shrink-0 text-amber-300" size={22} />
          <p className="text-sm text-zinc-200">
            Your wallet is tied to this device&apos;s passkey (synced by iCloud/Google if enabled). Lose the passkey = lose the wallet. Keep small amounts.
          </p>
        </div>
        <Button variant="ghost" className="mt-3 w-full" onClick={() => { localStorage.setItem(PASSKEY_ACK_KEY, "1"); window.dispatchEvent(new Event(ACK_EVENT)); }}>
          Got it
        </Button>
      </Card>
    );
  }

  const available = passkeyAvailable(network.id, process.env.NEXT_PUBLIC_CIRCLE_CLIENT_KEY);
  const passkey = connectors.find((c) => c.id === "circlePasskey");

  async function go(mode) {
    setBusy(mode);
    setError(null);
    try {
      await connectAsync({ connector: passkey, mode, username: username.trim() });
    } catch (e) {
      setError(isUserRejection(e) ? "Passkey cancelled" : e?.shortMessage || e?.message || "Could not open your passkey wallet");
    }
    setBusy(null);
  }

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Fingerprint className="text-accent" size={22} />
        <h2 className="text-lg font-semibold">New to crypto?</h2>
      </div>
      <p className="mt-1 text-sm text-zinc-400">Create a wallet with your fingerprint or face. No app, no seed phrase, no gas fees on Arc.</p>
      {available.ok ? (
        <>
          <label className="mt-4 block text-sm text-zinc-400" htmlFor="pk-name">Wallet name</label>
          <input id="pk-name" value={username} maxLength={20} onChange={(e) => setUsername(e.target.value)} placeholder="FlashTap user"
            className="mt-1 min-h-11 w-full rounded-2xl border border-line bg-black/30 px-4 text-white outline-none focus:border-accent" />
          <Button className="mt-3 w-full" disabled={!!busy || !passkey} onClick={() => go("register")}>
            {busy === "register" ? "Waiting for passkey…" : "Create wallet with passkey"}
          </Button>
          <Button variant="ghost" className="mt-2 w-full" disabled={!!busy || !passkey} onClick={() => go("login")}>
            {busy === "login" ? "Waiting for passkey…" : "Log in with passkey"}
          </Button>
        </>
      ) : (
        <p className="mt-3 text-sm text-zinc-500">{available.reason}</p>
      )}
      {error && <p className="mt-3 text-sm text-red-400" role="alert">{error}</p>}
    </Card>
  );
}
