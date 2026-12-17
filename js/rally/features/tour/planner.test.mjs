import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAutopilot } from "../../sim/autopilot.js";
import { FIXED_STEP, createCarState, stepCar } from "../../sim/physics.js";
import { RallyRecovery } from "../../sim/recovery.js";
import { RallyStops } from "../../sim/stops.js";
import {
  CROSSINGS,
  FINISH_LINE,
  RAILS,
  SNOW_LINE,
  SPAWN,
  createLandmarks,
  driveHeightAt,
  riverAt,
  roadAt,
} from "../../world/world.js";
import {
  CHAUFFEUR_PACE,
  PARKED_SPEED,
  approachControl,
  createStopPlan,
  forwardSpeed,
  nextStopIndex,
  parkControl,
  steerToStop,
} from "./planner.js";

const resume = JSON.parse(await readFile(new URL("../../../../resume.json", import.meta.url), "utf8"));
const sights = createLandmarks(resume);
const plan = createStopPlan(sights, CROSSINGS);
const SIMULATION_SECONDS = 600;
const FRAME_STEPS = 2;

const finishAlong = (car) =>
  (car.x - FINISH_LINE.x) * Math.sin(FINISH_LINE.heading) -
  (car.z - FINISH_LINE.z) * Math.cos(FINISH_LINE.heading);

function chauffeuredDescent(pose, servedIndex = -1) {
  const car = createCarState(pose);
  const pilot = createAutopilot({ pace: CHAUFFEUR_PACE });
  const stops = new RallyStops(sights);
  const recovery = new RallyRecovery();
  recovery.reset(car);
  const environment = {
    rails: RAILS,
    snowLine: SNOW_LINE,
    heightAt: driveHeightAt,
    supportAt: driveHeightAt,
    waterAt: riverAt,
    obstacles: [],
  };
  const run = { car, parked: [], events: [], seconds: 0, finished: false };
  let progress = roadAt(car.x, car.z).progress;
  for (; run.seconds < SIMULATION_SECONDS; run.seconds += FIXED_STEP * FRAME_STEPS) {
    const road = roadAt(car.x, car.z);
    if (road) progress = road.progress;
    const control = steerToStop(
      pilot.control(car),
      car,
      progress,
      plan[nextStopIndex(plan, progress, servedIndex)],
    );
    for (let step = 0; step < FRAME_STEPS; step++) {
      environment.onRoad = Boolean(road && road.distance < road.width / 2);
      stepCar(car, control, FIXED_STEP, environment);
      const event = recovery.update(car, FIXED_STEP);
      if (event) run.events.push(event);
    }
    stops.update(car, FIXED_STEP * FRAME_STEPS);
    if (stops.ready && stops.nearby.index > servedIndex) {
      servedIndex = stops.nearby.index;
      run.parked.push(stops.nearby.name);
    }
    run.finished = finishAlong(car) > 0 && car.speed < PARKED_SPEED;
    if (run.events.length || run.finished) break;
  }
  return run;
}

test("every lookout gets a braking point behind it and no braking before a jump has landed", () => {
  assert.equal(plan.length, sights.length);
  for (const [i, stop] of plan.entries()) {
    assert.equal(stop.sight, sights[i]);
    assert.ok(stop.brakeFrom < stop.parkAt);
    assert.ok(i === 0 || stop.parkAt > plan[i - 1].parkAt, "lookouts are in course order");
    for (const jump of CROSSINGS.filter((crossing) => crossing.type === "jump"))
      assert.ok(
        stop.brakeFrom >= jump.progress + jump.gap || stop.parkAt < jump.progress,
        `${stop.sight.name} brakes over ${jump.label}`,
      );
  }
});

test("the next stop is the first unserved lookout still ahead, then the finish", () => {
  assert.equal(nextStopIndex(plan, 0, -1), 0);
  assert.equal(nextStopIndex(plan, plan[0].parkAt + 2, -1), 0);
  assert.equal(nextStopIndex(plan, plan[0].parkAt + 2, 0), 1);
  assert.equal(nextStopIndex(plan, plan[0].parkAt + 30, -1), 1);
  assert.equal(nextStopIndex(plan, plan[4].parkAt - 60, 1), 4);
  assert.equal(nextStopIndex(plan, plan.at(-1).parkAt + 30, -1), plan.length);
  assert.equal(nextStopIndex(plan, plan.at(-1).parkAt, plan.length - 1), plan.length);
});

test("the approach only ever slows the car and parks it on the marker", () => {
  const cruising = { throttle: 1, steer: 0.3, handbrake: false };
  assert.equal(approachControl({ ...cruising }, 30, 400).throttle, 1);
  assert.equal(approachControl({ ...cruising }, 30, 40).throttle, -1);
  assert.equal(approachControl({ ...cruising }, 30, 40).steer, 0.3);
  assert.ok(approachControl({ ...cruising }, 1, 5).throttle > 0, "creeps the last metres");
  assert.equal(approachControl({ throttle: -0.4, steer: 0, handbrake: false }, 5, 80).throttle, -0.4);
  assert.deepEqual(parkControl({ ...cruising }, 4), { throttle: -1, steer: 0, handbrake: false });
  assert.deepEqual(parkControl({ ...cruising }, 0.2), { throttle: 0, steer: 0, handbrake: true });
  assert.deepEqual(approachControl({ ...cruising }, 0.2, -3), { throttle: 0, steer: 0, handbrake: true });
  const flying = { ...createCarState(sights[3].arrival), grounded: false };
  assert.equal(steerToStop({ ...cruising }, flying, plan[3].parkAt - 5, plan[3]).throttle, 1);
  assert.equal(forwardSpeed({ vx: 0, vz: -7, heading: 0 }), 7);
});

test("a chauffeured descent parks at all nine lookouts in order and stops past the finish", (t) => {
  const run = chauffeuredDescent(SPAWN);
  assert.deepEqual(run.events, []);
  assert.deepEqual(run.parked, sights.map((sight) => sight.name));
  assert.ok(run.finished, "parked past the finish arch");
  t.diagnostic(`driving time without waits: ${run.seconds.toFixed(0)} s`);
});

test("it can take over mid-course and still clears the remaining jumps from a standstill", () => {
  for (const from of [2, 5, 7]) {
    const run = chauffeuredDescent(sights[from].arrival, from);
    assert.deepEqual(run.events, [], `from ${sights[from].name}`);
    assert.deepEqual(run.parked, sights.slice(from + 1).map((sight) => sight.name));
    assert.ok(run.finished, `from ${sights[from].name}`);
  }
});
