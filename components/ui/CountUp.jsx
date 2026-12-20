"use client";
import { useEffect, useRef, useState } from "react";
import { countUpValue } from "@/lib/motion";

const DURATION = 600;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// Animates a bigint from its last shown value to `value`. State only changes inside rAF callbacks.
export default function CountUp({ value, format }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);

  useEffect(() => {
    const from = last.current;
    if (from === value) return;
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = reducedMotion() ? 1 : (now - start) / DURATION;
      const v = countUpValue(from, value, t);
      last.current = v;
      setShown(v);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{format(shown)}</>;
}
