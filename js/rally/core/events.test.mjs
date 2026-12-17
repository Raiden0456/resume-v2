import test from "node:test";
import assert from "node:assert/strict";
import { createEvents } from "./events.js";

test("handlers receive payloads until they unsubscribe", () => {
  const events = createEvents(), received = [];
  const unsubscribe = events.on("split", (payload) => received.push(payload));
  events.emit("split", { index: 0 });
  events.emit("other", { index: 9 });
  unsubscribe();
  events.emit("split", { index: 1 });
  assert.deepEqual(received, [{ index: 0 }]);
});

test("a throwing handler is reported and does not stop the others", (context) => {
  const events = createEvents(), reported = context.mock.method(console, "error", () => {});
  let reached = false;
  events.on("land", () => { throw Error("broken feature"); });
  events.on("land", () => { reached = true; });
  assert.doesNotThrow(() => events.emit("land"));
  assert.ok(reached);
  assert.equal(reported.mock.callCount(), 1);
});
