"use client";
import { useEffect } from "react";
import { ExternalLink } from "lucide-react";
import { formatUsdc } from "@/lib/money";
import { audioContext } from "@/lib/sound";
import Button from "./ui/Button";
import DrawCheck from "./ui/DrawCheck";
import Burst from "./ui/Burst";
import PaidCoin from "./PaidCoin";

function playSuccess() {
  try {
    const ac = audioContext();
    [880, 1320].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = ac.currentTime + i * 0.15;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch {}
  navigator.vibrate?.([60, 40, 60]);
}

export default function PaidOverlay({ request, payment, network, onNew }) {
  useEffect(playSuccess, []);
  const via = payment.kind === "gateway" ? `from ${network.sources[payment.sourceKey]?.name ?? "another chain"} via Circle Gateway` : "direct on Arc";
  return (
    <div className="ft-pop fixed inset-0 z-50 flex flex-col items-center justify-center bg-emerald-500 p-6 text-center text-black" role="status" aria-live="assertive">
      <span className="relative inline-flex"><PaidCoin /><DrawCheck size={96} /><Burst /></span>
      <p className="mt-4 text-2xl font-semibold">Paid</p>
      <p className="text-6xl font-bold tracking-tight">${formatUsdc(request.amount)}</p>
      {request.note && <p className="mt-2 text-lg">“{request.note}”</p>}
      <p className="mt-3 font-medium">{via}</p>
      <a href={`${network.explorer}/tx/${payment.txHash}`} target="_blank" rel="noreferrer"
        className="mt-4 inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4">
        View on explorer <ExternalLink size={16} />
      </a>
      <Button variant="secondary" className="mt-8 w-full max-w-xs" onClick={onNew}>New request</Button>
    </div>
  );
}
