import test from "node:test";
import assert from "node:assert/strict";
import { snowAmount, lowlandAmount, starTime, loadSettings, saveSettings, STORAGE_KEY } from "./zones.js";

test("snow fades in above the snow line and is gone well below it", () => {
  assert.equal(snowAmount(200, 238), 0);
  assert.ok(snowAmount(238, 238) > 0 && snowAmount(238, 238) < 1);
  assert.equal(snowAmount(300, 238), 1);
});

test("lowland life fades out above its ceiling", () => {
  assert.equal(lowlandAmount(10, 45), 1);
  assert.equal(lowlandAmount(80, 45), 0);
});

test("shooting stars are minutes apart and deterministic", () => {
  for (let index = 0; index < 20; index++) {
    assert.equal(starTime(index), starTime(index));
    assert.ok(starTime(index + 1) - starTime(index) >= 90);
  }
  assert.ok(starTime(0) >= 90);
});

test("settings survive missing, broken and full storage", () => {
  assert.deepEqual(loadSettings(undefined), { enabled: true, wished: false });
  assert.deepEqual(loadSettings({ getItem: () => "{" }), { enabled: true, wished: false });
  assert.doesNotThrow(() =>
    saveSettings({ setItem: () => { throw new Error("full"); } }, { enabled: false, wished: true }),
  );
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  saveSettings(storage, { enabled: false, wished: true });
  assert.ok(memory.has(STORAGE_KEY));
  assert.deepEqual(loadSettings(storage), { enabled: false, wished: true });
});
