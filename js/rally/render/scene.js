import * as THREE from "../../vendor/three/three.module.min.js";
import { createCameraRig } from "./camera.js";
import { createBatch } from "./batching.js";
import { GRAPHICS_PROFILES } from "../core/graphics-profiles.js";
import {
  ROUTES,
  SPAWN,
  createRoadQuery,
  terrainHeight,
  driveHeightAt,
  riverAt,
  roadAt,
} from "../world/world.js";
import { makeGround } from "./environment/terrain.js";
import { makeWater, buildCrossings } from "./environment/water.js";
import { createCrashEffect, createSplashEffect, createFireworks } from "./effects.js";
import { createAtmosphere } from "./environment/atmosphere.js";
import { buildLandmark } from "./environment/landmarks.js";
import { buildScenery, obstacleIndex } from "./environment/scenery.js";
import { PALETTE } from "./palette.js";
import { makeCar } from "./car-model.js";
import { makeTrails } from "./trails.js";
import { createMoonShadow } from "./moon-shadow.js";
import { createLightPool } from "./light-pool.js";
import { createResolutionGovernor } from "./resolution-governor.js";

const clamp = THREE.MathUtils.clamp;
const FALLBACK_SHADOW_SIZE = 1024;
const MIN_VIEW_PITCH_SINE = 0.5;
const FALLBACK_REFRESH_HZ = 60;

export function createScene(canvas, landmarks, { quality = "balanced" } = {}) {
  quality = Object.hasOwn(GRAPHICS_PROFILES, quality) ? quality : "balanced";
  let profile = GRAPHICS_PROFILES[quality];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.ground);
  scene.fog = new THREE.Fog(PALETTE.ground, 280, 780);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: profile.antialias,
    powerPreference: "default",
  });
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug");
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = profile.shadows;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.add(new THREE.HemisphereLight("#c2d7ed", "#62584c", 1.35));
  const moon = new THREE.DirectionalLight("#d7e0e5", 2.7);
  moon.castShadow = true;
  moon.shadow.normalBias = 0.12;
  const moonShadow = createMoonShadow(moon);
  moonShadow.setMapSize(profile.shadowSize || FALLBACK_SHADOW_SIZE);
  scene.add(moon, moon.target);
  const lightPool = createLightPool(scene, profile.pointLights);
  const lightFocus = new THREE.Vector3();
  const routes = ROUTES;
  const isRoad = createRoadQuery(landmarks);
  const groundReady = makeGround(scene, routes, landmarks);
  const batch = createBatch(scene);
  const updateWater = makeWater(scene, batch);
  buildCrossings(scene, batch, lightPool);
  landmarks.forEach((sight) => buildLandmark(batch, sight, lightPool));
  const scenery = buildScenery(batch, landmarks, isRoad, routes, lightPool);
  const atmosphere = createAtmosphere(scene, batch, landmarks, lightPool);
  const obstacles = [...landmarks, ...atmosphere.obstacles, ...scenery];
  const obstaclesNear = obstacleIndex(obstacles);
  batch.finish();
  const car = makeCar(scene);
  const crashEffect = createCrashEffect(scene, lightPool);
  const splashEffect = createSplashEffect(scene),
    fireworks = createFireworks(scene);
  const updateTrails = makeTrails(scene);
  const rings = landmarks.map((sight) => {
    const material = new THREE.MeshBasicMaterial({
      color: sight.color,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.3, 5.44, 40), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(sight.marker[0], sight.elevation + 0.13, sight.marker[1]);
    scene.add(ring);
    return ring;
  });
  const camera = new THREE.OrthographicCamera(-84, 84, 58, -58, 0.1, 1000);
  const cameraRig = createCameraRig(camera);
  const target = new THREE.Vector3();
  const lookAhead = new THREE.Vector3(0, 0, 10);
  const projection = new THREE.Vector3();
  const viewDirection = new THREE.Vector3();
  const groundViewRadius = () => {
    camera.getWorldDirection(viewDirection);
    const pitchSine = Math.max(Math.abs(viewDirection.y), MIN_VIEW_PITCH_SINE);
    const worldPerPixel = (camera.right * 2) / width;
    const sideShift = Math.abs(camera.view?.offsetX ?? 0) * worldPerPixel;
    return Math.hypot(camera.top / pitchSine, camera.right + sideShift);
  };
  const labelHeights = new Map(
    landmarks.map((sight) => [`${sight.x},${sight.z}`, terrainHeight(sight.x, sight.z)]),
  );
  const sceneMaterials = () => {
    const materials = new Set();
    scene.traverse((object) => {
      const entries = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of entries) if (material) materials.add(material);
    });
    return materials;
  };
  const lightingVariants = () => {
    const variants = new Map();
    for (const { shadows, pointLights } of [...Object.values(GRAPHICS_PROFILES), profile]) {
      const key = `${shadows}:${pointLights}`;
      variants.delete(key);
      variants.set(key, { shadows, pointLights });
    }
    return variants.values();
  };
  const governor = createResolutionGovernor();
  let width = 0,
    height = 0,
    elapsed = 0,
    fullPixelRatio = 1;
  const minResolutionScale = () => Math.min(1, profile.minPixelRatio / fullPixelRatio);
  const applyPixelRatio = () =>
    renderer.setPixelRatio(fullPixelRatio * Math.max(governor.scale, minResolutionScale()));
  const resize = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    fullPixelRatio = Math.min(
      window.devicePixelRatio || 1,
      profile.pixelRatio,
      Math.sqrt(profile.maxPixels / (width * height)),
    );
    governor.settle();
    applyPixelRatio();
    renderer.setSize(width, height, false);
    cameraRig.resize(width, height);
  };
  const followMoonShadow = () => {
    if (moonShadow.follow(cameraRig.focus, groundViewRadius()))
      renderer.shadowMap.needsUpdate = true;
  };
  resize();
  cameraRig.snap(new THREE.Vector3(SPAWN.x, driveHeightAt(SPAWN.x, SPAWN.z) + 2, SPAWN.z + 10));
  return {
    scene,
    camera,
    renderer,
    routes,
    isRoad,
    resize,
    cameraRig,
    crashEffect,
    splashEffect,
    fireworks,
    atmosphere,
    obstacles,
    obstaclesNear,
    async prepare() {
      await groundReady;
      try {
        for (const variant of lightingVariants()) {
          renderer.shadowMap.enabled = variant.shadows;
          lightPool.resize(variant.pointLights);
          await renderer.compileAsync(scene, camera);
          if (!variant.shadows) continue;
          // compileAsync never sees the shadow pass depth programs, which are keyed by light count.
          followMoonShadow();
          renderer.shadowMap.needsUpdate = true;
          renderer.render(scene, camera);
        }
      } finally {
        renderer.shadowMap.enabled = profile.shadows;
        lightPool.resize(profile.pointLights);
        if (!profile.shadows) moonShadow.setMapSize(FALLBACK_SHADOW_SIZE);
      }
      const textures = new Set();
      for (const material of sceneMaterials()) {
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
      let batchStart = performance.now();
      for (const texture of textures) {
        renderer.initTexture(texture);
        if (performance.now() - batchStart > 8) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          batchStart = performance.now();
        }
      }
    },
    get quality() {
      return quality;
    },
    async setQuality(next) {
      if (!Object.hasOwn(GRAPHICS_PROFILES, next) || next === quality) return;
      const shadowsChanged = profile.shadows !== GRAPHICS_PROFILES[next].shadows;
      const lightsChanged = lightPool.size !== GRAPHICS_PROFILES[next].pointLights;
      quality = next;
      profile = GRAPHICS_PROFILES[quality];
      renderer.shadowMap.enabled = profile.shadows;
      moonShadow.setMapSize(profile.shadowSize || FALLBACK_SHADOW_SIZE);
      governor.reset();
      resize();
      if (lightsChanged) lightPool.resize(profile.pointLights);
      if (!shadowsChanged && !lightsChanged) return;
      // Three.js keeps the cached program until the material itself is invalidated.
      if (shadowsChanged) for (const material of sceneMaterials()) material.needsUpdate = true;
      await renderer.compileAsync(scene, camera);
    },
    reportFrame(intervalMs, targetIntervalMs = 1000 / Math.min(profile.fps, FALLBACK_REFRESH_HZ)) {
      if (governor.report(intervalMs, targetIntervalMs, minResolutionScale())) applyPixelRatio();
    },
    get pixelRatio() {
      return renderer.getPixelRatio();
    },
    render(state, dt, active, reducedMotion, view = {}) {
      elapsed += dt;
      car.group.visible = !view.crashed;
      car.shadow.visible = !view.crashed;
      car.group.position.set(state.x, state.y, state.z);
      // Physics heading and Three.js Y rotation have opposite signs for a car facing -Z.
      car.group.rotation.set(state.pitch, -state.heading, state.roll, "YXZ");
      car.body.rotation.z = reducedMotion
        ? 0
        : clamp(state.yaw * state.speed * 0.002, -0.065, 0.065);
      car.body.rotation.x = reducedMotion
        ? 0
        : Math.sin(elapsed * 26) * Math.min(state.speed / 2000, 0.015);
      car.body.position.y = reducedMotion ? 0 : state.suspension;
      const headlightsOn = state.grounded && !state.inWater && !view.parked && !view.crashed;
      car.group.updateMatrix();
      for (const headlight of car.headlights) {
        headlight.light.position.copy(headlight.position).applyMatrix4(car.group.matrix);
        headlight.light.target.position.copy(headlight.target).applyMatrix4(car.group.matrix);
        headlight.light.intensity = headlightsOn ? headlight.intensity : 0;
      }
      car.setLamps(!view.parked);
      const ground = driveHeightAt(state.x, state.z, state.y + 0.7),
        clearance = Math.max(0, state.y - ground);
      const water = riverAt(state.x, state.z);
      car.shadow.position.set(
        state.x,
        Math.max(ground, water && water.distance < water.width ? water.y : ground) + 0.12,
        state.z,
      );
      car.shadow.rotation.set(-Math.PI / 2, 0, state.heading);
      car.shadow.scale.setScalar(1 + Math.min(clearance, 15) * 0.025);
      car.shadow.material.opacity = 0.48 / (1 + clearance * 0.08);
      car.wheels.forEach(({ wheel, steering, front }) => {
        wheel.rotation.x -=
          (state.speed *
            dt *
            (state.vx * Math.sin(state.heading) - state.vz * Math.cos(state.heading) < 0
              ? -1
              : 1)) /
          0.51;
        if (front) steering.rotation.y = -state.steer * 0.45;
      });
      const lead = 10 + Math.min(state.speed * 0.55, 17);
      const moving = state.speed > 2;
      target.set(
        (moving ? state.vx / state.speed : Math.sin(state.heading)) * lead,
        0,
        (moving ? state.vz / state.speed : -Math.cos(state.heading)) * lead,
      );
      lookAhead.lerp(target, reducedMotion ? 1 : 1 - Math.exp(-2.8 * dt));
      const road = roadAt(state.x, state.z);
      const groundFocus = road && road.distance < 20 ? road.y : ground;
      const cameraHeight = state.grounded ? groundFocus : Math.max(groundFocus, state.y - 6);
      target.set(state.x + lookAhead.x, cameraHeight + 2, state.z + lookAhead.z);
      cameraRig.update(target, dt, { ...view, car: state }, reducedMotion);
      followMoonShadow();
      updateTrails(state, reducedMotion ? 0 : dt, active && !reducedMotion);
      crashEffect.update(dt);
      splashEffect.update(dt);
      fireworks.update(dt);
      atmosphere.update(dt, reducedMotion, state);
      if (!reducedMotion && dt) updateWater(dt);
      lightPool.update(lightFocus.set(state.x, state.y, state.z), dt, reducedMotion);
      rings.forEach((ring, index) => {
        const checkpoint = landmarks[index] === view.checkpoint;
        ring.material.opacity = checkpoint
          ? 0.9
          : reducedMotion
            ? 0.6
            : 0.45 + Math.sin(elapsed * 1.7 + index) * 0.12;
        ring.scale.setScalar(checkpoint ? 1.1 : 1);
      });
      renderer.render(scene, camera);
    },
    project(x, y, z, absolute = false, out = { x: 0, y: 0, visible: false }) {
      const base = absolute ? 0 : (labelHeights.get(`${x},${z}`) ?? terrainHeight(x, z));
      projection.set(x, base + y, z).project(camera);
      out.x = ((projection.x + 1) * width) / 2;
      out.y = ((1 - projection.y) * height) / 2;
      out.visible =
        projection.z > -1 &&
        projection.z < 1 &&
        Math.abs(projection.x) < 1.1 &&
        Math.abs(projection.y) < 1.1;
      return out;
    },
    snapCamera(state) {
      lookAhead.set(Math.sin(state.heading) * 10, 0, -Math.cos(state.heading) * 10);
      target.set(state.x + lookAhead.x, state.y + 2, state.z + lookAhead.z);
      cameraRig.snap(target);
      lightPool.snap();
    },
  };
}
