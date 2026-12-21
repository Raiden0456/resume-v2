import test from "node:test";
import assert from "node:assert/strict";
import { createResolutionGovernor } from "./resolution-governor.js";

const BUDGET = 1000 / 60;
const MIN_SCALE = 0.6;

function run(governor, intervalMs, durationMs, minScale = MIN_SCALE) {
  let changes = 0;
  for (let elapsed = 0; elapsed < durationMs; elapsed += intervalMs)
    if (governor.report(intervalMs, BUDGET, minScale)) changes++;
  return changes;
}

test("a brief hitch does not lower the resolution but a sustained overrun does, in steps", () => {
  const governor = createResolutionGovernor();
  run(governor, BUDGET, 2000);
  assert.equal(run(governor, 33, 300), 0);
  run(governor, BUDGET, 2000);
  assert.equal(governor.scale, 1);
  assert.equal(run(governor, 25, 2000), 1);
  const lowered = governor.scale;
  assert.ok(lowered < 1 && lowered > 0.8);
  run(governor, 25, 60000);
  assert.equal(governor.scale, MIN_SCALE);
});

test("the resolution returns slowly and backs off after a raise that did not hold", () => {
  const governor = createResolutionGovernor();
  run(governor, BUDGET, 1000);
  run(governor, 25, 1500);
  const lowered = governor.scale;
  assert.equal(run(governor, BUDGET, 3000), 0);
  assert.equal(run(governor, BUDGET, 2500), 1);
  assert.equal(governor.scale, 1);
  run(governor, 25, 1500);
  assert.ok(Math.abs(governor.scale - lowered) < 1e-9);
  assert.equal(run(governor, BUDGET, 6000), 0, "the second raise waits twice as long");
  assert.equal(run(governor, BUDGET, 4000), 1);
});

test("pauses, stalls and resizes discard the history instead of reacting to it", () => {
  const governor = createResolutionGovernor();
  run(governor, BUDGET, 1000);
  run(governor, 25, 600);
  governor.report(0, BUDGET, MIN_SCALE);
  assert.equal(run(governor, 25, 1000), 0);
  governor.report(3000, BUDGET, MIN_SCALE);
  assert.equal(run(governor, 25, 1000), 0);
  governor.settle();
  assert.equal(run(governor, 25, 1000), 0);
  assert.equal(governor.scale, 1);
  run(governor, 25, 2000);
  assert.ok(governor.scale < 1);
  governor.reset();
  assert.equal(governor.scale, 1);
});

test("a profile without headroom never changes scale", () => {
  const governor = createResolutionGovernor();
  assert.equal(run(governor, 40, 10000, 1), 0);
  assert.equal(governor.scale, 1);
});
