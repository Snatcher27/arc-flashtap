"use client";
import { Component, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { canRender3D, readDevice } from "@/lib/device";

// three.js lives only in this lazy chunk, fetched after the page is idle and only on capable devices.
const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false, loading: () => null });

// Any error from the scene (chunk or model failed to load) puts the still image back.
class SceneBoundary extends Component {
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

// Landing hero art: the Blender still first (and for good on reduced motion, no WebGL, Save-Data or low-end
// devices), swapped for the live three.js scene once its first frame is drawn.
export default function Hero3D() {
  // "image" -> "loading" (scene mounting, image still shown) -> "live"; "failed" brings the image back.
  const [mode, setMode] = useState("image");

  useEffect(() => {
    const start = () => {
      if (canRender3D(readDevice())) setMode("loading");
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, []);

  const onReady = useCallback(() => setMode((m) => (m === "loading" ? "live" : m)), []);
  const onFail = useCallback(() => setMode("failed"), []);
  const live = mode === "live";

  return (
    <div className="relative mx-auto aspect-[4/3] w-full max-w-xl" data-hero3d={mode}>
      {/* Plain img (not next/image) keeps the image client code off the landing page; the file is a 36 KB webp. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/3d/hero.webp"
        alt="Two phones: one requests $5.00, the other pays it with a FlashTap coin"
        width={1200}
        height={900}
        fetchPriority="high"
        decoding="async"
        className={`h-full w-full object-contain transition-opacity duration-500 ${live ? "opacity-0" : "opacity-100"}`}
      />
      {(mode === "loading" || live) && (
        <div aria-hidden className={`absolute inset-0 transition-opacity duration-500 ${live ? "opacity-100" : "opacity-0"}`}>
          <SceneBoundary onFail={onFail}>
            <HeroScene onReady={onReady} onFail={onFail} />
          </SceneBoundary>
        </div>
      )}
    </div>
  );
}
