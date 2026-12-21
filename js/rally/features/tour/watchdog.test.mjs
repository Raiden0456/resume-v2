import test from "node:test";
import assert from "node:assert/strict";
import { createWatchdog } from "./watchdog.js";

test("the watchdog trips only after seconds without progress and forgets on reset", () => {
  const watchdog = createWatchdog();
  let progress = 100;
  for (let i = 0; i < 100; i++) assert.equal(watchdog.stuck((progress += 5), 0.1), false);
  for (let i = 0; i < 59; i++) assert.equal(watchdog.stuck(progress - 20, 0.1), false);
  assert.equal(watchdog.stuck(progress + 1, 0.2), true);
  watchdog.reset();
  assert.equal(watchdog.stuck(0, 0.1), false);
  assert.equal(watchdog.stuck(0, 5), false);
  assert.equal(watchdog.stuck(0, 1), true);
});
