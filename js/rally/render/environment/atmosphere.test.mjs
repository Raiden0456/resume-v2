import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../../../vendor/three/three.module.min.js";
import { createAtmosphere } from "./atmosphere.js";
import { createCrashEffect } from "../effects.js";
import { isGlow } from "../glow.js";
import { createLightPool } from "../light-pool.js";

const POOL_SIZE = 2;
const FRAME = 1 / 60;

function collect(scene, matches) {
  const found = [];
  scene.traverse(object => { if (matches(object)) found.push(object); });
  return found;
}
const lightCount = scene => collect(scene, object => object.isLight).length;

function atmosphereScene(t) {
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  const scene = new THREE.Scene();
  const lightPool = createLightPool(scene, POOL_SIZE);
  const atmosphere = createAtmosphere(scene, { absolute() {} }, [], lightPool);
  return { scene, atmosphere, lightPool };
}

test("lamp glows are culled by distance while the renderer light count stays fixed", t => {
  const { scene, atmosphere, lightPool } = atmosphereScene(t);
  assert.equal(lightCount(scene), POOL_SIZE);
  const glows = scene.children.filter(isGlow);
  assert.equal(glows.length, 2);
  for (const still of [false, true]) {
    atmosphere.update(1 / 60, still, { x: 10000, z: 10000 });
    assert.ok(glows.every(glow => !glow.visible));
    for (const glow of glows) {
      atmosphere.update(1 / 60, still, glow.position);
      assert.equal(glow.visible, true);
      assert.ok(glow.material.opacity > 0);
      const opacity = glow.material.opacity;
      atmosphere.update(0, still, glow.position);
      assert.equal(glow.material.opacity, opacity, "a redraw preserves the current flicker");
      lightPool.update(glow.position, FRAME, still);
    }
    assert.equal(lightCount(scene), POOL_SIZE);
  }
});

test("the cabin glow and its pooled light ride with the swaying cabin", t => {
  const { scene, atmosphere, lightPool } = atmosphereScene(t);
  const cabin = scene.children.find(object => object.isGroup && object.children.some(isGlow));
  assert.ok(cabin);
  const glow = cabin.children.find(isGlow);
  let previous;
  for (const dt of [0.3, 0.4]) {
    atmosphere.update(dt, false, cabin.position);
    scene.updateMatrixWorld(true);
    const actual = glow.getWorldPosition(new THREE.Vector3());
    assert.ok(actual.distanceTo(cabin.localToWorld(new THREE.Vector3(0, -3.1, 0))) < 1e-9);
    if (previous) assert.ok(actual.distanceTo(previous) > 0.01);
    previous = actual;
    lightPool.update(cabin.position, dt);
    const lights = collect(scene, object => object.isPointLight);
    assert.ok(lights.some(light => light.position.distanceTo(actual) < 1e-9));
  }
  atmosphere.update(1 / 60, false, { x: 10000, z: 10000 });
  assert.equal(cabin.visible, false);
  atmosphere.update(0, true, cabin.position);
  assert.equal(cabin.visible, true);
});

test("crashing lights the flash from the pool without adding lights, then releases it", () => {
  const scene = new THREE.Scene(),
    lightPool = createLightPool(scene, 1),
    effect = createCrashEffect(scene, lightPool);
  const [pooled] = collect(scene, object => object.isPointLight);
  assert.equal(lightCount(scene), 1);
  const [flash] = collect(scene, isGlow);
  assert.equal(flash.material.opacity, 0);
  for (const still of [false, true]) {
    const car = { x: 12, y: 4, z: -7 };
    effect.explode(car, still);
    assert.deepEqual(flash.getWorldPosition(new THREE.Vector3()).toArray(), [12, 5, -7]);
    assert.equal(flash.material.opacity > 0, !still);
    for (let frame = 0; frame < 2; frame++) lightPool.update(flash.parent.position, FRAME, still);
    assert.equal(pooled.intensity > 0, !still);
    if (!still) assert.deepEqual(pooled.position.toArray(), [12, 5, -7]);
    effect.update(1);
    assert.equal(flash.material.opacity, 0);
    assert.equal(flash.parent.visible, false);
    effect.explode(car, still);
    effect.clear();
    assert.equal(flash.material.opacity, 0, "clearing during the flash extinguishes it");
    for (let frame = 0; frame < 10; frame++) lightPool.update(flash.parent.position, FRAME, still);
    assert.equal(pooled.intensity, 0);
    assert.equal(lightCount(scene), 1);
  }
});
