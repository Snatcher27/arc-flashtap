"use client";
import { useRef, useState } from "react";
import { chirp, startListening } from "@/lib/sound";
import { decodeRequest, encodeRequest, newRequestId } from "@/lib/payload";
import { formatUsdc } from "@/lib/money";

const sample = () => ({
  network: "testnet",
  to: "0x52908400098527886E0F7030069857D2E4169EE7",
  amount: 5_000000n,
  id: newRequestId(),
  note: "Chai",
});

export default function SoundLab() {
  const [ultrasonic, setUltrasonic] = useState(false);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState("");
  const stopRef = useRef(null);
  const add = (line) => setLog((l) => [`${new Date().toLocaleTimeString()} ${line}`, ...l].slice(0, 20));

  async function onChirp() {
    setBusy("chirping");
    const req = sample();
    const t0 = performance.now();
    try {
      await chirp(encodeRequest(req), { ultrasonic });
      add(`sent ${req.id} in ${((performance.now() - t0) / 1000).toFixed(1)}s`);
    } catch (e) {
      add(`chirp error: ${e.message}`);
    }
    setBusy("");
  }

  async function onListen() {
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
      setBusy("");
      return;
    }
    try {
      stopRef.current = await startListening((bytes) => {
        const r = decodeRequest(bytes);
        add(r ? `heard ${r.id}: ${formatUsdc(r.amount)} USDC → ${r.to.slice(0, 8)}… "${r.note}" (${r.network})` : `heard ${bytes.length} bytes (not a request)`);
      });
      setBusy("listening");
    } catch (e) {
      add(`mic error: ${e.message}`);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-black p-6 text-white">
      <h1 className="text-2xl font-bold">Sound lab</h1>
      <p className="mt-1 text-sm text-zinc-400">Phone A: Chirp. Phone B: Listen. Temporary test page.</p>
      <label className="mt-6 flex items-center gap-3 text-sm">
        <input type="checkbox" checked={ultrasonic} onChange={(e) => setUltrasonic(e.target.checked)} /> Ultrasonic
      </label>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button onClick={onChirp} disabled={busy === "chirping"} className="rounded-2xl bg-yellow-400 p-4 font-semibold text-black disabled:opacity-50">
          {busy === "chirping" ? "Chirping…" : "Chirp sample"}
        </button>
        <button onClick={onListen} className="rounded-2xl border border-zinc-700 p-4 font-semibold">
          {busy === "listening" ? "Stop" : "Listen"}
        </button>
      </div>
      <ul className="mt-6 space-y-2 font-mono text-xs text-zinc-300">
        {log.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </main>
  );
}
