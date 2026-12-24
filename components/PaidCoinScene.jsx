"use client";
import { useEffect, useRef } from "react";
import { AmbientLight, DirectionalLight, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, Timer, WebGLRenderer } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { coinPose } from "@/lib/coinMotion";

// Plain three.js for the same reason as components/landing/HeroScene.jsx (React 19 App Router vs React 18 pins).
const MODEL = "/3d/flashtap.glb";

function disposeScene(scene) {
  scene.environment?.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    [].concat(o.material || []).forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
  });
}

// The FlashTap coin from the landing model, spinning in behind the paid check mark (lib/coinMotion.js), then
// turning slowly. Calls onReady once its first frame is on screen, and onFail if WebGL, the model or the context goes
// away; PaidCoin then shows the big check again.
export default function PaidCoinScene({ onReady, onFail }) {
  const box = useRef(null);

  useEffect(() => {
    const el = box.current;
    let gl;
    try {
      gl = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      onFail();
      return undefined;
    }
    gl.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1), 2));
    gl.toneMapping = NeutralToneMapping;
    gl.domElement.style.cssText = "display:block;width:100%;height:100%";
    // Layout size, not getBoundingClientRect: the overlay's ft-pop scale-in would shrink it and soften the canvas.
    const width = el.clientWidth;
    const height = el.clientHeight;
    gl.setSize(width || 1, height || 1, false);
    el.appendChild(gl.domElement);

    const scene = new Scene();
    // Studio reflections built on the GPU: no HDR download.
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    const key = new DirectionalLight(0xffffff, 1.2);
    key.position.set(-1.5, 2, 3);
    scene.add(key, new AmbientLight(0xffffff, 0.25));

    // Fov 30 at distance 1.15: the coin (radius 0.2, lib/heroScene.json) fills about two thirds of the canvas, a ring just past the check.
    const camera = new PerspectiveCamera(30, (width || 1) / (height || 1), 0.1, 10);
    camera.position.set(0, 0, 1.15);

    let coin = null;
    let t = 0;
    let frames = 0;
    const timer = new Timer();
    timer.connect(document);
    const tick = (time) => {
      timer.update(time);
      if (!coin) return;
      // The first delta spans the model download: skip it so the spin-in starts at scale 0.
      if (frames > 0) t += Math.min(timer.getDelta(), 0.1);
      const { spin, scale } = coinPose(t);
      coin.rotation.set(-0.12, spin, 0);
      coin.scale.setScalar(Math.max(scale, 1e-4));
      gl.render(scene, camera);
      // Frame 2 means frame 1 is on screen: PaidCoin can now swap the big check for the badge.
      if (++frames === 2) onReady();
    };

    // Pause while the tab is hidden.
    const sync = () => gl.setAnimationLoop(coin && document.visibilityState === "visible" ? tick : null);
    document.addEventListener("visibilitychange", sync);
    const lost = () => onFail();
    gl.domElement.addEventListener("webglcontextlost", lost);

    let disposed = false;
    new GLTFLoader().load(
      MODEL,
      ({ scene: model }) => {
        if (disposed) return;
        const node = model.getObjectByName("Coin");
        if (!node) return onFail();
        node.traverse((o) => {
          if (o.material?.name === "CoinBody") {
            o.material.envMapIntensity = 1.4;
            o.material.roughness = 0.28;
          }
        });
        node.position.set(0, 0, 0);
        coin = node;
        coin.scale.setScalar(1e-4);
        scene.add(coin);
        sync();
      },
      undefined,
      () => {
        if (!disposed) onFail();
      },
    );

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", sync);
      gl.domElement.removeEventListener("webglcontextlost", lost);
      gl.setAnimationLoop(null);
      timer.dispose();
      disposeScene(scene);
      if (!gl.getContext().isContextLost()) gl.forceContextLoss();
      gl.dispose();
      gl.domElement.remove();
    };
  }, [onReady, onFail]);

  return <div ref={box} className="h-full w-full" />;
}
