import test from "node:test";
import assert from "node:assert/strict";
import { landingPulse, textureLevel } from "./rumble.js";

const car = (overrides) => ({ grounded: true, inWater: false, drift: false, slip: 0, wheelspin: 0, ...overrides });

test("the drift and wheelspin texture stays light and stops in the air or in water", () => {
  assert.equal(textureLevel(car()), 0);
  assert.equal(textureLevel(car({ drift: true, slip: 6, grounded: false })), 0);
  assert.equal(textureLevel(car({ wheelspin: 1, inWater: true })), 0);
  const gentle = textureLevel(car({ drift: true, slip: 2.3 })),
    wild = textureLevel(car({ drift: true, slip: 40 }));
  assert.ok(gentle > 0 && gentle < 0.1);
  assert.ok(wild > gentle && wild <= 0.25);
  assert.ok(textureLevel(car({ wheelspin: 1 })) <= 0.25);
  assert.ok(textureLevel(car({ wheelspin: 0.5 })) < textureLevel(car({ wheelspin: 1 })));
});

test("landing rumble scales with the impact and stays short", () => {
  const soft = { ...landingPulse(0.1, {}) },
    hard = { ...landingPulse(1, {}) },
    absurd = landingPulse(9, {});
  assert.ok(soft.strong < hard.strong && soft.milliseconds < hard.milliseconds);
  assert.equal(soft.phoneMilliseconds, 0);
  assert.ok(hard.phoneMilliseconds > 0 && hard.phoneMilliseconds <= 60);
  assert.ok(hard.strong <= 1 && hard.weak <= 1 && hard.milliseconds <= 250);
  assert.deepEqual(absurd, hard);
});
