import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import { CARD_REST, COIN_RESTS, heroPose } from "./heroMotion";

// Model sizes from public/3d/flashtap.glb (accessor bounds), plus a small safety margin.
const CARD = { x: 0.428, y: 0.27, z: 0.024 };
const COIN = { r: 0.2, z: 0.029 };
const M = 0.004;

const matrix = ({ position, quaternion }) => new Matrix4().compose(position, quaternion, new Vector3(1, 1, 1));

function coinPoints() {
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    for (const r of [COIN.r, COIN.r * 0.5]) for (const z of [-COIN.z, COIN.z]) pts.push(new Vector3(Math.cos(a) * r, Math.sin(a) * r, z));
  }
  pts.push(new Vector3(0, 0, COIN.z), new Vector3(0, 0, -COIN.z));
  return pts;
}

function cardPoints() {
  const pts = [];
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 16; j++) for (const z of [-CARD.z, CARD.z])
    pts.push(new Vector3(-CARD.x + (2 * CARD.x * i) / 24, -CARD.y + (2 * CARD.y * j) / 16, z));
  return pts;
}

const COIN_PTS = coinPoints();
const CARD_PTS = cardPoints();

// True if the coin and the card overlap (any sampled point of one inside the other's solid).
function overlaps(card, coin) {
  const toCard = matrix(card).invert().multiply(matrix(coin));
  const inCard = COIN_PTS.some((p) => {
    const q = p.clone().applyMatrix4(toCard);
    return Math.abs(q.x) < CARD.x + M && Math.abs(q.y) < CARD.y + M && Math.abs(q.z) < CARD.z + M;
  });
  if (inCard) return true;
  const toCoin = matrix(coin).invert().multiply(matrix(card));
  return CARD_PTS.some((p) => {
    const q = p.clone().applyMatrix4(toCoin);
    return Math.hypot(q.x, q.y) < COIN.r + M && Math.abs(q.z) < COIN.z + M;
  });
}

describe("heroPose", () => {
  it("starts exactly at the still render's layout", () => {
    const pose = heroPose(0, { x: 0, y: 0 });
    expect(pose.card.position.distanceTo(CARD_REST.position)).toBeLessThan(1e-9);
    expect(pose.card.quaternion.angleTo(CARD_REST.quaternion)).toBeLessThan(1e-9);
    pose.coins.forEach((c, i) => {
      expect(c.position.distanceTo(COIN_RESTS[i].position)).toBeLessThan(1e-9);
      expect(c.quaternion.angleTo(COIN_RESTS[i].quaternion)).toBeLessThan(1e-9);
    });
  });

  it("the rest layout has no overlap (sanity check of the test itself)", () => {
    COIN_RESTS.forEach((c) => expect(overlaps(CARD_REST, c)).toBe(false));
  });

  it("detects an overlap when a coin sits inside the card", () => {
    expect(overlaps(CARD_REST, { position: CARD_REST.position, quaternion: CARD_REST.quaternion })).toBe(true);
  });

  it("coins never touch the card over a full minute of motion, for any pointer", () => {
    const pointers = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }];
    for (const pointer of pointers) {
      for (let t = 0; t < 60; t += 1 / 15) {
        const pose = heroPose(t, pointer);
        pose.coins.forEach((c, i) => {
          if (overlaps(pose.card, c)) throw new Error(`coin ${i} overlaps the card at t=${t.toFixed(2)} pointer=${JSON.stringify(pointer)}`);
        });
      }
    }
  });

  it("the card leans at most about 10 degrees toward the pointer, plus a small sway", () => {
    for (let t = 0; t < 30; t += 0.1) {
      const lean = heroPose(t, { x: 1, y: 1 }).card.quaternion.angleTo(CARD_REST.quaternion);
      expect(lean).toBeLessThan((22 * Math.PI) / 180);
    }
  });

  it("coins stay near their rest spots (bob, not orbit)", () => {
    for (let t = 0; t < 30; t += 0.1) {
      heroPose(t, { x: 0, y: 0 }).coins.forEach((c, i) => expect(c.position.distanceTo(COIN_RESTS[i].position)).toBeLessThan(0.06));
    }
  });
});
