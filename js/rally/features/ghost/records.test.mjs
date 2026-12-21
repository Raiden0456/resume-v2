import test from "node:test";
import assert from "node:assert/strict";
import { createRecorder } from "./recording.js";
import { BOARD_SIZE, STORAGE_KEY, addResult, isBest, loadRecords, saveRecords } from "./records.js";

const COURSE = "a|b|finish";

function memoryStorage() {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
}

function shortTrack(time) {
  const recorder = createRecorder();
  const pose = { x: 1, y: 2, z: 3, heading: 0.5, pitch: 0, roll: 0 };
  recorder.begin(pose);
  recorder.record(time, { ...pose, x: 40 });
  return recorder.finish(time);
}

test("the board keeps the five fastest times in order", () => {
  const records = loadRecords(undefined, COURSE);
  const places = [130, 120, 140, 125, 150, 160, 110].map((time, i) => addResult(records, time, i));
  assert.deepEqual(places, [0, 0, 2, 1, 4, -1, 0]);
  assert.deepEqual(records.board.map((entry) => entry.time), [110, 120, 125, 130, 140]);
  assert.equal(records.board.length, BOARD_SIZE);
});

test("records round trip through storage with the ghost and the toggle", () => {
  const storage = memoryStorage();
  const records = loadRecords(storage, COURSE);
  assert.ok(isBest(records, 500));
  records.ghost = shortTrack(4);
  records.hidden = true;
  addResult(records, 4, 1234);
  assert.ok(saveRecords(storage, records));
  const restored = loadRecords(storage, COURSE);
  assert.deepEqual(restored.board, [{ time: 4, date: 1234 }]);
  assert.deepEqual(restored.ghost.samples, records.ghost.samples);
  assert.ok(restored.hidden);
  assert.ok(isBest(restored, 3.9) && !isBest(restored, 4));
});

test("times from a different course are dropped but the toggle is kept", () => {
  const storage = memoryStorage();
  const records = loadRecords(storage, COURSE);
  records.ghost = shortTrack(4);
  records.hidden = true;
  addResult(records, 4, 1);
  saveRecords(storage, records);
  const moved = loadRecords(storage, "a|c|finish");
  assert.deepEqual(moved.board, []);
  assert.equal(moved.ghost, null);
  assert.ok(moved.hidden);
});

test("missing, broken and full storage never throw", () => {
  const broken = memoryStorage();
  broken.setItem(STORAGE_KEY, "{not json");
  assert.deepEqual(loadRecords(broken, COURSE).board, []);
  const corrupt = memoryStorage();
  corrupt.setItem(STORAGE_KEY, JSON.stringify({ course: COURSE, board: [{ time: "x" }, { time: 9, date: 1 }], ghost: { time: 9, samples: "%%%" } }));
  assert.deepEqual(loadRecords(corrupt, COURSE).ghost, null);
  const full = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  assert.equal(saveRecords(full, loadRecords(full, COURSE)), false);
  assert.equal(saveRecords(undefined, loadRecords(undefined, COURSE)), true);
});
