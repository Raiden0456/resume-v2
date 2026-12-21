import { MEDALS, medalIndexFor } from "../ghost/medals.js";
import { NO_STANDINGS, bestTime, deltaGlyph, isBestSector, nextMedalUp, paceSplit, sectorTimes } from "./standings.js";

const BEST_SECTOR_GLYPH = "★";

export function splitGlyph(split) {
  if (split.best) return BEST_SECTOR_GLYPH;
  return split.delta === null ? "" : deltaGlyph(split.delta);
}

function medalSectors(medal, fractions, count) {
  const splits = Array.from({ length: count }, (_, index) => paceSplit(medal, NO_STANDINGS, fractions, index));
  return sectorTimes(splits);
}

function slowestSector(sectors, expected) {
  let slowest = null;
  for (let index = 0; index < sectors.length; index++) {
    const loss = sectors[index] - expected[index];
    if (!slowest || loss > slowest.loss) slowest = { index, loss };
  }
  return slowest;
}

export function summarizeRun({ times, before, landmarks, fractions, reads }) {
  const total = times.at(-1);
  const medalIndex = medalIndexFor(total);
  const chase = nextMedalUp(medalIndex);
  const sectors = sectorTimes(times);
  const referenceSectors = before.times ? sectorTimes(before.times) : null;
  const previousBest = bestTime(before);
  const splits = landmarks.map((sight, index) => ({
    sight,
    time: times[index],
    delta: referenceSectors ? sectors[index] - referenceSectors[index] : null,
    best: isBestSector(before, times, index),
    read: reads.has(sight.id),
  }));
  return {
    total,
    medal: MEDALS[medalIndex] ?? null,
    chase,
    chaseGap: chase ? total - chase.time : null,
    previousBest,
    newBest: previousBest === null || total < previousBest,
    splits,
    slowest: slowestSector(sectors, referenceSectors ?? medalSectors(chase ?? MEDALS[0], fractions, sectors.length)),
    unread: splits.filter((split) => !split.read).map((split) => split.sight),
  };
}
