import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLandmarks } from "../../world/world.js";
import { HOOKS, hookFor } from "./hooks.js";

const resume = JSON.parse(await readFile(new URL("../../../../resume.json", import.meta.url), "utf8"));
const sights = createLandmarks(resume);
const NUMBER = /\d[\d,.]*\d|\d/g;

test("every lookout has its own hook", () => {
  for (const sight of sights) assert.ok(HOOKS[sight.name], `${sight.name} has no hook`);
  assert.equal(Object.keys(HOOKS).length, sights.length);
});

test("hook numbers come from the project's resume text", () => {
  for (const sight of sights) {
    const source = JSON.stringify([sight.description, sight.subsections]);
    for (const number of hookFor(sight).match(NUMBER))
      assert.ok(source.includes(number), `${sight.name}: ${number} is not in resume.json`);
  }
});

test("hooks avoid em and en dashes", () => {
  for (const hook of Object.values(HOOKS)) assert.doesNotMatch(hook, /[\u2013\u2014]/);
});
