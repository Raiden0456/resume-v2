export const SAMPLE_INTERVAL = 0.1;
export const MAX_SAMPLES = 4200;
export const FIELDS = 6;

const POSITION_SCALE = 40;
const HEIGHT_SCALE = 80;
const HEADING_SCALE = 32767 / Math.PI;
const TILT_SCALE = 10000;
const INT16_LIMIT = 32767;
const BASE64_CHUNK = 0x2000;
const TAU = Math.PI * 2;

const quantise = (value, scale) =>
  Math.max(-INT16_LIMIT, Math.min(INT16_LIMIT, Math.round(value * scale)));
const wrapAngle = (angle) => angle - TAU * Math.round(angle / TAU);
const mix = (from, to, amount) => from + (to - from) * amount;

function writeSample(samples, index, from, to, amount) {
  const offset = index * FIELDS;
  samples[offset] = quantise(mix(from.x, to.x, amount), POSITION_SCALE);
  samples[offset + 1] = quantise(mix(from.y, to.y, amount), HEIGHT_SCALE);
  samples[offset + 2] = quantise(mix(from.z, to.z, amount), POSITION_SCALE);
  samples[offset + 3] = quantise(
    wrapAngle(from.heading + wrapAngle(to.heading - from.heading) * amount),
    HEADING_SCALE,
  );
  samples[offset + 4] = quantise(mix(from.pitch, to.pitch, amount), TILT_SCALE);
  samples[offset + 5] = quantise(mix(from.roll, to.roll, amount), TILT_SCALE);
}

function copyPose(target, source) {
  target.x = source.x;
  target.y = source.y;
  target.z = source.z;
  target.heading = source.heading;
  target.pitch = source.pitch;
  target.roll = source.roll;
}

export function createRecorder() {
  const samples = new Int16Array(MAX_SAMPLES * FIELDS);
  const last = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  let count = 0,
    lastTime = 0,
    active = false,
    overflowed = false;
  return {
    get active() {
      return active;
    },
    get count() {
      return count;
    },
    begin(pose) {
      copyPose(last, pose);
      writeSample(samples, 0, last, last, 0);
      count = 1;
      lastTime = 0;
      active = true;
      overflowed = false;
    },
    discard() {
      active = false;
      count = 0;
    },
    record(time, pose) {
      if (!active || time <= lastTime) return;
      const span = time - lastTime;
      while (count * SAMPLE_INTERVAL <= time) {
        if (count === MAX_SAMPLES) {
          overflowed = true;
          break;
        }
        writeSample(samples, count, last, pose, (count * SAMPLE_INTERVAL - lastTime) / span);
        count++;
      }
      copyPose(last, pose);
      lastTime = time;
    },
    finish(time) {
      const complete = active && !overflowed && count > 1 && Number.isFinite(time);
      const track = complete ? { time, count, samples: samples.slice(0, count * FIELDS) } : null;
      active = false;
      count = 0;
      return track;
    },
  };
}

export function sampleTrack(track, time, pose) {
  const position = Math.max(0, Math.min(track.count - 1, time / SAMPLE_INTERVAL));
  const index = Math.min(track.count - 2, Math.floor(position));
  const amount = position - index;
  const { samples } = track;
  const from = index * FIELDS,
    to = from + FIELDS;
  pose.x = mix(samples[from], samples[to], amount) / POSITION_SCALE;
  pose.y = mix(samples[from + 1], samples[to + 1], amount) / HEIGHT_SCALE;
  pose.z = mix(samples[from + 2], samples[to + 2], amount) / POSITION_SCALE;
  const heading = samples[from + 3] / HEADING_SCALE;
  pose.heading = heading + wrapAngle(samples[to + 3] / HEADING_SCALE - heading) * amount;
  pose.pitch = mix(samples[from + 4], samples[to + 4], amount) / TILT_SCALE;
  pose.roll = mix(samples[from + 5], samples[to + 5], amount) / TILT_SCALE;
  return pose;
}

export function encodeTrack(track) {
  const bytes = new Uint8Array(track.samples.buffer, track.samples.byteOffset, track.samples.byteLength);
  let binary = "";
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK)
    binary += String.fromCharCode.apply(null, bytes.subarray(start, start + BASE64_CHUNK));
  return { time: track.time, samples: btoa(binary) };
}

export function decodeTrack(saved) {
  if (!saved || !Number.isFinite(saved.time) || saved.time <= 0 || typeof saved.samples !== "string")
    return null;
  const binary = atob(saved.samples);
  const count = binary.length / (FIELDS * Int16Array.BYTES_PER_ELEMENT);
  if (!Number.isInteger(count) || count < 2 || count > MAX_SAMPLES) return null;
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { time: saved.time, count, samples: new Int16Array(bytes.buffer) };
}
