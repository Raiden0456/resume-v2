import test from "node:test";
import assert from "node:assert/strict";
import { RallyFrameLoop } from "./frame-loop.js";
import { loadGraphicsQuality, saveGraphicsQuality } from "./graphics-profiles.js";
import { createCarState, stepCar, FIXED_STEP } from "../sim/physics.js";

const WARM_UP_FRAMES = 61;

function harness(draw = () => {}) {
  const callbacks = new Map(), frames = [];
  let sequence = 0;
  const loop = new RallyFrameLoop((time, dt) => { frames.push({ time, dt }); draw(time, dt); }, callback => {
    callbacks.set(++sequence, callback); return sequence;
  }, id => callbacks.delete(id));
  return { loop, frames, callbacks, tick(time) {
    const pending = [...callbacks.values()]; callbacks.clear();
    pending.forEach(callback => callback(time));
  } };
}

function jitter(seed) {
  let state = seed;
  return (amplitude) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return (state / 2 ** 32 - 0.5) * 2 * amplitude;
  };
}

test("renders every divisor-th refresh on common displays without changing driving time", () => {
  const seconds = 10;
  const reference = createCarState();
  for (let i = 0; i < seconds / FIXED_STEP; i++) stepCar(reference, { throttle: 1 }, FIXED_STEP);
  const divisors = { 30: { 60: 2, 75: 2, 90: 3, 120: 4, 165: 5 }, 60: { 60: 1, 75: 1, 90: 1, 120: 2, 144: 2, 165: 2 }, 120: { 60: 1, 120: 1, 144: 1, 240: 2 } };
  for (const [fps, displays] of Object.entries(divisors)) for (const [refresh, divisor] of Object.entries(displays)) {
    const car = createCarState();
    let accumulator = 0, steps = 0;
    const h = harness((_, dt) => {
      accumulator += dt;
      while (accumulator + 1e-9 >= FIXED_STEP) {
        stepCar(car, { throttle: 1 }, FIXED_STEP);
        accumulator -= FIXED_STEP; steps++;
      }
    });
    h.loop.setRate(Number(fps));
    for (let i = 0; i <= refresh * seconds; i++) h.tick(i * 1000 / refresh);
    const expected = refresh * seconds / divisor;
    assert.ok(Math.abs(h.frames.length - expected) <= 2, `${fps} FPS on ${refresh} Hz: ${h.frames.length} frames, expected ${expected}`);
    assert.equal(h.loop.divisor, divisor, `${fps} FPS on ${refresh} Hz`);
    assert.ok(Math.abs(steps - seconds / FIXED_STEP) <= 12, `${fps} FPS on ${refresh} Hz: ${steps} steps`);
    assert.equal(h.callbacks.size, 1, "there is only one animation callback pending");
    if (refresh % Number(fps) === 0) {
      assert.equal(steps, seconds / FIXED_STEP);
      assert.deepEqual(car, reference);
    }
  }
});

test("jittered timestamps never skip a refresh at divisor 1 and still give even steps", () => {
  for (const [refresh, fps] of [[60, 60], [90, 60], [120, 120], [144, 120]]) {
    const noise = jitter(refresh), h = harness(), ticks = refresh * 10;
    h.loop.setRate(fps);
    for (let i = 0; i < ticks; i++) h.tick(1000 + i * 1000 / refresh + noise(0.6));
    assert.equal(h.frames.length, ticks, `${refresh} Hz skipped ${ticks - h.frames.length} refreshes`);
    const steady = h.frames.slice(WARM_UP_FRAMES);
    for (const frame of steady) assert.ok(Math.abs(frame.dt - 1 / refresh) < 5e-5, `${refresh} Hz: uneven step ${frame.dt}`);
    assert.ok(new Set(steady.map(frame => frame.dt)).size <= ticks / 60, `${refresh} Hz: the step changes at most once per window`);
    const driven = h.frames.reduce((sum, frame) => sum + frame.dt, 0);
    assert.ok(Math.abs(driven - 10) < 0.05, `${refresh} Hz drove ${driven} s in 10 s`);
  }
});

test("jitter at a divisor above 1 keeps an even cadence", () => {
  const noise = jitter(7), h = harness();
  h.loop.setRate(60);
  for (let i = 0; i < 1200; i++) h.tick(i * 1000 / 120 + noise(1));
  assert.ok(Math.abs(h.frames.length - 600) <= 1, `${h.frames.length} frames`);
  for (const frame of h.frames.slice(WARM_UP_FRAMES)) assert.ok(Math.abs(frame.dt - 1 / 60) < 1e-4);
});

test("a refresh rate on a divisor boundary does not flip between two caps", () => {
  const noise = jitter(3), h = harness();
  h.loop.setRate(30);
  const divisors = new Set();
  for (let i = 0; i < 1440; i++) {
    h.tick(i * 1000 / 144 + noise(0.5));
    if (i > WARM_UP_FRAMES) divisors.add(h.loop.divisor);
  }
  assert.equal(divisors.size, 1);
});

test("a dropped refresh passes real elapsed time through instead of the snapped step", () => {
  const h = harness();
  h.loop.setRate(60);
  for (let i = 0; i < 30; i++) h.tick(i * 1000 / 60);
  h.tick(31 * 1000 / 60);
  assert.ok(Math.abs(h.frames.at(-1).dt - 2 / 60) < 1e-9);
  h.tick(32 * 1000 / 60);
  assert.ok(Math.abs(h.frames.at(-1).dt - 1 / 60) < 1e-9);
});

test("changing the cap while running keeps the clock continuous", () => {
  const h = harness();
  h.loop.setRate(60);
  for (let i = 0; i < 30; i++) h.tick(i * 1000 / 60);
  h.loop.setRate(30);
  for (let i = 30; i < 40; i++) h.tick(i * 1000 / 60);
  assert.equal(h.frames.length, 35);
  assert.ok(Math.abs(h.frames.at(-1).dt - 1 / 30) < 1e-9);
  assert.ok(h.frames.slice(1).every(frame => frame.dt > 0));
});

test("suspending cancels all work; resuming excludes paused time", () => {
  const h = harness();
  h.loop.setRate(30); h.tick(0); h.tick(100 / 3);
  h.loop.setRate(0);
  assert.equal(h.callbacks.size, 0);
  h.tick(60000);
  assert.equal(h.frames.length, 2);
  h.loop.setRate(30); h.tick(60000);
  assert.equal(h.frames.at(-1).dt, 0);
  h.tick(60000 + 100 / 3);
  assert.ok(Math.abs(h.frames.at(-1).dt - 1 / 30) < 1e-9);
  assert.ok(Math.abs(h.loop.refreshHz - 30) < 1e-6, "the pause is not measured as a refresh interval");
});

test("still-view invalidation draws once and can be cancelled before hiding", () => {
  const h = harness();
  h.loop.invalidate(); h.loop.invalidate();
  assert.equal(h.callbacks.size, 1);
  h.tick(1000);
  assert.deepEqual(h.frames, [{ time: 1000, dt: 0 }]);
  assert.equal(h.callbacks.size, 0);
  h.loop.invalidate(); h.loop.setRate(0);
  assert.equal(h.callbacks.size, 0);
});

test("invalidating a running loop keeps the divisor cadence", () => {
  const refreshMs = 1000 / 60, h = harness();
  h.loop.setRate(30);
  for (let i = 0; i < 240; i++) {
    if (i % 13 === 0) h.loop.invalidate();
    h.tick(i * refreshMs);
  }
  for (let i = 1; i < h.frames.length; i++) {
    assert.ok(Math.abs(h.frames[i].time - h.frames[i - 1].time - 2 * refreshMs) < 1e-6, `gap before frame ${i}`);
    assert.ok(Math.abs(h.frames[i].dt - 1 / 30) < 1e-9, `dt of frame ${i}`);
  }
});

test("a callback can suspend itself without scheduling another frame", () => {
  const h = harness(() => h.loop.setRate(0));
  h.loop.setRate(60); h.tick(0);
  assert.equal(h.frames.length, 1);
  assert.equal(h.callbacks.size, 0);
});

test("a long stall bounds physics catch-up work", () => {
  const h = harness();
  h.loop.setRate(30); h.tick(0); h.tick(5000);
  assert.equal(h.frames.at(-1).dt, 0.1);
  h.tick(5000 + 100 / 3);
  assert.ok(Math.abs(h.frames.at(-1).dt - 1 / 30) < 1e-9);
});

test("graphics preferences default to balanced and tolerate unavailable or stale storage", () => {
  let value;
  const storage = { getItem: () => value, setItem: (_, next) => { value = next; } };
  assert.equal(loadGraphicsQuality(storage), "balanced");
  saveGraphicsQuality(storage, "eco");
  assert.equal(loadGraphicsQuality(storage), "eco");
  value = "__proto__";
  assert.equal(loadGraphicsQuality(storage), "balanced");
  const blocked = { getItem() { throw Error("Unavailable"); }, setItem() { throw Error("Unavailable"); } };
  assert.equal(loadGraphicsQuality(blocked), "balanced");
  assert.doesNotThrow(() => saveGraphicsQuality(blocked, "high"));
});
