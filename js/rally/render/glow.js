import {
  AdditiveBlending,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "../../vendor/three/three.module.min.js";

const TEXTURE_SIZE = 64;
const CHANNELS = 4;
const OPAQUE = 255;
let texture, geometry;

function falloffTexture() {
  const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * CHANNELS);
  const centre = (TEXTURE_SIZE - 1) / 2;
  for (let y = 0; y < TEXTURE_SIZE; y++)
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const distance = Math.min(1, Math.hypot(x - centre, y - centre) / centre);
      const level = Math.round(OPAQUE * (1 - distance) ** 2);
      pixels.fill(level, (y * TEXTURE_SIZE + x) * CHANNELS, (y * TEXTURE_SIZE + x + 1) * CHANNELS);
    }
  const map = new DataTexture(pixels, TEXTURE_SIZE, TEXTURE_SIZE);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function makeGlow(color, radius, opacity) {
  texture ??= falloffTexture();
  geometry ??= new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const glow = new Mesh(
    geometry,
    new MeshBasicMaterial({
      map: texture,
      color,
      opacity,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      // Drawn over nearby props on purpose: it stands in for a light that would tint them.
      depthTest: false,
      fog: false,
    }),
  );
  glow.scale.setScalar(radius);
  return glow;
}

export const isGlow = (object) =>
  Boolean(object.isMesh && object.material.blending === AdditiveBlending && !object.material.depthTest);
