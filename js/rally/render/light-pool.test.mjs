import test from "node:test";
import assert from "node:assert/strict";
import { getHeapStatistics } from "node:v8";
import { Vector3 } from "../../vendor/three/three.module.min.js";
import { createLightPool } from "./light-pool.js";

const FRAME = 1 / 60;
const WARM_UP_FRAMES = 20000;
const MEASURED_ROUNDS = 5;
const MEASURED_FRAMES = 30000;
const BYTES_PER_FRAME_BUDGET = 2;
const LAMP = { color: "#ffd9a0", intensity: 20, distance: 14, decay: 1.6 };

function fakeScene() {
  const children = new Set();
  let additions = 0;
  return {
    add(object) {
      children.add(object);
      additions++;
    },
    remove(object) {
      children.delete(object);
    },
    get lights() {
      return [...children];
    },
    get additions() {
      return additions;
    },
  };
}

const run = (pool, focus, seconds) => {
  for (let elapsed = 0; elapsed < seconds; elapsed += FRAME) pool.update(focus, FRAME);
};
const litAt = (scene, x) => scene.lights.filter((light) => light.intensity > 0 && light.position.x === x);

test("the nearest sources inside the activation radius get the lights, transient priority first", () => {
  const scene = fakeScene();
  const pool = createLightPool(scene, 2, { activationRadius: 50 });
  for (const x of [40, 5, 20, 70, 12]) pool.register({ ...LAMP, position: new Vector3(x, 0, 0) });
  const focus = new Vector3();
  run(pool, focus, 1);
  assert.deepEqual(
    scene.lights.filter((light) => light.intensity > 0).map((light) => light.position.x).sort((a, b) => a - b),
    [5, 12],
  );
  const flash = pool.register({ ...LAMP, position: new Vector3(45, 0, 0), priority: 1, fadeSeconds: 0.05 });
  run(pool, focus, 1);
  assert.equal(litAt(scene, 45).length, 1);
  assert.equal(litAt(scene, 5).length, 1);
  assert.equal(litAt(scene, 12).length, 0);
  flash.remove();
  run(pool, focus, 1);
  assert.equal(litAt(scene, 45).length, 0);
  assert.equal(litAt(scene, 12).length, 1);
});

test("the light count stays fixed while sources come, go and move", () => {
  const scene = fakeScene();
  const pool = createLightPool(scene, 3);
  assert.equal(scene.lights.length, 3);
  const moving = new Vector3();
  pool.register({ ...LAMP, position: (target) => target.copy(moving) });
  const focus = new Vector3();
  for (let step = 0; step < 600; step++) {
    moving.set(Math.sin(step / 30) * 80, 0, 0);
    focus.set(step % 200, 0, 0);
    const transient = pool.register({ ...LAMP, position: new Vector3(step % 90, 0, 0), priority: 1 });
    pool.update(focus, FRAME);
    if (step % 3) transient.remove();
  }
  assert.equal(scene.lights.length, 3);
  assert.equal(scene.additions, 3);
  assert.ok(scene.lights.every((light) => light.visible && !light.castShadow));
  pool.resize(1);
  assert.equal(scene.lights.length, 1);
});

test("a light fades out before it moves to another source and the newcomer fades in", () => {
  const scene = fakeScene();
  const pool = createLightPool(scene, 1, { activationRadius: 200 });
  pool.register({ ...LAMP, position: new Vector3(0, 0, 0) });
  pool.register({ ...LAMP, position: new Vector3(100, 0, 0) });
  const focus = new Vector3(10, 0, 0);
  run(pool, focus, 1);
  const [light] = scene.lights;
  assert.equal(light.position.x, 0);
  assert.equal(light.intensity, LAMP.intensity);
  focus.set(90, 0, 0);
  let previous = light.intensity;
  for (let frame = 0; frame < 120; frame++) {
    const before = light.position.x;
    pool.update(focus, FRAME);
    if (light.position.x === 0) assert.ok(light.intensity <= previous, "fades out in place");
    else if (before === 0) {
      assert.ok(previous < LAMP.intensity * 0.02, "left only once dark");
      assert.equal(light.intensity, 0, "arrives dark");
    } else assert.ok(light.intensity - previous <= LAMP.intensity * 0.1, "fades in without a pop");
    previous = light.intensity;
  }
  assert.equal(light.position.x, 100);
  assert.equal(light.intensity, LAMP.intensity);
});

test("a snap hands the lights over without a fade", () => {
  const scene = fakeScene();
  const pool = createLightPool(scene, 1, { activationRadius: 30 });
  pool.register({ ...LAMP, position: new Vector3(0, 0, 0) });
  pool.register({ ...LAMP, position: new Vector3(500, 0, 0) });
  const focus = new Vector3(1, 0, 0);
  pool.update(focus, FRAME);
  const [light] = scene.lights;
  assert.equal(light.position.x, 0);
  assert.equal(light.intensity, LAMP.intensity);
  focus.set(499, 0, 0);
  pool.snap();
  pool.update(focus, FRAME);
  assert.equal(light.position.x, 500);
  assert.equal(light.intensity, LAMP.intensity);
});

test("nearly equidistant sources do not trade the light back and forth", () => {
  const scene = fakeScene();
  const pool = createLightPool(scene, 1);
  pool.register({ ...LAMP, position: new Vector3(-10, 0, 0) });
  pool.register({ ...LAMP, position: new Vector3(10, 0, 0) });
  const focus = new Vector3(-1, 0, 0);
  run(pool, focus, 1);
  focus.set(0.5, 0, 0);
  run(pool, focus, 1);
  assert.equal(scene.lights[0].position.x, -10);
});

test("updating allocates nothing once warm", () => {
  const scene = fakeScene();
  const pool = createLightPool(scene, 4);
  const cabin = new Vector3(3, 8, 3);
  pool.register({ ...LAMP, position: (target) => target.copy(cabin) });
  for (let index = 0; index < 30; index++)
    pool.register({ ...LAMP, flicker: 0.2, position: new Vector3((index * 37) % 200, 0, (index * 53) % 200) });
  const focus = new Vector3();
  const step = (frame) => {
    focus.set((frame * 0.7) % 200, 0, (frame * 0.3) % 200);
    pool.update(focus, FRAME);
  };
  for (let frame = 0; frame < WARM_UP_FRAMES; frame++) step(frame);
  const growths = [];
  for (let round = 0; round < MEASURED_ROUNDS; round++) {
    const heapBefore = getHeapStatistics().used_heap_size;
    for (let frame = 0; frame < MEASURED_FRAMES; frame++) step(frame);
    growths.push(getHeapStatistics().used_heap_size - heapBefore);
  }
  // A round interrupted by a collection shrinks the heap and says nothing about allocation.
  const undisturbed = growths.filter((growth) => growth >= 0);
  assert.ok(undisturbed.length > 0, `every round was collected: ${growths}`);
  assert.ok(Math.min(...undisturbed) < MEASURED_FRAMES * BYTES_PER_FRAME_BUDGET, `heap grew ${growths} bytes`);
});
