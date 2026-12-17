import test from "node:test";
import assert from "node:assert/strict";
import {
  AXIS,
  BUTTON,
  BUTTON_COUNT,
  STICK_DEADZONE,
  applyDeadzone,
  readControl,
  steerCurve,
  stickSteer,
} from "./mapping.js";
import { createCarState, stepCar, FIXED_STEP, TOP_SPEED } from "../../sim/physics.js";

const FLAT = { heightAt: () => 0, onRoad: true };
const CRUISE_SPEED = 12;

function fakePad({ axes = [0, 0, 0, 0], held = {} } = {}) {
  const buttons = Array.from({ length: BUTTON_COUNT }, () => ({ pressed: false, value: 0 }));
  for (const [name, value] of Object.entries(held))
    buttons[BUTTON[name]] = { pressed: value > 0, value };
  return { axes, buttons };
}

function drive(car, input, seconds) {
  for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) stepCar(car, input, FIXED_STEP, FLAT);
  return car;
}

function cruisingCar() {
  const car = createCarState({ x: 0, z: 0, heading: 0 }, FLAT.heightAt);
  car.vz = -CRUISE_SPEED;
  return car;
}

function yawRateAt(steer) {
  const car = cruisingCar();
  const headingBefore = car.heading;
  const seconds = 0.5;
  drive(car, { throttle: 0.3, steer, handbrake: false }, seconds);
  return (car.heading - headingBefore) / seconds;
}

test("the deadzone swallows stick drift and rescales the rest to the full range", () => {
  assert.equal(applyDeadzone(0, STICK_DEADZONE), 0);
  assert.equal(applyDeadzone(STICK_DEADZONE, STICK_DEADZONE), 0);
  assert.equal(applyDeadzone(-STICK_DEADZONE * 0.9, STICK_DEADZONE), 0);
  assert.equal(applyDeadzone(NaN, STICK_DEADZONE), 0);
  assert.equal(applyDeadzone(1, STICK_DEADZONE), 1);
  assert.equal(applyDeadzone(-1.2, STICK_DEADZONE), -1);
  const justOutside = applyDeadzone(STICK_DEADZONE + 0.01, STICK_DEADZONE);
  assert.ok(justOutside > 0 && justOutside < 0.02);
});

test("the steering curve is odd, monotonic, gentle near the centre and full at the stop", () => {
  assert.equal(steerCurve(0), 0);
  assert.equal(steerCurve(1), 1);
  assert.equal(steerCurve(-1), -1);
  assert.equal(steerCurve(3), 1);
  let previous = 0;
  for (let value = 0.05; value <= 1.0001; value += 0.05) {
    const curved = steerCurve(value);
    assert.ok(curved > previous);
    assert.ok(curved <= value + 1e-9);
    assert.ok(Math.abs(steerCurve(-value) + curved) < 1e-12);
    previous = curved;
  }
  assert.ok(steerCurve(0.5) > 0.25 && steerCurve(0.5) < 0.45);
  assert.equal(stickSteer(STICK_DEADZONE / 2), 0);
});

test("a pad maps to a clamped control sample and reports when it is idle", () => {
  const control = { throttle: 0, steer: 0, handbrake: false };
  assert.equal(readControl(fakePad({ axes: [0.05, 0, 0, 0] }), control), false);
  assert.deepEqual(control, { throttle: 0, steer: 0, handbrake: false });

  const axes = [0, 0, 0, 0];
  axes[AXIS.steer] = -1;
  assert.equal(readControl(fakePad({ axes, held: { rightTrigger: 1, a: 1 } }), control), true);
  assert.deepEqual(control, { throttle: 1, steer: -1, handbrake: true });

  readControl(fakePad({ held: { leftTrigger: 1, rightTrigger: 0.5, right: 1 } }), control);
  assert.ok(control.throttle < 0 && control.throttle >= -1);
  assert.equal(control.steer, 1);
  assert.equal(control.handbrake, false);

  readControl(fakePad({ held: { rightBumper: 1 } }), control);
  assert.equal(control.handbrake, true);
  assert.equal(readControl({ axes: [], buttons: [] }, control), false);
});

test("half steering turns the real car proportionally gentler than full lock", () => {
  const quarter = yawRateAt(0.25),
    half = yawRateAt(0.5),
    full = yawRateAt(1);
  assert.ok(quarter > 0 && half > quarter && full > half);
  assert.ok(half / full > 0.35 && half / full < 0.65, `half/full yaw ratio ${half / full}`);
  assert.ok(quarter / half > 0.35 && quarter / half < 0.65, `quarter/half yaw ratio ${quarter / half}`);
  assert.ok(Math.abs(yawRateAt(-0.5) + half) < 1e-6);
});

test("a held analog throttle settles at a steady speed below top speed", () => {
  const settle = (throttle) => {
    const car = drive(createCarState({ x: 0, z: 0, heading: 0 }, FLAT.heightAt), { throttle, steer: 0, handbrake: false }, 20);
    const settled = car.speed;
    let lowest = settled,
      highest = settled;
    for (let i = 0; i < 5 / FIXED_STEP; i++) {
      stepCar(car, { throttle, steer: 0, handbrake: false }, FIXED_STEP, FLAT);
      lowest = Math.min(lowest, car.speed);
      highest = Math.max(highest, car.speed);
    }
    assert.ok(highest - lowest < 0.05, `throttle ${throttle} wanders ${highest - lowest}`);
    return settled;
  };
  const third = settle(0.3),
    half = settle(0.5);
  assert.ok(third > 2 && half > third + 2 && half < TOP_SPEED - 2, `${third} ${half}`);
});
