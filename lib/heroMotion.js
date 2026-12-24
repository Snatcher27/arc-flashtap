import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";

// Layout and motion of the landing hero's card and coins, in glTF space (Y up), shared by HeroScene and its tests.
// The rest layout is the still render's (scripts/3d/build_models.py), so the canvas starts exactly like hero.webp.

// Blender (Z up) to glTF (Y up): the exporter rotates the scene -90 degrees about X.
const TO_GLTF = new Matrix4().makeRotationX(-Math.PI / 2);
const FROM_GLTF = new Matrix4().makeRotationX(Math.PI / 2);

// Pose in glTF space of an object placed in Blender at `location` with an XYZ Euler in degrees.
// Blender's XYZ Euler applies X first, which is three's "ZYX" order.
function fromBlender(location, degrees) {
  const [x, y, z] = degrees.map(MathUtils.degToRad);
  const local = new Matrix4().compose(new Vector3(...location), new Quaternion().setFromEuler(new Euler(x, y, z, "ZYX")), new Vector3(1, 1, 1));
  const m = TO_GLTF.clone().multiply(local).multiply(FROM_GLTF);
  const position = new Vector3();
  const quaternion = new Quaternion();
  m.decompose(position, quaternion, new Vector3());
  return { position, quaternion };
}

// Same transforms as build_models.py: card (also the Card node in flashtap.glb), coin at the origin,
// the render-only second coin behind and to the right.
export const CARD_REST = fromBlender([-0.2, 0.32, 0.2], [-14, 9, 24]);
export const COIN_RESTS = [fromBlender([0, 0, 0], [0, 0, 0]), fromBlender([0.42, 0.45, -0.22], [-55, -20, -30])];

// Blender camera: location (0.55, -2.1, 0.55) looking at (-0.05, 0.1, 0.12), 55 mm lens on a 36 mm sensor.
// three's fov is vertical: for the 4:3 frame that is 2 * atan(18 / 55 * 3 / 4).
export const CAMERA = {
  position: new Vector3(0.55, 0.55, 2.1),
  target: new Vector3(-0.05, 0.12, -0.1),
  fov: MathUtils.radToDeg(2 * Math.atan((18 / 55) * 0.75)),
};

const MAX_LEAN = MathUtils.degToRad(10);
const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const turn = (axis, angle) => new Quaternion().setFromAxisAngle(axis, angle);

// Pose at time t (seconds) with the pointer at -1..1 on each axis. Every term is 0 at t = 0 with the pointer centred,
// so the first frame matches the still. The card sways and leans about its own centre; the coins bob and twist in
// place (no orbit), so they never cross the card or cover its logo.
export function heroPose(t, pointer) {
  const lean = turn(Y, pointer.x * MAX_LEAN + Math.sin(t * 0.35) * 0.06).multiply(turn(X, pointer.y * MAX_LEAN));
  const card = { position: CARD_REST.position.clone(), quaternion: lean.multiply(CARD_REST.quaternion) };

  const coins = COIN_RESTS.map((rest, i) => {
    const s = i ? 0.8 : 1.1;
    const position = rest.position.clone().add(new Vector3(Math.sin(t * s * 0.5) * 0.012, Math.sin(t * s) * 0.025, 0));
    const quaternion = turn(Y, Math.sin(t * (i ? 0.6 : 0.7)) * 0.14).multiply(rest.quaternion);
    return { position, quaternion };
  });
  return { card, coins };
}
