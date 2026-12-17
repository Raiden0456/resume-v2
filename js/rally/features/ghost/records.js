import { decodeTrack, encodeTrack } from "./recording.js";

export const STORAGE_KEY = "resume-rally-ghost-v1";
export const BOARD_SIZE = 5;

const validEntry = (entry) =>
  Number.isFinite(entry?.time) && entry.time > 0 && Number.isFinite(entry.date);

export function loadRecords(storage, course) {
  const records = { course, hidden: false, board: [], ghost: null };
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
    if (!saved) return records;
    records.hidden = saved.hidden === true;
    if (saved.course !== course) return records;
    if (Array.isArray(saved.board))
      records.board = saved.board
        .filter(validEntry)
        .map(({ time, date }) => ({ time, date }))
        .sort((a, b) => a.time - b.time)
        .slice(0, BOARD_SIZE);
    records.ghost = decodeTrack(saved.ghost);
  } catch {}
  return records;
}

export function saveRecords(storage, records) {
  try {
    storage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        course: records.course,
        hidden: records.hidden,
        board: records.board,
        ghost: records.ghost && encodeTrack(records.ghost),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function addResult(records, time, date) {
  const rank = records.board.findIndex((entry) => time < entry.time);
  const place = rank < 0 ? records.board.length : rank;
  if (place >= BOARD_SIZE) return -1;
  records.board.splice(place, 0, { time, date });
  records.board.length = Math.min(records.board.length, BOARD_SIZE);
  return place;
}

export function isBest(records, time) {
  return !records.ghost || time < records.ghost.time;
}
