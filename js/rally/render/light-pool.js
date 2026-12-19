import { Color, PointLight, Vector3 } from "../../vendor/three/three.module.min.js";

const ACTIVATION_RADIUS = 60;
const EDGE_FADE_SHARE = 0.3;
const FADE_SECONDS = 0.45;
const HOLD_BIAS = 0.8;
const FLICKER_SLOW = { rate: 9, weight: 0.6 };
const FLICKER_FAST = { rate: 23, weight: 0.4 };
const GOLDEN_ANGLE = 2.39996;

const smoothstep = (value) => value * value * (3 - 2 * value);
const isFree = (slot) => !slot.source;
const outranks = (source, other) =>
  source.priority !== other.priority ? source.priority > other.priority : source.rank < other.rank;

/**
 * Lends a fixed set of PointLights to the sources nearest the focus; only resize() changes the count.
 * A source position is a Vector3-like read every update, or a function that writes into a Vector3.
 * register() returns the live source: intensity stays writable, remove() drops it.
 * snap() skips the crossfade on the next update, for camera cuts.
 */
export function createLightPool(scene, size, { activationRadius = ACTIVATION_RADIUS } = {}) {
  const sources = [];
  const picked = [];
  const radiusSquared = activationRadius ** 2;
  const edgeWidth = activationRadius * EDGE_FADE_SHARE;
  const clock = { seconds: 0 };
  let slots = [];
  let pickedCount = 0,
    registered = 0,
    snapPending = true;

  function resize(count) {
    if (count === slots.length) return;
    for (const slot of slots) {
      slot.source?.release();
      scene.remove(slot.light);
      slot.light.dispose();
    }
    slots = Array.from({ length: count }, () => {
      const light = new PointLight(0xffffff, 0);
      scene.add(light);
      return { light, source: null, level: 0 };
    });
    picked.length = count;
    picked.fill(null);
    pickedCount = 0;
  }

  function pick(source) {
    let position = pickedCount;
    while (position > 0 && outranks(source, picked[position - 1])) position--;
    if (position >= slots.length) return;
    for (let index = Math.min(pickedCount, slots.length - 1); index > position; index--)
      picked[index] = picked[index - 1];
    picked[position] = source;
    if (pickedCount < slots.length) pickedCount++;
  }

  function select(focus) {
    pickedCount = 0;
    for (let index = 0; index < sources.length; index++) {
      const source = sources[index];
      source.wanted = false;
      if (source.intensity <= 0) continue;
      if (source.read) source.read(source.point);
      else source.point.copy(source.position);
      source.distanceSquared = source.point.distanceToSquared(focus);
      if (source.distanceSquared > radiusSquared) continue;
      source.rank = source.distanceSquared * (source.slot ? HOLD_BIAS : 1);
      pick(source);
    }
    for (let index = 0; index < pickedCount; index++) picked[index].wanted = true;
  }

  function crossfade(dt) {
    let waitingFade = Infinity;
    for (let index = 0; index < pickedCount; index++)
      if (!picked[index].slot) waitingFade = Math.min(waitingFade, picked[index].fadeSeconds);
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index],
        source = slot.source;
      if (!source) continue;
      if (source.wanted) slot.level = Math.min(1, slot.level + dt / source.fadeSeconds);
      else {
        slot.level = Math.max(0, slot.level - dt / Math.min(source.fadeSeconds, waitingFade));
        if (slot.level === 0) source.release();
      }
    }
    for (let index = 0; index < pickedCount; index++) {
      const source = picked[index];
      if (source.slot) continue;
      const slot = slots.find(isFree);
      if (!slot) break;
      slot.source = source;
      source.slot = slot;
    }
  }

  function apply(still) {
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index],
        { light, source } = slot;
      if (!source) {
        light.intensity = 0;
        continue;
      }
      const edge = Math.min(1, Math.max(0, (activationRadius - Math.sqrt(source.distanceSquared)) / edgeWidth));
      const flicker =
        source.flicker && !still
          ? 1 +
            source.flicker *
              (FLICKER_SLOW.weight * Math.sin(clock.seconds * FLICKER_SLOW.rate + source.phase) +
                FLICKER_FAST.weight * Math.sin(clock.seconds * FLICKER_FAST.rate + source.phase * 2))
          : 1;
      light.position.copy(source.point);
      light.color.copy(source.color);
      light.distance = source.distance;
      light.decay = source.decay;
      light.intensity = source.intensity * flicker * edge * smoothstep(slot.level);
    }
  }

  resize(size);
  return {
    get size() {
      return slots.length;
    },
    resize,
    register({ position, color, intensity, distance, decay = 2, flicker = 0, priority = 0, fadeSeconds = FADE_SECONDS }) {
      const source = {
        position,
        read: typeof position === "function" ? position : null,
        point: new Vector3(),
        color: new Color(color),
        intensity,
        distance,
        decay,
        flicker,
        priority,
        fadeSeconds,
        phase: registered++ * GOLDEN_ANGLE,
        rank: 0,
        distanceSquared: Infinity,
        wanted: false,
        slot: null,
        release() {
          if (!source.slot) return;
          source.slot.source = null;
          source.slot.level = 0;
          source.slot = null;
        },
        remove() {
          const index = sources.indexOf(source);
          if (index < 0) return;
          const last = sources.pop();
          if (last !== source) sources[index] = last;
          source.wanted = false;
        },
      };
      sources.push(source);
      return source;
    },
    snap() {
      snapPending = true;
    },
    update(focus, dt, still = false) {
      if (!slots.length) return;
      if (!still) clock.seconds += dt;
      select(focus);
      if (snapPending) {
        crossfade(Infinity);
        crossfade(Infinity);
        snapPending = false;
      } else crossfade(dt);
      apply(still);
    },
  };
}
