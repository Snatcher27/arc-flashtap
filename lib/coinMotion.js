// Motion of the 3D coin on the paid screen: one spin-in that settles facing the camera, then a slow idle turn.
// spin is the coin's turn about its vertical axis in radians (0 = face to the camera); scale is 0..~1.1.

export const SPIN_IN = 1.2; // seconds
export const IDLE_SPEED = 0.6; // radians per second after the spin-in
const TURNS = 2; // full turns during the spin-in

const easeOutCubic = (u) => 1 - (1 - u) ** 3;
// Overshoots to about 1.1 before settling at 1.
const easeOutBack = (u) => {
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};

export function coinPose(t) {
  const time = Math.max(0, t);
  if (time >= SPIN_IN) return { spin: (time - SPIN_IN) * IDLE_SPEED, scale: 1 };
  const u = time / SPIN_IN;
  return { spin: -TURNS * 2 * Math.PI * (1 - easeOutCubic(u)), scale: easeOutBack(u) };
}
