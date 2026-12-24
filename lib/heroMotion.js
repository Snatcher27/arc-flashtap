import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import layout from "./heroScene.json";

// Timing and poses of the landing hero: the merchant phone (left) sends lime sound rings to the payer phone (right),
// the payer confirms, a FlashTap coin arcs from the payer to the merchant and the merchant screen turns to "Paid".
// Pure functions of time, shared by HeroScene and its tests. Layout numbers live in heroScene.json, which the Blender
// build reads too, so the poster (hero.webp) is exactly heroPose(0).

export const PERIOD = 6.6;
// Seconds into each loop. Rings run from -0.6 (the end of the previous loop) to `confirm`.
export const TIMES = {
  confirm: 1.6, // payer taps "Pay"; the coin lifts a little
  launch: 2.2, // coin leaves the payer phone
  land: 3.2, // coin reaches the merchant phone; its screen turns green
  shrink: 4.9, // coin sinks away after the "Paid" hold
  reset: 5.3, // screens go back to "Requesting" / "Pay"
  appear: 5.6, // coin pops back in above the payer phone (until 6.0)
};

const RING = { first: -0.6, gap: 0.4, count: 4, travel: 1.0 };
export const RING_COUNT = RING.count;
const FADE = 0.25; // screen cross-fade, seconds

const v3 = (a) => new Vector3(...a);
const euler = ([x, y, z]) => new Quaternion().setFromEuler(new Euler(...[x, y, z].map(MathUtils.degToRad), "XYZ"));
const pose = ({ position, rotation }) => ({ position: v3(position), quaternion: euler(rotation) });
const toWorld = (p, local) => v3(local).applyMatrix4(new Matrix4().compose(p.position, p.quaternion, new Vector3(1, 1, 1)));

export const PHONES = { merchant: pose(layout.phones.merchant), payer: pose(layout.phones.payer) };
export const COIN_START = toWorld(PHONES.payer, layout.coin.anchor);
export const COIN_END = toWorld(PHONES.merchant, layout.coin.anchor);
export const COIN_SCALE = layout.coin.scale;
// At rest the coin faces the camera, tipped back a little, above either phone.
const COIN_REST = euler([layout.coin.tilt, 0, 0]);

export const CAMERA = { position: v3(layout.camera.position), target: v3(layout.camera.target), fov: layout.camera.fov };

// Rings start in front of the merchant's screen edge and end at the payer's, turned a little toward the camera so
// they read as ovals ")))", not as edge-on lines.
const RING_FROM = toWorld(PHONES.merchant, layout.rings.from);
const RING_TO = toWorld(PHONES.payer, layout.rings.to);
const RING_Q = (() => {
  const d = RING_TO.clone().sub(RING_FROM).normalize();
  const c = CAMERA.position.clone().sub(RING_FROM.clone().lerp(RING_TO, 0.5)).normalize();
  const side = c.sub(d.clone().multiplyScalar(d.dot(c))).normalize();
  const a = MathUtils.degToRad(layout.rings.towardCamera);
  const axis = d.multiplyScalar(Math.cos(a)).add(side.multiplyScalar(Math.sin(a))).normalize();
  return new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis);
})();

const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const turn = (axis, angle) => new Quaternion().setFromAxisAngle(axis, angle);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const s = clamp01((x - a) / (b - a));
  return s * s * (3 - 2 * s);
};
const easeInOut = (s) => (s < 0.5 ? 4 * s * s * s : 1 - (-2 * s + 2) ** 3 / 2);
const easeOutBack = (s) => 1 + 2.2 * (s - 1) ** 3 + 1.2 * (s - 1) ** 2;
const wave = (u, n) => Math.sin((2 * Math.PI * n * u) / PERIOD); // n whole cycles per loop, so it repeats exactly

// Cross-fade between two screen states; k is rounded so equal times give equal values (and fewer redraws).
function fade(a, b, start, u) {
  if (u < start) return { a, b: a, k: 0 };
  const k = Math.round(smooth(start, start + FADE, u) * 32) / 32;
  return k >= 1 ? { a: b, b, k: 0 } : { a, b, k };
}

function screens(u) {
  const { confirm, land, reset } = TIMES;
  let merchant;
  if (u < reset) merchant = fade("requesting", "paid", land, u);
  else merchant = fade("paid", "requesting", reset, u);
  let payer;
  if (u < land) payer = fade("pay", "sending", confirm, u);
  else if (u < reset) payer = fade("sending", "sent", land, u);
  else payer = fade("sent", "pay", reset, u);
  return { merchant, payer };
}

function coin(u) {
  const { confirm, launch, land, shrink, reset, appear } = TIMES;
  // Idle bob and wobble, held still from just before the tap until just after the landing.
  const idle = 1 - smooth(confirm - 0.3, confirm, u) + smooth(land, land + 0.4, u);
  const bob = 0.014 * wave(u, 3) * idle;
  const wobble = turn(Y, 0.16 * wave(u, 2) * idle);

  if (u < launch) {
    const lift = 0.06 * (1 - (1 - smooth(confirm, launch, u)) ** 2);
    return {
      position: COIN_START.clone().add(new Vector3(0, bob + lift, 0)),
      quaternion: wobble.multiply(COIN_REST),
      scale: 1,
    };
  }
  if (u < land) {
    const p = easeInOut((u - launch) / (land - launch));
    const position = COIN_START.clone().add(new Vector3(0, 0.06, 0)).lerp(COIN_END, p);
    position.y += 0.32 * Math.sin(Math.PI * p);
    // One roll about its own face (the mark stays readable) and a light sway, back to rest on landing.
    const quaternion = turn(Y, 0.45 * Math.sin(2 * Math.PI * p)).multiply(COIN_REST).multiply(turn(Z, -2 * Math.PI * p));
    return { position, quaternion, scale: 1 };
  }
  if (u < reset) {
    return {
      position: COIN_END.clone().add(new Vector3(0, bob, 0)),
      quaternion: wobble.multiply(COIN_REST),
      scale: 1 - smooth(shrink, reset, u),
    };
  }
  // Hidden, then pops back in above the payer phone for the next loop.
  const s = clamp01((u - appear) / 0.4);
  return {
    position: COIN_START.clone().add(new Vector3(0, bob, 0)),
    quaternion: wobble.multiply(COIN_REST),
    scale: u < appear ? 0 : easeOutBack(s),
  };
}

function rings(u) {
  return Array.from({ length: RING.count }, (_, id) => {
    const age = (((u - RING.first - id * RING.gap) % PERIOD) + PERIOD) % PERIOD;
    const q = age / RING.travel;
    const on = q < 1;
    const opacity = on ? smooth(0, 0.12, q) * (1 - smooth(0.3, 1, q)) : 0;
    const [r0, r1] = layout.rings.radius;
    return {
      id,
      progress: on ? q : 0,
      position: RING_FROM.clone().lerp(RING_TO, on ? q : 0),
      quaternion: RING_Q.clone(),
      scale: MathUtils.lerp(r0, r1, on ? q : 0),
      opacity,
    };
  });
}

// Everything the scene needs at time t (seconds): the rig's tilt (pointer at -1..1 on each axis, plus a slow sway),
// the coin (rig space, absolute scale), the rings and both screens. Frame 0 equals the poster.
export function heroPose(t, pointer = { x: 0, y: 0 }) {
  const u = ((t % PERIOD) + PERIOD) % PERIOD;
  const rig = { quaternion: turn(Y, pointer.x * MathUtils.degToRad(6) + 0.035 * wave(u, 1)).multiply(turn(X, pointer.y * MathUtils.degToRad(5))) };
  const c = coin(u);
  return { rig, coin: { ...c, scale: c.scale * COIN_SCALE }, rings: rings(u), screens: screens(u), phones: PHONES };
}
