import test from "node:test";
import assert from "node:assert/strict";
import { MEDALS } from "../ghost/medals.js";
import { secretHint } from "./hints.js";
import { challengeUrl, resultGlyphs, resultText } from "./share.js";
import {
  NO_STANDINGS,
  STANDINGS_KEY,
  deltaGlyph,
  signedSeconds,
  isBestSector,
  loadStandings,
  paceSplit,
  parseTime,
  recordRun,
  saveStandings,
} from "./standings.js";
import { summarizeRun } from "./summary.js";

const IDS = ["a", "b", "c", "finish"];
const LANDMARKS = [{ id: "a" }, { id: "b" }, { id: "c" }];
const FRACTIONS = [0.25, 0.5, 0.75, 1];

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

test("parseTime reads shared targets and rejects junk", () => {
  assert.equal(parseTime("2:00.72"), 120.72);
  assert.equal(parseTime("119.5"), 119.5);
  assert.equal(parseTime("1:75"), null);
  assert.equal(parseTime("soon"), null);
  assert.equal(parseTime(null), null);
  assert.equal(parseTime("0"), null);
});

test("deltas carry a sign and a glyph, ties read as even", () => {
  assert.equal(`${signedSeconds(-0.82)} ${deltaGlyph(-0.82)}`, "-0.82 ▲");
  assert.equal(`${signedSeconds(2.09)} ${deltaGlyph(2.09)}`, "+2.09 ▼");
  assert.equal(`${signedSeconds(0.001)} ${deltaGlyph(0.001)}`, "±0.00 =");
});

test("standings keep the best run and the best sector of every run", () => {
  const first = recordRun(NO_STANDINGS, [10, 20, 30, 40]);
  assert.deepEqual(first, { times: [10, 20, 30, 40], sectors: [10, 10, 10, 10] });
  const second = recordRun(first, [9, 21, 33, 42]);
  assert.deepEqual(second.times, [10, 20, 30, 40]);
  assert.deepEqual(second.sectors, [9, 10, 10, 9]);
  assert.equal(isBestSector(first, [9, 21], 0), true);
  assert.equal(isBestSector(first, [9, 21], 1), false);
  assert.equal(isBestSector(NO_STANDINGS, [9], 0), false);
});

test("standings survive storage only for the same course", () => {
  const storage = memoryStorage();
  const standings = recordRun(NO_STANDINGS, [10, 20, 30, 40]);
  assert.equal(saveStandings(storage, IDS, standings), true);
  assert.deepEqual(loadStandings(storage, IDS), standings);
  assert.equal(loadStandings(storage, ["x", ...IDS.slice(1)]), NO_STANDINGS);
  storage.setItem(STANDINGS_KEY, "{broken");
  assert.deepEqual(loadStandings(storage, IDS, [5, 6, 7, 8]), { times: [5, 6, 7, 8], sectors: [5, 1, 1, 1] });
});

test("medal pace follows the best run when there is one and the course otherwise", () => {
  const gold = MEDALS[0];
  assert.equal(paceSplit(gold, NO_STANDINGS, FRACTIONS, 1), gold.time / 2);
  const standings = recordRun(NO_STANDINGS, [30, 60, 90, 240]);
  assert.equal(paceSplit(gold, standings, FRACTIONS, 2), (90 / 240) * gold.time);
});

test("summary names deltas, stars, the slowest sector and unread projects", () => {
  const before = recordRun(NO_STANDINGS, [30, 60, 90, 125]);
  const withBestSector = { ...before, sectors: [31, 30, 30, 35] };
  const summary = summarizeRun({
    times: [30.5, 59, 92, 124],
    before: withBestSector,
    landmarks: LANDMARKS,
    fractions: FRACTIONS,
    reads: new Set(["b"]),
  });
  assert.equal(summary.medal.id, "silver");
  assert.equal(summary.chase.id, "gold");
  assert.equal(summary.chaseGap, 124 - MEDALS[0].time);
  assert.equal(summary.newBest, true);
  assert.deepEqual(
    summary.splits.map((split) => [split.best, Number(split.delta.toFixed(2))]),
    [
      [true, 0.5],
      [true, -1.5],
      [false, 3],
    ],
  );
  assert.deepEqual(summary.slowest, { index: 2, loss: 3 });
  assert.deepEqual(summary.unread, [LANDMARKS[0], LANDMARKS[2]]);
  assert.equal(resultGlyphs(summary), "★★▼");
});

test("first finish has no deltas and measures loss against the medal pace", () => {
  const summary = summarizeRun({
    times: [40, 60, 100, 150],
    before: NO_STANDINGS,
    landmarks: LANDMARKS,
    fractions: FRACTIONS,
    reads: new Set(),
  });
  assert.equal(summary.medal, null);
  assert.equal(summary.chase.id, "bronze");
  assert.equal(summary.previousBest, null);
  assert.ok(summary.splits.every((split) => split.delta === null && !split.best));
  assert.deepEqual(summary.slowest, { index: 3, loss: 15 });
  assert.equal(resultGlyphs(summary), "");
});

test("result text carries time, medal, glyphs and a challenge link", () => {
  const summary = { total: 120.72, medal: MEDALS[1], splits: [{ best: false, delta: -0.2 }, { best: true, delta: -1 }, { best: false, delta: 2 }] };
  const url = challengeUrl({ origin: "https://example.test", pathname: "/rally.html" }, summary.total);
  assert.equal(url, "https://example.test/rally.html?vs=2:00.72");
  assert.equal(resultText(summary, url), "Resume Rally 2:00.72 silver\n▲★▼\nhttps://example.test/rally.html?vs=2:00.72");
  assert.equal(resultText({ ...summary, medal: null, splits: [] }, url), `Resume Rally 2:00.72\n${url}`);
});

test("secret hint points at the first unfound secret", () => {
  const spots = [{ id: "cottage" }, { id: "beehives" }];
  assert.equal(secretHint(spots, new Set(["cottage"])), "Somebody keeps bees where the road stops hurrying.");
  assert.equal(secretHint(spots, new Set(["cottage", "beehives"])), null);
});
