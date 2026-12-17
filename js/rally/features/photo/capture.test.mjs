import test from "node:test";
import assert from "node:assert/strict";
import { capturePixelRatio, photoFileName } from "./capture.js";
import { LOOKS, MAX_LOOK_LAYERS, findLook, layerBackground } from "./looks.js";

const FOUR_K = 3840 * 2160;

test("file names are slugs of the stage", () => {
  assert.equal(photoFileName("THE FAST DESCENT"), "resume-rally-the-fast-descent.png");
  assert.equal(photoFileName("  Rowte.io / Résumé  "), "resume-rally-rowte-io-resume.png");
  assert.equal(photoFileName("///"), "resume-rally-mountain.png");
});

test("captures supersample up to the pixel cap and never below the live resolution", () => {
  assert.equal(capturePixelRatio(1, 1280, 720, 2, FOUR_K), 2);
  assert.equal(capturePixelRatio(1, 1280, 720, 1, FOUR_K), 1);
  const capped = capturePixelRatio(2, 1440, 900, 2, FOUR_K);
  assert.ok(capped > 2 && capped < 4);
  assert.ok(1440 * 900 * capped * capped <= FOUR_K + 1);
  assert.equal(capturePixelRatio(3, 2560, 1440, 2, FOUR_K), 3);
});

test("looks fit the overlay layers and fall back to natural", () => {
  assert.deepEqual(LOOKS.map((look) => look.id), ["natural", "warm", "noir"]);
  for (const look of LOOKS) assert.ok(look.layers.length <= MAX_LOOK_LAYERS);
  assert.equal(findLook("missing"), LOOKS[0]);
  assert.equal(layerBackground({ color: [1, 2, 3], opacity: 0.5 }), "rgba(1, 2, 3, 0.5)");
  assert.match(layerBackground({ color: [1, 2, 3], opacity: 0.5, clearUntil: 0.4 }), /^radial-gradient\(.*rgba\(1, 2, 3, 0\) 40%, rgba\(1, 2, 3, 0\.5\) 100%\)$/);
});
