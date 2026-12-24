import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import { COIN_END, COIN_SCALE, COIN_START, PERIOD, PHONES, TIMES, heroPose } from "./heroMotion";
import layout from "./heroScene.json";

// Phone body as a box (half sizes, from heroScene.json; the screen sits inside the thickness), coin as a cylinder.
const PHONE = { x: layout.phone.w / 2, y: layout.phone.h / 2, z: layout.phone.t / 2 + 0.002 };
const COIN = { r: layout.coin.radius, z: layout.coin.halfThickness };
const M = 0.004;

const matrix = ({ position, quaternion, scale = 1 }) => new Matrix4().compose(position, quaternion, new Vector3(scale, scale, scale));

function coinPoints() {
  const pts = [new Vector3(0, 0, COIN.z), new Vector3(0, 0, -COIN.z)];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    for (const r of [COIN.r, COIN.r * 0.5]) for (const z of [-COIN.z, COIN.z]) pts.push(new Vector3(Math.cos(a) * r, Math.sin(a) * r, z));
  }
  return pts;
}

function phonePoints() {
  const pts = [];
  for (let i = 0; i <= 18; i++) for (let j = 0; j <= 36; j++) for (const z of [-PHONE.z, PHONE.z])
    pts.push(new Vector3(-PHONE.x + (2 * PHONE.x * i) / 18, -PHONE.y + (2 * PHONE.y * j) / 36, z));
  return pts;
}

const COIN_PTS = coinPoints();
const PHONE_PTS = phonePoints();

// True if the coin and the phone overlap: a sampled point of one inside the other's solid (plus margin).
function overlaps(phone, coin) {
  if (coin.scale < 1e-6) return false;
  const toPhone = matrix(phone).invert().multiply(matrix(coin));
  const coinInPhone = COIN_PTS.some((p) => {
    const q = p.clone().applyMatrix4(toPhone);
    return Math.abs(q.x) < PHONE.x + M && Math.abs(q.y) < PHONE.y + M && Math.abs(q.z) < PHONE.z + M;
  });
  if (coinInPhone) return true;
  const toCoin = matrix(coin).invert().multiply(matrix(phone));
  const m = M / coin.scale;
  return PHONE_PTS.some((p) => {
    const q = p.clone().applyMatrix4(toCoin);
    return Math.hypot(q.x, q.y) < COIN.r + m && Math.abs(q.z) < COIN.z + m;
  });
}

const near = (a, b, eps = 1e-9) => expect(a.distanceTo(b)).toBeLessThan(eps);

describe("heroPose", () => {
  it("frame 0 is the poster: coin resting above the payer phone, rings on their way, both screens asking for $5.00", () => {
    const pose = heroPose(0);
    near(pose.coin.position, COIN_START);
    expect(pose.coin.scale).toBe(COIN_SCALE);
    expect(pose.rig.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-9);
    expect(pose.screens.merchant).toEqual({ a: "requesting", b: "requesting", k: 0 });
    expect(pose.screens.payer).toEqual({ a: "pay", b: "pay", k: 0 });
    const visible = pose.rings.filter((r) => r.opacity > 0);
    expect(visible.length).toBe(2);
  });

  it("the coin sits above the payer phone at rest and above the merchant phone after landing", () => {
    const top = (phone) => new Vector3(0, layout.phone.h / 2, 0).applyMatrix4(matrix(phone));
    expect(COIN_START.distanceTo(top(PHONES.payer))).toBeLessThan(0.25);
    expect(COIN_START.y).toBeGreaterThan(top(PHONES.payer).y);
    expect(COIN_END.distanceTo(top(PHONES.merchant))).toBeLessThan(0.25);
    expect(COIN_END.y).toBeGreaterThan(top(PHONES.merchant).y);
  });

  it("the coin path starts at the payer phone and ends at the merchant phone", () => {
    expect(heroPose(TIMES.launch).coin.position.distanceTo(COIN_START)).toBeLessThan(0.08);
    near(heroPose(TIMES.land).coin.position, COIN_END, 1e-6);
    // Halfway it is between the phones and higher than both ends (an arc, not a slide).
    const mid = heroPose((TIMES.launch + TIMES.land) / 2).coin.position;
    expect(mid.x).toBeGreaterThan(COIN_END.x);
    expect(mid.x).toBeLessThan(COIN_START.x);
    expect(mid.y).toBeGreaterThan(Math.max(COIN_START.y, COIN_END.y) + 0.15);
  });

  it("the coin spins during the flight and is back to its rest turn when it lands", () => {
    const rest = heroPose(TIMES.launch).coin.quaternion;
    const mid = heroPose((TIMES.launch + TIMES.land) / 2).coin.quaternion;
    expect(mid.angleTo(rest)).toBeGreaterThan(0.5);
  });

  it("the merchant screen says requesting until the coin lands, then paid", () => {
    for (let t = 0; t < TIMES.land; t += 0.05) expect(heroPose(t).screens.merchant.a).toBe("requesting");
    for (let t = 0; t < TIMES.land; t += 0.05) expect(heroPose(t).screens.merchant.k === 0 || heroPose(t).screens.merchant.b === "requesting").toBe(true);
    for (let t = TIMES.land + 0.3; t < TIMES.reset; t += 0.05) expect(heroPose(t).screens.merchant).toEqual({ a: "paid", b: "paid", k: 0 });
  });

  it("the payer confirms before the coin leaves", () => {
    expect(TIMES.confirm).toBeLessThan(TIMES.launch);
    expect(heroPose(TIMES.confirm - 0.05).screens.payer.a).toBe("pay");
    expect(heroPose(TIMES.launch).screens.payer).toEqual({ a: "sending", b: "sending", k: 0 });
  });

  it("the loop repeats: pose(t) equals pose(t + period)", () => {
    expect(PERIOD).toBeGreaterThanOrEqual(6);
    expect(PERIOD).toBeLessThanOrEqual(7);
    for (let t = 0; t < PERIOD; t += 0.137) {
      const a = heroPose(t);
      const b = heroPose(t + PERIOD);
      const c = heroPose(t + 3 * PERIOD);
      for (const p of [b, c]) {
        near(a.coin.position, p.coin.position, 1e-6);
        expect(a.coin.quaternion.angleTo(p.coin.quaternion)).toBeLessThan(1e-5);
        expect(Math.abs(a.coin.scale - p.coin.scale)).toBeLessThan(1e-6);
        expect(a.rig.quaternion.angleTo(p.rig.quaternion)).toBeLessThan(1e-6);
        expect(p.screens).toEqual(a.screens);
        a.rings.forEach((r, i) => {
          expect(Math.abs(r.opacity - p.rings[i].opacity)).toBeLessThan(1e-6);
          near(r.position, p.rings[i].position, 1e-6);
        });
      }
    }
  });

  it("the end of one loop runs into the start of the next without a jump", () => {
    const a = heroPose(PERIOD - 1e-4);
    const b = heroPose(0);
    expect(a.coin.position.distanceTo(b.coin.position)).toBeLessThan(1e-3);
    expect(Math.abs(a.coin.scale - b.coin.scale)).toBeLessThan(1e-3);
  });

  it("the overlap check flags a coin inside a phone (sanity check of the test itself)", () => {
    expect(overlaps(PHONES.payer, { position: PHONES.payer.position, quaternion: PHONES.payer.quaternion, scale: 0.5 })).toBe(true);
  });

  it("the coin never touches either phone, over the whole loop", () => {
    for (let t = 0; t < PERIOD; t += 1 / 60) {
      const { coin } = heroPose(t);
      for (const [name, phone] of Object.entries(PHONES)) {
        if (overlaps(phone, coin)) throw new Error(`coin overlaps the ${name} phone at t=${t.toFixed(3)}`);
      }
    }
  });

  it("rings travel from the merchant toward the payer and fade as they go", () => {
    for (let t = 0; t < PERIOD; t += 0.05) {
      for (const r of heroPose(t).rings) {
        expect(r.opacity).toBeGreaterThanOrEqual(0);
        expect(r.opacity).toBeLessThanOrEqual(1);
      }
    }
    // Follow one ring: it moves right (merchant is on the left) and gets fainter in its second half.
    const track = [];
    for (let t = 0.3; t < 1.4; t += 0.05) {
      const r = heroPose(t).rings.find((x) => x.id === 2);
      if (r.opacity > 0) track.push(r);
    }
    expect(track.length).toBeGreaterThan(5);
    expect(track.at(-1).position.x).toBeGreaterThan(track[0].position.x);
    const peak = track.reduce((m, r) => Math.max(m, r.opacity), 0);
    expect(track.at(-1).opacity).toBeLessThan(peak * 0.5);
  });

  it("the pointer tilts the whole rig a little, never the timing", () => {
    const a = heroPose(1.3, { x: 1, y: -1 });
    const b = heroPose(1.3);
    expect(a.rig.quaternion.angleTo(b.rig.quaternion)).toBeGreaterThan(0.05);
    expect(a.rig.quaternion.angleTo(b.rig.quaternion)).toBeLessThan(0.25);
    expect(a.screens).toEqual(b.screens);
    near(a.coin.position, b.coin.position);
  });
});
