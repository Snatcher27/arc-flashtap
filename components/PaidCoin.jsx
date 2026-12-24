"use client";
import { Component, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Check } from "lucide-react";
import { canRender3D, readDevice } from "@/lib/device";
import DrawCheck from "./ui/DrawCheck";

// three.js is a lazy chunk, fetched only when the paid screen opens on a capable device.
const PaidCoinScene = dynamic(() => import("./PaidCoinScene"), { ssr: false, loading: () => null });

const START = 1000; // ms after open: after the check has drawn, so shader compile never stutters it
const GIVE_UP = 4000; // ms after open: a coin that is not on screen by now is dropped, never swapped in late

class CoinBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// The paid mark. The big drawn check shows at once, exactly as before. On a capable device a 3D coin then loads in
// the background; once its first frame is on screen the big check fades out and a small check badge sits on the
// coin's lower right. Any failure (chunk, model, WebGL, context loss) or a coin later than GIVE_UP brings back the
// big check alone. Reduced motion, no WebGL, Save-Data and low-end devices only ever see the big check.
export default function PaidCoin({ size = 96 }) {
  // "off" -> "loading" (coin mounting, invisible) -> "live"; "off" again on failure or give-up.
  const [mode, setMode] = useState("off");

  useEffect(() => {
    const start = setTimeout(() => {
      if (canRender3D(readDevice())) setMode((m) => (m === "off" ? "loading" : m));
    }, START);
    const giveUp = setTimeout(() => setMode((m) => (m === "loading" ? "off" : m)), GIVE_UP);
    return () => {
      clearTimeout(start);
      clearTimeout(giveUp);
    };
  }, []);

  const onReady = useCallback(() => setMode((m) => (m === "loading" ? "live" : m)), []);
  const onFail = useCallback(() => setMode("off"), []);
  const live = mode === "live";

  return (
    <>
      {mode !== "off" && (
        <span aria-hidden data-paidcoin={mode} className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-40 w-40 -translate-x-1/2 -translate-y-1/2">
          <CoinBoundary onFail={onFail}>
            <PaidCoinScene onReady={onReady} onFail={onFail} />
          </CoinBoundary>
        </span>
      )}
      <span className={`inline-flex transition-opacity duration-300 ${live ? "opacity-0" : "opacity-100"}`}>
        <DrawCheck size={size} />
      </span>
      {/* Small filled check on the coin's lower-right rim, so the success mark stays while the coin shows. */}
      <span aria-hidden data-paidbadge
        className={`pointer-events-none absolute left-[calc(50%+22px)] top-[calc(50%+22px)] flex h-8 w-8 items-center justify-center rounded-full bg-black text-brand ring-2 ring-white transition duration-300 ${live ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}>
        <Check size={18} strokeWidth={3.5} />
      </span>
    </>
  );
}
