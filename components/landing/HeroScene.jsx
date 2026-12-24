"use client";
import { useEffect, useRef } from "react";
import {
  AmbientLight, DirectionalLight, Group, MathUtils, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene,
  Timer, WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// Plain three.js, not react-three-fiber: the App Router runs React 19 while package.json pins React 18, so
// neither the R3F v8 line (needs React 18 internals) nor v9 (peer react >=19) fits. See the task 6 report.

const MODEL = "/3d/flashtap.glb";
const MAX_TILT = MathUtils.degToRad(10);
const LIME = 0xc6f432;

function buildScene(gl) {
  const scene = new Scene();
  // Studio reflections built on the GPU from three's RoomEnvironment: no HDR download.
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();

  const key = new DirectionalLight(0xffffff, 0.8);
  key.position.set(-2, 2.5, 3);
  // Lime rim light from behind the card, plus a softer one low on the other side.
  const rim = new DirectionalLight(LIME, 4);
  rim.position.set(1.5, 2, -2.5);
  const rim2 = new DirectionalLight(LIME, 1.5);
  rim2.position.set(-2, -1, -2);
  scene.add(key, rim, rim2, new AmbientLight(0xffffff, 0.15));
  return scene;
}

function disposeScene(scene) {
  scene.environment?.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    [].concat(o.material || []).forEach((m) => m.dispose());
  });
}

// Live canvas for the landing hero. Calls onReady once its first frame with the model is on screen, and onFail
// if the model can't load or the WebGL context is lost (Hero3D then shows the still image again).
// Renders only while on screen and the tab is visible.
export default function HeroScene({ onReady, onFail }) {
  const box = useRef(null);

  useEffect(() => {
    const el = box.current;
    let gl;
    try {
      gl = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
    } catch {
      onFail();
      return undefined;
    }
    gl.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5));
    gl.toneMapping = NeutralToneMapping;
    gl.domElement.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(gl.domElement);

    const scene = buildScene(gl);
    const camera = new PerspectiveCamera(30, 4 / 3, 0.1, 20);
    camera.position.set(0, -0.02, 2.2);

    const root = new Group();
    const cardPivot = new Group();
    cardPivot.position.set(-0.05, 0.08, 0);
    root.add(cardPivot);
    scene.add(root);
    let coins = [];
    let ready = false;
    let frames = 0;

    const pointer = { x: 0, y: 0 };
    const timer = new Timer();
    timer.connect(document);

    const tick = (time) => {
      timer.update(time);
      const t = timer.getElapsed();
      const delta = Math.min(timer.getDelta(), 0.1);
      // Gentle idle float, plus a little drift with the page scroll.
      const scroll = Math.min(window.scrollY, 900);
      root.position.y = Math.sin(t * 0.8) * 0.03 + scroll * 0.0004;
      root.rotation.x = scroll * 0.0003;

      // The card turns slowly back and forth and leans toward the pointer (up to about 10 degrees).
      const k = 1 - Math.exp(-delta * 4);
      cardPivot.rotation.y += (0.35 + Math.sin(t * 0.35) * 0.2 + pointer.x * MAX_TILT - cardPivot.rotation.y) * k;
      cardPivot.rotation.x += (0.1 - pointer.y * MAX_TILT - cardPivot.rotation.x) * k;
      cardPivot.rotation.z = -0.1;

      // Two coins orbit the card on a tilted ellipse, turning as they go.
      coins.forEach((coin, i) => {
        const a = t * 0.45 + i * Math.PI + 0.6;
        coin.position.set(Math.cos(a) * 0.5, -0.14 + Math.sin(a) * 0.12, Math.sin(a) * 0.32 + 0.12);
        // Face square to the camera, a slight sway: the studio's front light then reads as brushed silver.
        coin.rotation.set(0.04, Math.sin(t * 0.9 + i) * 0.3, 0.1);
      });

      gl.render(scene, camera);
      // Frame 2 means frame 1 is on screen: the image can now be swapped for the canvas.
      if (!ready && coins.length && ++frames === 2) {
        ready = true;
        onReady();
      }
    };

    // Run the loop only while the canvas is on screen and the tab is visible.
    let onScreen = true;
    const sync = () => {
      const run = onScreen && document.visibilityState === "visible";
      gl.setAnimationLoop(run ? tick : null);
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);

    const resize = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      gl.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (ready) gl.render(scene, camera);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // Tilt only follows a mouse or trackpad; touch never moves the card and never blocks scrolling.
    const move = (e) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      pointer.x = MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      pointer.y = MathUtils.clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    };
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (fine) window.addEventListener("pointermove", move, { passive: true });

    const lost = () => onFail();
    gl.domElement.addEventListener("webglcontextlost", lost);

    let disposed = false;
    new GLTFLoader().load(
      MODEL,
      ({ scene: model }) => {
        if (disposed) return;
        const card = model.getObjectByName("Card");
        const coin = model.getObjectByName("Coin");
        if (!card || !coin) return onFail();
        // Tuned against the still render: silver coin, lime that stays lime, glossy black card.
        model.traverse((o) => {
          if (o.material?.name === "CoinBody") {
            o.material.envMapIntensity = 0.9;
            o.material.roughness = 0.3;
          } else if (o.material?.name === "Bolt") {
            o.material.envMapIntensity = 0.5; // keeps the lime ring lime, not washed white
          } else if (o.material?.name === "CardBody") {
            o.material.envMapIntensity = 1.2;
          }
        });
        card.removeFromParent();
        card.position.set(0, 0, 0);
        card.quaternion.identity();
        cardPivot.add(card);
        const coinB = coin.clone();
        coinB.scale.setScalar(0.82);
        coin.removeFromParent();
        coins = [coin, coinB];
        root.add(coin, coinB);
        sync();
      },
      undefined,
      () => {
        if (!disposed) onFail();
      },
    );

    return () => {
      disposed = true;
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      if (fine) window.removeEventListener("pointermove", move);
      gl.domElement.removeEventListener("webglcontextlost", lost);
      gl.setAnimationLoop(null);
      timer.dispose();
      disposeScene(scene);
      gl.dispose();
      gl.domElement.remove();
    };
  }, [onReady, onFail]);

  return <div ref={box} className="pointer-events-none h-full w-full" />;
}
