import test from "node:test";
import assert from "node:assert/strict";
import { createOrbit, VIEW_LIMITS } from "./orbit.js";

const DRIVE_OFFSET = [50, 170, 85];
const LEAD = [6, 2, -9];
const PIVOT = { x: 120, y: 40, z: -30 };
const TOLERANCE = 1e-9;

function begin(orbit) {
  orbit.begin(...DRIVE_OFFSET, ...LEAD, 1);
}

function place(orbit) {
  return orbit.place(PIVOT, {});
}

function viewAxes(placed) {
  const forward = [placed.focusX - placed.x, placed.focusY - placed.y, placed.focusZ - placed.z];
  const length = Math.hypot(...forward);
  const unit = forward.map((value) => value / length);
  const rightLength = Math.hypot(unit[2], unit[0]);
  const right = [-unit[2] / rightLength, 0, unit[0] / rightLength];
  const up = [
    right[1] * unit[2] - right[2] * unit[1],
    right[2] * unit[0] - right[0] * unit[2],
    right[0] * unit[1] - right[1] * unit[0],
  ];
  return { right, up };
}

function screenPoint(placed, point) {
  const { right, up } = viewAxes(placed);
  const delta = [point.x - placed.focusX, point.y - placed.focusY, point.z - placed.focusZ];
  return [
    delta[0] * right[0] + delta[1] * right[1] + delta[2] * right[2],
    delta[0] * up[0] + delta[1] * up[1] + delta[2] * up[2],
  ];
}

test("entering keeps the picture the driving camera had", () => {
  const orbit = createOrbit();
  begin(orbit);
  const placed = place(orbit);
  const rigFocus = { x: PIVOT.x + LEAD[0], y: PIVOT.y + LEAD[1], z: PIVOT.z + LEAD[2] };
  const drivingView = {
    focusX: rigFocus.x,
    focusY: rigFocus.y,
    focusZ: rigFocus.z,
    x: rigFocus.x + DRIVE_OFFSET[0],
    y: rigFocus.y + DRIVE_OFFSET[1],
    z: rigFocus.z + DRIVE_OFFSET[2],
  };
  const before = screenPoint(drivingView, PIVOT),
    after = screenPoint(placed, PIVOT);
  assert.ok(Math.abs(before[0] - after[0]) < TOLERANCE);
  assert.ok(Math.abs(before[1] - after[1]) < TOLERANCE);
  assert.ok(Math.abs(Math.hypot(placed.x - placed.focusX, placed.y - placed.focusY, placed.z - placed.focusZ) - Math.hypot(...DRIVE_OFFSET)) < TOLERANCE);
  assert.equal(placed.zoom, 1);
});

test("orbiting keeps the car at the same spot on screen", () => {
  const orbit = createOrbit();
  begin(orbit);
  const before = screenPoint(place(orbit), PIVOT);
  orbit.rotate(1.3, -0.2);
  orbit.step(0, false);
  const after = screenPoint(place(orbit), PIVOT);
  assert.ok(Math.abs(before[0] - after[0]) < 1e-6);
  assert.ok(Math.abs(before[1] - after[1]) < 1e-6);
});

test("zoom, tilt and nudge stay within their limits", () => {
  const orbit = createOrbit();
  begin(orbit);
  orbit.zoomBy(100);
  orbit.rotate(0, 10);
  orbit.pan(500, -500);
  orbit.step(0, false);
  const placed = place(orbit);
  assert.equal(placed.zoom, VIEW_LIMITS.maxZoom);
  const reach = Math.hypot(...screenPoint(placed, PIVOT));
  assert.ok(Math.abs(reach - VIEW_LIMITS.maxPan) < 1e-6);
  const height = placed.y - placed.focusY;
  assert.ok(Math.abs(height / Math.hypot(...DRIVE_OFFSET) - Math.sin(VIEW_LIMITS.maxElevation)) < 1e-9);
  orbit.zoomBy(1e-6);
  orbit.step(0, false);
  assert.equal(orbit.zoom, VIEW_LIMITS.minZoom);
});

test("eased steps converge and report when they settle, reduced motion snaps", () => {
  const eased = createOrbit();
  begin(eased);
  eased.zoomBy(2);
  assert.equal(eased.step(1 / 60, true), false);
  assert.ok(eased.zoom > 1 && eased.zoom < 2);
  let steps = 0;
  while (!eased.step(1 / 60, true)) assert.ok(++steps < 200);
  assert.equal(eased.zoom, 2);
  const snapped = createOrbit();
  begin(snapped);
  snapped.zoomBy(2);
  assert.equal(snapped.step(1 / 60, false), true);
  assert.equal(snapped.zoom, 2);
});
