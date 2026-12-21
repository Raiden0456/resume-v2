import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAutopilot } from "./autopilot.js";
import { FIXED_STEP, createCarState, stepCar } from "./physics.js";
import { RallyRecovery } from "./recovery.js";
import { RallyStops } from "./stops.js";
import { RallyTiming } from "./timing.js";
import {
  CROSSINGS,
  FINISH_LINE,
  RAILS,
  ROUTES,
  SNOW_LINE,
  SPAWN,
  createLandmarks,
  crossingCoordinates,
  driveHeightAt,
  riverAt,
  roadAt,
} from "../world/world.js";

const resume = JSON.parse(await readFile(new URL("../../../resume.json", import.meta.url), "utf8"));
const sights = createLandmarks(resume);
const TIME_LIMIT = 150;
const SIMULATION_CAP = 260;
const DEFAULT_PACE_LABEL = "default";
const timberBridge = CROSSINGS.find(
  (crossing) => crossing.type === "bridge" && crossing.style === "timber",
);

const finishAlong = (car) =>
  (car.x - FINISH_LINE.x) * Math.sin(FINISH_LINE.heading) -
  (car.z - FINISH_LINE.z) * Math.cos(FINISH_LINE.heading);

function assertControl(control) {
  assert.ok(control.throttle >= -1 && control.throttle <= 1, `throttle ${control.throttle}`);
  assert.ok(control.steer >= -1 && control.steer <= 1, `steer ${control.steer}`);
  assert.equal(typeof control.handbrake, "boolean");
}

function drive({ pace, cadence = 1, pose = SPAWN, seconds = SIMULATION_CAP, until }) {
  const car = createCarState(pose);
  const pilot = createAutopilot(pace === undefined ? {} : { pace });
  const stops = new RallyStops(sights);
  const timing = new RallyTiming(sights);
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
  const run = { car, pilot, timing, stops, events: [], roadMargin: Infinity, deckMargin: Infinity };
  const frames = Math.ceil(seconds / (FIXED_STEP * cadence));
  for (let frame = 0; frame < frames; frame++) {
    const control = pilot.control(car);
    assertControl(control);
    for (let step = 0; step < cadence; step++) {
      const road = roadAt(car.x, car.z);
      environment.onRoad = Boolean(road && road.distance < road.width / 2);
      stepCar(car, control, FIXED_STEP, environment);
      const event = recovery.update(car, FIXED_STEP);
      if (event) run.events.push(event);
      measureMargins(run);
    }
    stops.update(car, FIXED_STEP * cadence);
    timing.update(car, FIXED_STEP * cadence, stops.reached);
    if (run.events.length || timing.status === "finished" || until?.(run)) break;
  }
  return run;
}

function measureMargins(run) {
  const { car } = run;
  if (!car.grounded || finishAlong(car) > 0) return;
  const road = roadAt(car.x, car.z);
  if (road) run.roadMargin = Math.min(run.roadMargin, road.width / 2 - road.distance);
  const deck = crossingCoordinates(timberBridge, car.x, car.z);
  if (deck.along >= timberBridge.deckStart && deck.along <= timberBridge.deckEnd)
    run.deckMargin = Math.min(run.deckMargin, timberBridge.halfWidth - Math.abs(deck.across));
}

function assertCleanDescent(run, label) {
  assert.deepEqual(run.events, [], `${label}: recovery events`);
  assert.equal(run.timing.status, "finished", `${label}: timing status`);
  assert.equal(run.timing.times.length, sights.length + 1, `${label}: splits`);
  assert.equal(run.stops.checkpoint, sights.at(-1), `${label}: last checkpoint`);
  assert.ok(run.deckMargin > 0, `${label}: left the timber bridge deck`);
}

const report = ({ timing, roadMargin, deckMargin }) =>
  `${timing.elapsed.toFixed(2)} s, road margin ${roadMargin.toFixed(2)}, timber deck margin ${deckMargin.toFixed(2)}`;

const parkedPastFinish = ({ car }) => finishAlong(car) > 0 && car.speed === 0;

const descents = new Map();
const descent = (pace, cadence) => {
  const key = `${pace ?? DEFAULT_PACE_LABEL}/${cadence}`;
  if (!descents.has(key)) descents.set(key, drive({ pace, cadence }));
  return descents.get(key);
};

test("the default pace completes a clean timed descent at every input cadence", (t) => {
  for (const cadence of [1, 2, 3, 4]) {
    const run = descent(undefined, cadence);
    assertCleanDescent(run, `cadence ${cadence}`);
    assert.ok(run.timing.elapsed < TIME_LIMIT, `cadence ${cadence}: ${run.timing.elapsed} s`);
    assert.ok(run.roadMargin > 0, `cadence ${cadence}: left the road by ${-run.roadMargin}`);
    t.diagnostic(`default pace, cadence ${cadence}: ${report(run)}`);
  }
});

test("two descents end in identical state", () => {
  const first = descent(undefined, 1);
  const second = drive({});
  assert.deepEqual(second.car, first.car);
  assert.deepEqual(second.timing.times, first.timing.times);
});

test("pace trades time for margin and still finishes cleanly at both ends", (t) => {
  const relaxed = drive({ pace: 0.5 });
  const flatOut = drive({ pace: 1 });
  assertCleanDescent(relaxed, "pace 0.5");
  assertCleanDescent(flatOut, "pace 1");
  assert.ok(flatOut.timing.elapsed < descent(undefined, 1).timing.elapsed);
  assert.ok(descent(undefined, 1).timing.elapsed < relaxed.timing.elapsed);
  assert.ok(relaxed.roadMargin > flatOut.roadMargin);
  t.diagnostic(`pace 0.5: ${report(relaxed)}`);
  t.diagnostic(`pace 1.0: ${report(flatOut)}`);
});

test("it reaches the finish and parks from every checkpoint arrival pose", () => {
  for (const sight of sights) {
    const run = drive({ pose: sight.arrival, until: parkedPastFinish });
    assert.deepEqual(run.events, [], `${sight.id}: recovery events`);
    const stoppedAt = roadAt(run.car.x, run.car.z)?.progress;
    assert.ok(parkedPastFinish(run), `${sight.id}: stopped at progress ${stoppedAt}`);
    assert.equal(run.stops.checkpoint, sights.at(-1), `${sight.id}: last checkpoint`);
  }
});

test("it recovers from six units off the centreline pointing sixty degrees away", () => {
  const OFFSET = 6,
    AWAY = Math.PI / 3,
    RECOVERY_SECONDS = 10,
    ALIGNED = 0.3,
    ADVANCE = 40;
  const centreline = ROUTES.flatMap((route) => route.samples);
  for (const startProgress of [60, 1000, 1700])
    for (const side of [-1, 1]) {
      const [x, z] = centreline.find(
        ([sampleX, sampleZ]) => roadAt(sampleX, sampleZ).progress >= startProgress,
      );
      const start = roadAt(x, z);
      const pose = {
        x: start.x + Math.cos(start.heading) * OFFSET * side,
        z: start.z + Math.sin(start.heading) * OFFSET * side,
        heading: start.heading + AWAY * side,
      };
      const run = drive({ pose, seconds: RECOVERY_SECONDS });
      const road = roadAt(run.car.x, run.car.z);
      const label = `progress ${startProgress}, side ${side}`;
      assert.deepEqual(run.events, [], `${label}: recovery events`);
      assert.ok(road.distance < road.width / 2, `${label}: ${road.distance} from the centreline`);
      const misalignment = Math.atan2(
        Math.sin(run.car.heading - road.heading),
        Math.cos(run.car.heading - road.heading),
      );
      assert.ok(Math.abs(misalignment) < ALIGNED, `${label}: heading off by ${misalignment}`);
      assert.ok(road.progress > start.progress + ADVANCE, `${label}: progress ${road.progress}`);
    }
});

test("reset releases the parked car for another run", () => {
  const { car, pilot } = drive({ pose: sights.at(-1).arrival, until: parkedPastFinish });
  assert.deepEqual(pilot.control(car), { throttle: 0, steer: 0, handbrake: true });
  const fresh = createCarState();
  assert.deepEqual(pilot.control(fresh), { throttle: 0, steer: 0, handbrake: true });
  pilot.reset();
  assert.ok(pilot.control(fresh).throttle > 0);
});
