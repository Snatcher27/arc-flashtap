"use client";
import { Component, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { canRender3D, readDevice } from "@/lib/device";

// three.js is a lazy chunk, fetched only when the paid screen opens on a capable device.
const PaidCoinScene = dynamic(() => import("./PaidCoinScene"), { ssr: false, loading: () => null });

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

// Decoration only: a 3D coin behind the paid check mark. Renders nothing until the device check (after the
// overlay's first paint) passes, and nothing again if the chunk, the model or WebGL fails. The rest of the paid
// screen never waits on it.
export default function PaidCoin() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    // Wait for the overlay to paint first: readDevice opens a throwaway WebGL context.
    let timeout;
    const frame = requestAnimationFrame(() => {
      timeout = setTimeout(() => {
        if (canRender3D(readDevice())) setOn(true);
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, []);

  const onFail = useCallback(() => setOn(false), []);
  if (!on) return null;
  return (
    <span aria-hidden data-paidcoin className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-40 w-40 -translate-x-1/2 -translate-y-1/2">
      <CoinBoundary onFail={onFail}>
        <PaidCoinScene onFail={onFail} />
      </CoinBoundary>
    </span>
  );
}
