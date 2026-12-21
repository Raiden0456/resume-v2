import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAutopilot } from "../../sim/autopilot.js";
import { FIXED_STEP, createCarState, stepCar } from "../../sim/physics.js";
import { RallyStops } from "../../sim/stops.js";
import { RallyTiming } from "../../sim/timing.js";
import { RAILS, SNOW_LINE, SPAWN, createLandmarks, driveHeightAt, riverAt, roadAt } from "../../world/world.js";
import { MEDALS, medalFor, medalIndexFor } from "./medals.js";

const resume = JSON.parse(await readFile(new URL("../../../../resume.json", import.meta.url), "utf8"));
const sights = createLandmarks(resume);
const SIMULATION_CAP = 260;
const FLAT_OUT_HEADROOM = 3;

function descentTime(pace) {
  const car = createCarState(SPAWN);
  const pilot = createAutopilot({ pace });
  const stops = new RallyStops(sights);
  const timing = new RallyTiming(sights);
  const environment = {
    rails: RAILS,
    snowLine: SNOW_LINE,
    heightAt: driveHeightAt,
    supportAt: driveHeightAt,
    waterAt: riverAt,
    obstacles: [],
  };
  for (let step = 0; step < SIMULATION_CAP / FIXED_STEP && timing.status !== "finished"; step++) {
    const road = roadAt(car.x, car.z);
    environment.onRoad = Boolean(road && road.distance < road.width / 2);
    stepCar(car, pilot.control(car), FIXED_STEP, environment);
    stops.update(car, FIXED_STEP);
    timing.update(car, FIXED_STEP, stops.reached);
  }
  assert.equal(timing.status, "finished", `pace ${pace} did not finish`);
  return timing.elapsed;
}

test("medal thresholds track the autopilot on the real course", (t) => {
  const flatOut = descentTime(1),
    brisk = descentTime(0.7),
    steady = descentTime(0.5),
    relaxed = descentTime(0.3);
  t.diagnostic(`pace 1: ${flatOut.toFixed(2)}, 0.7: ${brisk.toFixed(2)}, 0.5: ${steady.toFixed(2)}, 0.3: ${relaxed.toFixed(2)}`);
  assert.equal(medalFor(brisk).id, "gold");
  assert.ok(MEDALS[0].time - flatOut > FLAT_OUT_HEADROOM, "gold leaves no room below the flat out line");
  assert.equal(medalFor(steady).id, "silver");
  assert.equal(medalFor(relaxed).id, "bronze");
});

test("medals step down with time and run out", () => {
  assert.ok(MEDALS.every((medal, i) => !i || medal.time > MEDALS[i - 1].time));
  assert.equal(medalIndexFor(MEDALS[0].time), 0);
  assert.equal(medalIndexFor(MEDALS[0].time + 0.01), 1);
  assert.equal(medalFor(MEDALS.at(-1).time + 0.01), null);
  assert.equal(medalFor(NaN), null);
});
