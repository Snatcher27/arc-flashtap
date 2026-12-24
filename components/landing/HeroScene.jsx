"use client";
import { useEffect, useRef } from "react";
import {
  AmbientLight, CanvasTexture, DirectionalLight, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Timer, TorusGeometry, WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CAMERA, PERIOD, PHONES, RING_COUNT, heroPose } from "@/lib/heroMotion";
import { SCREEN_PX, drawScreen } from "@/lib/heroScreens";
import layout from "@/lib/heroScene.json";

// Plain three.js, not react-three-fiber: the App Router runs React 19 while package.json pins React 18, so
// neither the R3F v8 line (needs React 18 internals) nor v9 (peer react >=19) fits. See the task 6 report.

const MODEL = "/3d/flashtap.glb";
const LIME = 0xc6f432;

function buildScene(gl) {
  const scene = new Scene();
  // Studio reflections built on the GPU from three's RoomEnvironment: no HDR download.
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();

  const key = new DirectionalLight(0xffffff, 1.1);
  key.position.set(-2.2, 2.6, 3.2);
  // Lime rim light from behind the phones, plus a softer one low on the other side.
  const rim = new DirectionalLight(LIME, 3);
  rim.position.set(0, 1.6, -2.4);
  const rim2 = new DirectionalLight(LIME, 1.2);
  rim2.position.set(-2, -1, -2);
  scene.add(key, rim, rim2, new AmbientLight(0xffffff, 0.2));
  return scene;
}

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

// One phone of the hero: a clone of the GLB's Phone with its own canvas-drawn screen.
function makePhone(node, maxAniso, onFail) {
  const phone = node.clone(true);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = SCREEN_PX;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false; // glTF UVs run top to bottom
  texture.anisotropy = Math.min(8, maxAniso);
  phone.traverse((o) => {
    if (o.isMesh && o.material?.name === "Screen") o.material = new MeshBasicMaterial({ map: texture, toneMapped: false });
  });
  let drawn = "";
  const show = (state) => {
    const key = `${state.a}|${state.b}|${state.k}`;
    if (key === drawn) return;
    drawn = key;
    try {
      drawScreen(canvas.getContext("2d"), state);
    } catch {
      onFail(); // a browser without some canvas feature: show the poster instead of a blank screen
      return;
    }
    texture.needsUpdate = true;
  };
  return { phone, show };
}

// Live canvas for the landing hero: the merchant phone sends lime sound rings, the payer's coin arcs over and the
// merchant screen turns to "Paid" (lib/heroMotion.js). Calls onReady once its first frame with the model is on
// screen, and onFail if the model can't load or the WebGL context is lost (Hero3D then shows the still image again).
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
    // The poster's camera, so frame 0 lines up with hero.webp.
    const camera = new PerspectiveCamera(CAMERA.fov, 4 / 3, 0.1, 30);
    camera.position.copy(CAMERA.position);
    camera.lookAt(CAMERA.target);

    const root = new Group(); // scroll drift
    const rig = new Group(); // pointer tilt and sway
    root.add(rig);
    scene.add(root);

    // Sound rings: lit lime tori (not tone mapped, so the lime stays lime), shaded enough to read on the cream page.
    const ringGeometry = new TorusGeometry(1, layout.rings.tube, 12, 72);
    const rings = Array.from({ length: RING_COUNT }, () => {
      const ring = new Mesh(
        ringGeometry,
        new MeshStandardMaterial({ color: LIME, roughness: 0.5, envMapIntensity: 0.12, transparent: true, depthWrite: false, toneMapped: false }),
      );
      ring.visible = false;
      rig.add(ring);
      return ring;
    });

    let coin = null;
    let screens = null; // { merchant, payer } -> show(state)
    const aim = { x: 0, y: 0 }; // pointer, eased
    const pointer = { x: 0, y: 0 };
    let ready = false;
    let frames = 0;
    const timer = new Timer();
    timer.connect(document);

    // Motion clock: stays at 0 (the poster pose) until the canvas is showing and Hero3D's 500 ms cross-fade from the
    // poster is over, so the fade never shows two different frames on top of each other.
    let t = 0;
    let hold = 0.6; // seconds after onReady

    const tick = (time) => {
      timer.update(time);
      const delta = Math.min(timer.getDelta(), 0.1);
      if (ready) {
        if (hold > 0) hold -= delta;
        else t += delta;
      }
      // A little drift with the page scroll (0 at the top) and a slow float that repeats with the loop.
      const scroll = Math.min(window.scrollY, 900);
      root.position.y = Math.sin((t * 4 * Math.PI) / PERIOD) * 0.015 + scroll * 0.0004;
      root.rotation.x = scroll * 0.0003;

      // The pointer only takes over after the fade too, so the swap frames match the poster.
      if (ready && hold <= 0) {
        const k = 1 - Math.exp(-delta * 4);
        aim.x += (pointer.x - aim.x) * k;
        aim.y += (pointer.y - aim.y) * k;
      }
      if (coin) {
        const pose = heroPose(t, aim);
        rig.quaternion.copy(pose.rig.quaternion);
        coin.position.copy(pose.coin.position);
        coin.quaternion.copy(pose.coin.quaternion);
        coin.scale.setScalar(Math.max(pose.coin.scale, 1e-4));
        coin.visible = pose.coin.scale > 1e-3;
        pose.rings.forEach((r, i) => {
          const ring = rings[i];
          ring.visible = r.opacity > 0.002;
          ring.position.copy(r.position);
          ring.quaternion.copy(r.quaternion);
          ring.scale.setScalar(r.scale);
          ring.material.opacity = r.opacity;
        });
        screens.merchant(pose.screens.merchant);
        screens.payer(pose.screens.payer);
      }

      if (!coin) return; // model still loading: don't draw lights-only frames on the hidden canvas
      gl.render(scene, camera);
      // Frame 2 means frame 1 is on screen: the image can now be swapped for the canvas.
      if (!ready && ++frames === 2) {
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

    // Tilt only follows a mouse or trackpad; touch never moves the scene and never blocks scrolling.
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
        const phoneNode = model.getObjectByName("Phone");
        const coinNode = model.getObjectByName("Coin");
        if (!phoneNode || !coinNode) return onFail();
        // Tuned against the poster: glossy black glass, graphite frame, silver coin, lime that stays lime.
        model.traverse((o) => {
          const m = o.material;
          if (!m) return;
          if (m.name === "PhoneGlass") m.envMapIntensity = 1.3;
          else if (m.name === "PhoneFrame") m.envMapIntensity = 1.1;
          else if (m.name === "CoinBody") {
            m.envMapIntensity = 1.4;
            m.roughness = 0.28;
          } else if (m.name === "Bolt") m.envMapIntensity = 0.5;
        });
        const aniso = gl.capabilities.getMaxAnisotropy();
        const merchant = makePhone(phoneNode, aniso, onFail);
        const payer = makePhone(phoneNode, aniso, onFail);
        for (const [{ phone }, place] of [[merchant, PHONES.merchant], [payer, PHONES.payer]]) {
          phone.position.copy(place.position);
          phone.quaternion.copy(place.quaternion);
          rig.add(phone);
        }
        rig.add(coinNode);
        screens = { merchant: merchant.show, payer: payer.show };
        coin = coinNode;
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
      // Free the GPU context now rather than at GC (skip if it is already lost, e.g. after webglcontextlost).
      if (!gl.getContext().isContextLost()) gl.forceContextLoss();
      gl.dispose();
      gl.domElement.remove();
    };
  }, [onReady, onFail]);

  return <div ref={box} className="pointer-events-none h-full w-full" />;
}
