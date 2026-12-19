import { MEDALS } from "../ghost/medals.js";

export const STANDINGS_KEY = "resume-rally-standings-v2";
export const AHEAD_EPSILON = 0.005;

const SECONDS_PER_MINUTE = 60;
const MAX_TARGET_SECONDS = 3600;
const TIME_PATTERN = /^(?:(\d{1,2}):)?(\d{1,4}(?:\.\d{1,3})?)$/;
export const NO_STANDINGS = Object.freeze({ times: null, sectors: null });

export const sectorTimes = (times) => times.map((time, index) => time - (index ? times[index - 1] : 0));

const isAhead = (delta) => delta < -AHEAD_EPSILON;

export const isEven = (delta) => Math.abs(delta) <= AHEAD_EPSILON;

export const paceOf = (delta) => (isEven(delta) ? "even" : isAhead(delta) ? "ahead" : "behind");

const SIGNS = { ahead: "-", even: "±", behind: "+" };
const GLYPHS = { ahead: "▲", even: "=", behind: "▼" };

export const signedSeconds = (delta) => `${SIGNS[paceOf(delta)]}${Math.abs(delta).toFixed(2)}`;

export const deltaGlyph = (delta) => GLYPHS[paceOf(delta)];

const validSplits = (times, length) =>
  Array.isArray(times) &&
  times.length === length &&
  times.every((time, index) => Number.isFinite(time) && time > (index ? times[index - 1] : 0));

const validSectors = (sectors, length) =>
  Array.isArray(sectors) && sectors.length === length && sectors.every((sector) => Number.isFinite(sector) && sector > 0);

export function loadStandings(storage, ids, fallbackTimes) {
  let saved = null;
  try {
    saved = JSON.parse(storage?.getItem(STANDINGS_KEY) || "null");
  } catch {}
  if (saved?.course === ids.join("|") && validSplits(saved.times, ids.length) && validSectors(saved.sectors, ids.length))
    return { times: saved.times, sectors: saved.sectors };
  if (validSplits(fallbackTimes, ids.length)) return { times: [...fallbackTimes], sectors: sectorTimes(fallbackTimes) };
  return NO_STANDINGS;
}

export function saveStandings(storage, ids, standings) {
  try {
    storage?.setItem(STANDINGS_KEY, JSON.stringify({ course: ids.join("|"), ...standings }));
    return true;
  } catch {
    return false;
  }
}

export const bestTime = (standings) => standings.times?.at(-1) ?? null;

export function recordRun(standings, times) {
  const sectors = sectorTimes(times);
  const best = bestTime(standings);
  return {
    times: best === null || times.at(-1) < best ? [...times] : standings.times,
    sectors: standings.sectors ? sectors.map((sector, index) => Math.min(sector, standings.sectors[index])) : sectors,
  };
}

export function isBestSector(standings, times, index) {
  if (!standings.sectors || !Number.isFinite(times[index])) return false;
  const sector = times[index] - (index ? times[index - 1] : 0);
  return sector < standings.sectors[index] - AHEAD_EPSILON;
}

export function courseFractions(landmarks, world) {
  const start = world.roadAt(world.SPAWN.x, world.SPAWN.z)?.progress ?? 0;
  const end = world.roadAt(world.FINISH_LINE.x, world.FINISH_LINE.z)?.progress ?? 1;
  const span = Math.max(1, end - start);
  return [...landmarks.map((sight) => Math.max(0, Math.min(1, (sight.courseDistance - start) / span))), 1];
}

export function paceSplit(medal, standings, fractions, index) {
  const best = bestTime(standings);
  return best === null ? medal.time * fractions[index] : (standings.times[index] / best) * medal.time;
}

export function nextMedalUp(medalIndex) {
  return medalIndex > 0 ? MEDALS[Math.min(medalIndex, MEDALS.length) - 1] : null;
}

export function parseTime(text) {
  const match = TIME_PATTERN.exec(String(text ?? "").trim());
  if (!match) return null;
  const minutes = Number(match[1] || 0),
    seconds = Number(match[2]);
  if (match[1] !== undefined && seconds >= SECONDS_PER_MINUTE) return null;
  const total = minutes * SECONDS_PER_MINUTE + seconds;
  return total > 0 && total < MAX_TARGET_SECONDS ? total : null;
}
