export const GRAPHICS_PROFILES = Object.freeze({
  eco: {
    fps: 30,
    pixelRatio: 1,
    minPixelRatio: 0.6,
    maxPixels: 921600,
    antialias: false,
    shadows: false,
    shadowSize: 0,
    pointLights: 0,
  },
  balanced: {
    fps: 60,
    pixelRatio: 1.25,
    minPixelRatio: 0.75,
    maxPixels: 2073600,
    antialias: true,
    shadows: true,
    shadowSize: 1536,
    pointLights: 2,
  },
  high: {
    fps: 120,
    pixelRatio: 1.5,
    minPixelRatio: 1,
    maxPixels: 3686400,
    antialias: true,
    shadows: true,
    shadowSize: 2048,
    pointLights: 4,
  },
});

const QUALITY_KEY = "resume-rally-graphics-v1";
const isGraphicsQuality = (value) => Object.hasOwn(GRAPHICS_PROFILES, value);

export function loadGraphicsQuality(storage) {
  try {
    const value = storage?.getItem(QUALITY_KEY);
    if (isGraphicsQuality(value)) return value;
  } catch {}
  return "balanced";
}

export function saveGraphicsQuality(storage, value) {
  if (!isGraphicsQuality(value)) return;
  try {
    storage?.setItem(QUALITY_KEY, value);
  } catch {}
}
