import test from "node:test";
import assert from "node:assert/strict";
import { PRIORITY, createAnnounceQueue } from "./announce-queue.js";

const message = (text, priority = PRIORITY.info) => ({ text, priority });

test("messages come out highest priority first", () => {
  const queue = createAnnounceQueue(3);
  queue.push(message("info"));
  queue.push(message("stamp", PRIORITY.stamp));
  queue.push(message("secret", PRIORITY.secret));
  assert.deepEqual(
    [queue.next(), queue.next(), queue.next(), queue.next()].map((item) => item?.text ?? null),
    ["stamp", "secret", "info", null],
  );
});

test("a newer message replaces a queued one of the same priority", () => {
  const queue = createAnnounceQueue(3);
  queue.push(message("old info"));
  queue.push(message("new info"));
  assert.equal(queue.size, 1);
  assert.equal(queue.next().text, "new info");
});

test("a full queue drops its lowest priority message", () => {
  const queue = createAnnounceQueue(2);
  assert.equal(queue.push(message("info")), true);
  assert.equal(queue.push(message("secret", PRIORITY.secret)), true);
  assert.equal(queue.push(message("stamp", PRIORITY.stamp)), true);
  assert.equal(queue.size, 2);
  assert.deepEqual([queue.next().text, queue.next().text], ["stamp", "secret"]);
});

test("a low priority message pushed into a full queue is dropped itself", () => {
  const queue = createAnnounceQueue(1);
  queue.push(message("stamp", PRIORITY.stamp));
  assert.equal(queue.push(message("info")), false);
  assert.equal(queue.next().text, "stamp");
});

test("clear empties the queue", () => {
  const queue = createAnnounceQueue();
  queue.push(message("info"));
  queue.clear();
  assert.equal(queue.next(), null);
});

test("removeKind drops only queued messages of that kind", () => {
  const queue = createAnnounceQueue(3);
  queue.push({ ...message("ready", PRIORITY.stamp), kind: "opener" });
  queue.push(message("free roam"));
  queue.removeKind("opener");
  assert.equal(queue.next()?.text, "free roam");
  assert.equal(queue.next(), null);
});
