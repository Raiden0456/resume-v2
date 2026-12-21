const STAMPS_KEY = "resume-rally-stamps-v1";

export function loadStamps(storage, landmarks) {
  try {
    const saved = JSON.parse(storage?.getItem(STAMPS_KEY) || "[]");
    const known = new Set(landmarks.map((sight) => sight.id));
    return new Set(Array.isArray(saved) ? saved.filter((id) => known.has(id)) : []);
  } catch {
    return new Set();
  }
}

export function saveStamps(storage, stamped) {
  try {
    storage?.setItem(STAMPS_KEY, JSON.stringify([...stamped]));
  } catch {}
}
