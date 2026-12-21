import test from "node:test";
import assert from "node:assert/strict";
import {
  FIELDS,
  MAX_SAMPLES,
  SAMPLE_INTERVAL,
  createRecorder,
  decodeTrack,
  encodeTrack,
  sampleTrack,
} from "./recording.js";

const FRAME = 1 / 60;
const STORAGE_BUDGET = 200_000;
const poseAt = (time) => ({
  x: -110 + time * 12,
  y: 300 - time * 2,
  z: -351 + time * 7,
  heading: Math.PI - 0.05 + time * 0.4,
  pitch: Math.sin(time) * 0.2,
  roll: Math.cos(time) * 0.1,
});

function record(seconds) {
  const recorder = createRecorder();
  recorder.begin(poseAt(0));
  for (let time = FRAME; time < seconds; time += FRAME) recorder.record(time, poseAt(time));
  recorder.record(seconds, poseAt(seconds));
  return recorder.finish(seconds);
}

test("a recorded run replays within a few centimetres at any time", () => {
  const track = record(20);
  const pose = {};
  assert.ok(Math.abs(track.count - 20 / SAMPLE_INTERVAL) <= 1, `${track.count} samples`);
  for (const time of [0, 0.03, 1.234, 7.77, 19.9]) {
    const expected = poseAt(time);
    sampleTrack(track, time, pose);
    assert.ok(Math.hypot(pose.x - expected.x, pose.z - expected.z) < 0.06, `position at ${time}`);
    assert.ok(Math.abs(pose.y - expected.y) < 0.03, `height at ${time}`);
    const turn = Math.atan2(Math.sin(pose.heading - expected.heading), Math.cos(pose.heading - expected.heading));
    assert.ok(Math.abs(turn) < 0.01, `heading at ${time}: off by ${turn}`);
    assert.ok(Math.abs(pose.pitch - expected.pitch) < 0.01 && Math.abs(pose.roll - expected.roll) < 0.01);
  }
});

test("replay holds the last sample after the run ends", () => {
  const track = record(5);
  const end = sampleTrack(track, 5, {});
  assert.deepEqual(sampleTrack(track, 60, {}), end);
});

test("a track survives the storage round trip and fits the budget at full length", () => {
  const track = record(MAX_SAMPLES * SAMPLE_INTERVAL - 1);
  const saved = JSON.parse(JSON.stringify(encodeTrack(track)));
  assert.ok(JSON.stringify(saved).length < STORAGE_BUDGET / 2);
  const restored = decodeTrack(saved);
  assert.equal(restored.time, track.time);
  assert.deepEqual(restored.samples, track.samples);
});

test("a run longer than the buffer yields no ghost", () => {
  assert.equal(record(MAX_SAMPLES * SAMPLE_INTERVAL + 5), null);
});

test("a discarded run yields no ghost and the recorder starts clean", () => {
  const recorder = createRecorder();
  recorder.begin(poseAt(0));
  recorder.record(3, poseAt(3));
  recorder.discard();
  assert.equal(recorder.finish(3), null);
  recorder.begin(poseAt(0));
  recorder.record(1, poseAt(1));
  assert.equal(recorder.finish(1).samples.length, 11 * FIELDS);
});

test("damaged saves are rejected", () => {
  assert.equal(decodeTrack(null), null);
  assert.equal(decodeTrack({ time: 100, samples: btoa("abc") }), null);
  assert.equal(decodeTrack({ time: -1, samples: btoa("x".repeat(24)) }), null);
  assert.throws(() => decodeTrack({ time: 100, samples: "%%%" }));
});
