const SNOW_COUNT = 420;
const SNOW_BOX = [170, 50, 170];
const SNOW_COLOR = 0xe7e2d0;
const SNOW_OPACITY = 0.7;
const FIREFLY_SPACING = 3.5;
const FIREFLY_SIDE_MIN = 4;
const FIREFLY_SIDE_SPREAD = 12;
const FIREFLY_LIFT_MIN = 1.2;
const FIREFLY_LIFT_SPREAD = 3;
const FIREFLY_COLOR = 0xd6e38c;
const MIST_LENGTH = 58;
const MIST_WIDTH = 32;
const MIST_LIFT = 1.6;
const MIST_FRACTIONS = [0.25, 0.55, 0.85];
const MIST_STAGE = "VALLEY RUN";
const MIST_COLOR = 0x9fb2b5;
const MIST_OPACITY = 0.24;
const FIREFLY_STAGES = ["FOREST ESSES", "CREEK CUT", "VALLEY RUN"];

const SNOW_VERTEX = `
uniform float time;
uniform float amount;
uniform float pixelRatio;
uniform vec3 center;
uniform vec3 box;
attribute float random;
varying float fade;
void main() {
  if (random > amount) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    fade = 0.0;
    return;
  }
  vec3 drift = vec3(
    time * 1.6 + sin(time * 0.4 + random * 6.28) * 1.5,
    -time * (2.2 + random * 1.6),
    time * 0.7 + cos(time * 0.3 + random * 9.0) * 1.2
  );
  vec3 local = mod(position * box + drift - center + box * 0.5, box) - box * 0.5;
  fade = 1.0 - smoothstep(0.36, 0.5, abs(local.y) / box.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(center + local, 1.0);
  gl_PointSize = (2.0 + random * 1.8) * pixelRatio;
}`;

const FIREFLY_VERTEX = `
uniform float time;
uniform float pixelRatio;
attribute float random;
varying float fade;
void main() {
  vec3 wander = vec3(
    sin(time * 0.5 + random * 20.0) * 1.8,
    sin(time * 0.8 + random * 13.0) * 0.6,
    cos(time * 0.4 + random * 17.0) * 1.8
  );
  float pulse = pow(0.5 + 0.5 * sin(time * (1.1 + random) + random * 40.0), 3.0);
  fade = 0.3 + 0.7 * pulse;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + wander, 1.0);
  gl_PointSize = (3.5 + 4.0 * pulse) * pixelRatio;
}`;

const POINT_FRAGMENT = `
uniform vec3 color;
uniform float opacity;
varying float fade;
void main() {
  float glow = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * fade * opacity;
  if (glow < 0.01) discard;
  gl_FragColor = vec4(color, glow);
}`;

const MIST_VERTEX = `
uniform float time;
attribute float phase;
varying vec2 vUv;
varying float vPhase;
void main() {
  vUv = uv;
  vPhase = phase;
  vec3 drift = vec3(sin(time * 0.05 + phase * 6.0) * 5.0, 0.0, cos(time * 0.04 + phase * 4.0) * 3.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(position + drift, 1.0);
}`;

const MIST_FRAGMENT = `
uniform float time;
uniform vec3 color;
uniform float opacity;
varying vec2 vUv;
varying float vPhase;
void main() {
  vec2 offset = (vUv - 0.5) * 2.0;
  float swirl = 0.75 + 0.25 * sin(offset.x * 3.0 + offset.y * 2.0 + time * 0.12 + vPhase * 6.0);
  float alpha = (1.0 - smoothstep(0.15, 1.0, length(offset))) * swirl * opacity;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(color, alpha);
}`;

function pointMaterial(THREE, vertexShader, uniforms, blending) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending,
  });
}

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function prepare(object) {
  object.castShadow = false;
  object.receiveShadow = false;
  object.matrixAutoUpdate = false;
  object.visible = false;
  return object;
}

export function createSnow(THREE) {
  const random = seededRandom(7);
  const positions = new Float32Array(SNOW_COUNT * 3);
  const randoms = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    positions[i * 3] = random();
    positions[i * 3 + 1] = random();
    positions[i * 3 + 2] = random();
    randoms[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("random", new THREE.BufferAttribute(randoms, 1));
  const uniforms = {
    time: { value: 0 },
    amount: { value: 0 },
    pixelRatio: { value: 1 },
    center: { value: new THREE.Vector3() },
    box: { value: new THREE.Vector3(...SNOW_BOX) },
    color: { value: new THREE.Color(SNOW_COLOR) },
    opacity: { value: SNOW_OPACITY },
  };
  const points = new THREE.Points(geometry, pointMaterial(THREE, SNOW_VERTEX, uniforms, THREE.NormalBlending));
  points.frustumCulled = false;
  return { object: prepare(points), uniforms, count: SNOW_COUNT };
}

function fireflyAnchors(world, random) {
  const anchors = [];
  for (const route of world.ROUTES) {
    if (!FIREFLY_STAGES.includes(route.name)) continue;
    const samples = route.samples;
    let travelled = 0;
    for (let i = 1; i < samples.length; i++) {
      const [x, z] = samples[i],
        [previousX, previousZ] = samples[i - 1];
      const stepX = x - previousX,
        stepZ = z - previousZ,
        length = Math.hypot(stepX, stepZ) || 1;
      travelled += length;
      if (travelled < FIREFLY_SPACING) continue;
      travelled = 0;
      const side = (random() < 0.5 ? -1 : 1) * (FIREFLY_SIDE_MIN + random() * FIREFLY_SIDE_SPREAD);
      const anchorX = x - (stepZ / length) * side,
        anchorZ = z + (stepX / length) * side;
      const anchorY = world.terrainHeight(anchorX, anchorZ) + FIREFLY_LIFT_MIN + random() * FIREFLY_LIFT_SPREAD;
      anchors.push([anchorX, anchorY, anchorZ]);
    }
  }
  return anchors.filter((_, index) => index % 2 === 0).concat(anchors.filter((_, index) => index % 2 === 1));
}

export function createFireflies(THREE, world) {
  const random = seededRandom(11);
  const anchors = fireflyAnchors(world, random);
  const positions = new Float32Array(anchors.flat());
  const randoms = new Float32Array(anchors.length);
  for (let i = 0; i < anchors.length; i++) randoms[i] = random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("random", new THREE.BufferAttribute(randoms, 1));
  geometry.computeBoundingSphere();
  const uniforms = {
    time: { value: 0 },
    pixelRatio: { value: 1 },
    color: { value: new THREE.Color(FIREFLY_COLOR) },
    opacity: { value: 0 },
  };
  const points = new THREE.Points(geometry, pointMaterial(THREE, FIREFLY_VERTEX, uniforms, THREE.AdditiveBlending));
  return { object: prepare(points), uniforms, count: anchors.length };
}

function nearestRiverSample(world, x, z, ceiling) {
  let nearest = null,
    best = Infinity;
  for (const sample of world.RIVER) {
    if (sample[2] >= ceiling) continue;
    const distance = Math.hypot(sample[0] - x, sample[1] - z);
    if (distance < best) {
      best = distance;
      nearest = sample;
    }
  }
  return nearest;
}

function mistCenters(world, ceiling) {
  const valley = world.ROUTES.find((route) => route.name === MIST_STAGE).samples;
  return MIST_FRACTIONS.map((fraction) => {
    const [roadX, roadZ] = valley[Math.floor(fraction * (valley.length - 1))];
    const [x, z, y] = nearestRiverSample(world, roadX, roadZ, ceiling);
    return { x, y: y + MIST_LIFT, z, heading: Math.atan2(z - roadZ, x - roadX) + Math.PI / 2 };
  });
}

export function createMist(THREE, world, ceiling) {
  const centers = mistCenters(world, ceiling);
  const positions = new Float32Array(centers.length * 12);
  const uvs = new Float32Array(centers.length * 8);
  const phases = new Float32Array(centers.length * 4);
  const indices = [];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  centers.forEach((center, quad) => {
    const alongX = Math.cos(center.heading),
      alongZ = Math.sin(center.heading);
    corners.forEach(([along, across], corner) => {
      const vertex = quad * 4 + corner;
      const offsetAlong = (along * MIST_LENGTH) / 2,
        offsetAcross = (across * MIST_WIDTH) / 2;
      positions[vertex * 3] = center.x + alongX * offsetAlong - alongZ * offsetAcross;
      positions[vertex * 3 + 1] = center.y;
      positions[vertex * 3 + 2] = center.z + alongZ * offsetAlong + alongX * offsetAcross;
      uvs[vertex * 2] = (along + 1) / 2;
      uvs[vertex * 2 + 1] = (across + 1) / 2;
      phases[vertex] = quad / centers.length;
    });
    const base = quad * 4;
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("phase", new THREE.BufferAttribute(phases, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const uniforms = {
    time: { value: 0 },
    color: { value: new THREE.Color(MIST_COLOR) },
    opacity: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: MIST_VERTEX,
    fragmentShader: MIST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return { object: prepare(new THREE.Mesh(geometry, material)), uniforms, maxOpacity: MIST_OPACITY };
}
