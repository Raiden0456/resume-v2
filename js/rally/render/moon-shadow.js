import { Vector3 } from "../../vendor/three/three.module.min.js";

const MOON_TRAVEL = new Vector3(100, -120, 65).normalize();
const WORLD_UP = new Vector3(0, 1, 0);
const MOON_DISTANCE = 300;
const SHADOW_DEPTH = 640;
const WORLD_DEPTH_BIAS = 0.29;
const MIN_RECENTRE_DISTANCE = 8;
export const SHADOW_RANGE = 180;

export function createMoonShadow(moon) {
  const right = new Vector3().crossVectors(WORLD_UP, MOON_TRAVEL).normalize().negate();
  const up = new Vector3().crossVectors(right, MOON_TRAVEL).negate();
  const centre = new Vector3();
  let texel = 1,
    cached = false;
  Object.assign(moon.shadow.camera, {
    left: -SHADOW_RANGE,
    right: SHADOW_RANGE,
    top: SHADOW_RANGE,
    bottom: -SHADOW_RANGE,
    near: 1,
    far: SHADOW_DEPTH,
  });
  moon.shadow.bias = -WORLD_DEPTH_BIAS / SHADOW_DEPTH;
  const snap = (value) => Math.round(value / texel) * texel;
  function recentre(focus) {
    centre
      .copy(right)
      .multiplyScalar(snap(focus.dot(right)))
      .addScaledVector(up, snap(focus.dot(up)))
      .addScaledVector(MOON_TRAVEL, snap(focus.dot(MOON_TRAVEL)));
    moon.target.position.copy(centre);
    moon.position.copy(centre).addScaledVector(MOON_TRAVEL, -MOON_DISTANCE);
    cached = true;
  }
  return {
    get centre() {
      return centre;
    },
    setMapSize(size) {
      moon.shadow.mapSize.set(size, size);
      moon.shadow.map?.dispose();
      moon.shadow.map = null;
      texel = (SHADOW_RANGE * 2) / size;
      cached = false;
    },
    follow(focus, viewRadius) {
      const slack = Math.max(SHADOW_RANGE - viewRadius, MIN_RECENTRE_DISTANCE);
      if (cached && focus.distanceTo(centre) <= slack) return false;
      recentre(focus);
      return true;
    },
  };
}
