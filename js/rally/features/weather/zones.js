export const STORAGE_KEY = "resume-rally-weather-v1";

const SNOW_FADE_BELOW = 12;
const SNOW_FADE_ABOVE = 30;
const LOWLAND_FADE = 10;
const STAR_INTERVAL = 180;
const STAR_JITTER = 90;
const HASH_SCALE = 12.9898;
const HASH_SPREAD = 43758.5453;

function smoothRamp(value, start, end) {
  const progress = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

export function snowAmount(altitude, snowLine) {
  return smoothRamp(altitude, snowLine - SNOW_FADE_BELOW, snowLine + SNOW_FADE_ABOVE);
}

export function lowlandAmount(altitude, ceiling) {
  return 1 - smoothRamp(altitude, ceiling - LOWLAND_FADE, ceiling + LOWLAND_FADE);
}

export function hash(index) {
  const value = Math.sin((index + 1) * HASH_SCALE) * HASH_SPREAD;
  return value - Math.floor(value);
}

export function starTime(index) {
  return STAR_INTERVAL * (index + 1) + (hash(index) - 0.5) * STAR_JITTER;
}

export function loadSettings(storage) {
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "{}");
    return { enabled: saved.enabled !== false, wished: saved.wished === true };
  } catch {
    return { enabled: true, wished: false };
  }
}

export function saveSettings(storage, settings) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}
