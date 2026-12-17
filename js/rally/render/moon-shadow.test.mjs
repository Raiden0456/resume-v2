import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../../vendor/three/three.module.min.js";
import { createMoonShadow, SHADOW_RANGE } from "./moon-shadow.js";

const MAP_SIZE = 1024;
const TEXEL = (SHADOW_RANGE * 2) / MAP_SIZE;

function shadowTexelOffset(moon, point) {
  moon.updateMatrixWorld(true);
  moon.target.updateMatrixWorld(true);
  moon.shadow.updateMatrices(moon);
  const projected = point.clone().applyMatrix4(moon.shadow.matrix);
  return [projected.x * MAP_SIZE, projected.y * MAP_SIZE];
}

test("the cached shadow map is reused until the view leaves its margin", () => {
  const moon = new THREE.DirectionalLight();
  const shadow = createMoonShadow(moon);
  shadow.setMapSize(MAP_SIZE);
  const focus = new THREE.Vector3(40, 12, -30);
  assert.equal(shadow.follow(focus, 100), true);
  const direction = moon.target.position.clone().sub(moon.position).normalize();
  assert.equal(shadow.follow(focus.clone().add(new THREE.Vector3(60, 0, 0)), 100), false);
  assert.equal(shadow.follow(focus.clone().add(new THREE.Vector3(90, 0, 0)), 100), true);
  assert.ok(moon.target.position.clone().sub(moon.position).normalize().distanceTo(direction) < 1e-9);
  assert.equal(shadow.follow(focus.clone().add(new THREE.Vector3(90, 0, 0)), 100), false);
  shadow.setMapSize(MAP_SIZE);
  assert.equal(shadow.follow(focus.clone().add(new THREE.Vector3(90, 0, 0)), 100), true);
});

test("recentring moves the map by whole texels so static shadows do not shimmer", () => {
  const moon = new THREE.DirectionalLight();
  const shadow = createMoonShadow(moon);
  shadow.setMapSize(MAP_SIZE);
  const anchor = new THREE.Vector3(3.3, 7.1, -9.7);
  shadow.follow(new THREE.Vector3(0.123, 4.56, 7.89), 100);
  assert.ok(shadow.centre.distanceTo(new THREE.Vector3(0.123, 4.56, 7.89)) < TEXEL * 2);
  const before = shadowTexelOffset(moon, anchor);
  shadow.follow(new THREE.Vector3(131.77, 20.2, -64.4), 100);
  const after = shadowTexelOffset(moon, anchor);
  for (const axis of [0, 1]) {
    const shift = after[axis] - before[axis];
    assert.ok(Math.abs(shift - Math.round(shift)) < 1e-6);
  }
});

test("a view wider than the map still recentres in coarse steps", () => {
  const moon = new THREE.DirectionalLight();
  const shadow = createMoonShadow(moon);
  shadow.setMapSize(MAP_SIZE);
  const focus = new THREE.Vector3();
  shadow.follow(focus, SHADOW_RANGE * 2);
  assert.equal(shadow.follow(new THREE.Vector3(4, 0, 0), SHADOW_RANGE * 2), false);
  assert.equal(shadow.follow(new THREE.Vector3(12, 0, 0), SHADOW_RANGE * 2), true);
});
