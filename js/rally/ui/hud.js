import { MEDALS, medalIndexFor } from "../features/ghost/medals.js";
import {
  bestTime,
  courseFractions,
  deltaGlyph,
  isBestSector,
  loadStandings,
  NO_STANDINGS,
  paceOf,
  paceSplit,
  parseTime,
  recordRun,
  saveStandings,
  signedSeconds,
} from "../features/receipt/standings.js";
import { formatTime } from "../sim/timing.js";
import { byId, createTextWriter, element, pad, svgElement } from "./dom.js";

const STRIP_WIDTH = 260;
const STRIP_CENTER_Y = 9;
const STRIP_DOT_RADIUS = 3.4;
const STRIP_NEXT_RADIUS = 4.2;
const STRIP_STEPS = 520;
const POINTER_ANGLE_STEP = 15;
const POINTER_DISTANCE_STEP = 10;
const RADIANS_TO_DEGREES = 180 / Math.PI;
const TIMED_STATES = new Set(["ready", "running", "finished"]);
const ARMED_STATES = new Set(["ready", "running"]);
const STATE_LABELS = { idle: "free roam", ready: "ready", running: "run", finished: "finished" };
const TIMER_LABELS = { ready: "Ready", running: "Descent", finished: "Finished" };

export function formatSplitDelta(delta) {
  if (!Number.isFinite(delta)) return { text: "first run", pace: "" };
  return { text: `${signedSeconds(delta)} ${deltaGlyph(delta)}`, pace: paceOf(delta) };
}

function createPaceLine(root) {
  const medal = element("span", "timer-medal");
  const label = element("span", "timer-medal-label");
  const value = element("span", "timer-pace-value");
  medal.append(element("i", "timer-medal-dot"), label);
  root.append(medal, value);
  root.hidden = true;
  return { root, medal, label, value };
}

function createStrip({ landmarks, world }) {
  const startProgress = world.roadAt(world.SPAWN.x, world.SPAWN.z)?.progress ?? 0;
  const endProgress = world.roadAt(world.FINISH_LINE.x, world.FINISH_LINE.z)?.progress ?? 1;
  const span = Math.max(1, endProgress - startProgress);
  const toX = (progress) => Math.max(0, Math.min(1, (progress - startProgress) / span)) * STRIP_WIDTH;
  const fill = byId("strip-fill");
  const car = byId("strip-car");
  const dots = landmarks.map((sight) => {
    const dot = svgElement("circle", {
      cx: toX(sight.courseDistance).toFixed(1),
      cy: STRIP_CENTER_Y,
      r: STRIP_DOT_RADIUS,
      class: "strip-dot",
    });
    dot.style.setProperty("--sight-color", sight.color);
    byId("strip-dots").append(dot);
    return dot;
  });
  let shownStep = -1,
    shownNext = null;
  return {
    setProgress(progress) {
      const step = Math.round((toX(progress) / STRIP_WIDTH) * STRIP_STEPS);
      if (step === shownStep) return;
      shownStep = step;
      const x = ((step / STRIP_STEPS) * STRIP_WIDTH).toFixed(1);
      fill.setAttribute("x2", x);
      car.setAttribute("transform", `translate(${x} 0)`);
    },
    setVisited(visits) {
      landmarks.forEach((sight, index) => dots[index].classList.toggle("visited", visits.has(sight.id)));
    },
    setNext(sight) {
      if (sight === shownNext) return;
      if (shownNext) dots[shownNext.index]?.setAttribute("r", STRIP_DOT_RADIUS);
      shownNext = sight?.index !== undefined && dots[sight.index] ? sight : null;
      if (shownNext) dots[shownNext.index].setAttribute("r", STRIP_NEXT_RADIUS);
    },
  };
}

export function createHud({ landmarks, world }) {
  const write = createTextWriter();
  const total = pad(landmarks.length);
  const status = {
    root: byId("status-line"),
    state: byId("status-state"),
    count: byId("status-count"),
    speed: byId("speed"),
  };
  const timer = {
    root: byId("race-panel"),
    label: byId("race-label"),
    best: byId("race-best"),
    time: byId("race-time"),
    split: byId("race-split"),
    splitLabel: byId("race-split-label"),
    delta: byId("race-delta"),
    pace: byId("race-pace"),
    star: element("span", "timer-star", "★"),
  };
  timer.star.setAttribute("role", "img");
  timer.star.setAttribute("aria-label", "best sector");
  timer.star.hidden = true;
  timer.split.append(timer.star);
  const paceLine = createPaceLine(timer.pace);
  const target = parseTime(new URLSearchParams(window.location.search).get("vs"));
  const fractions = courseFractions(landmarks, world);
  let standings = NO_STANDINGS,
    finishedBest = null;
  const pointer = {
    root: byId("lookout-pointer"),
    arrow: byId("pointer-arrow"),
    name: byId("pointer-name"),
    distance: byId("pointer-distance"),
    from: { x: 0, y: 0, visible: false },
    to: { x: 0, y: 0, visible: false },
  };
  const strip = createStrip({ landmarks, world });
  const shown = {
    state: "",
    elapsed: undefined,
    splitCount: -1,
    timerStatus: "",
    medalIndex: -1,
    timerVisible: false,
    pointerSight: undefined,
    pointerAngle: NaN,
    pointerDistance: NaN,
  };

  function renderStatus(timing, visitCount, speedKmh, progress) {
    const state = timing.status;
    if (shown.state !== state) {
      shown.state = state;
      status.root.dataset.state = state;
      write(status.state, STATE_LABELS[state] ?? state);
    }
    const count = state === "idle" ? visitCount : timing.times.length;
    write(status.count, `${pad(Math.min(count, landmarks.length))}/${total}`);
    write(status.speed, String(speedKmh));
    strip.setProgress(progress);
  }

  function syncStandings(timing) {
    const previous = shown.timerStatus;
    if (previous === timing.status) return false;
    shown.timerStatus = timing.status;
    if (ARMED_STATES.has(timing.status) && !ARMED_STATES.has(previous)) {
      standings = loadStandings(timing.storage, timing.ids, timing.previous);
      finishedBest = null;
    }
    if (timing.status === "finished" && previous === "running") {
      const record = recordRun(standings, timing.times);
      saveStandings(timing.storage, timing.ids, record);
      finishedBest = bestTime(record);
    }
    return true;
  }

  function referenceLine() {
    if (target !== null) return `target ${formatTime(target)}`;
    const best = shown.timerStatus === "finished" && finishedBest !== null ? finishedBest : bestTime(standings);
    return best === null ? "" : `best ${formatTime(best)}`;
  }

  function renderSplit(timing) {
    const index = timing.times.length - 1;
    timer.split.hidden = timing.status === "running" && index < 0;
    if (index < 0) {
      timer.splitLabel.textContent = timing.status === "ready" ? "cross the start line" : "";
      timer.delta.textContent = "";
      timer.split.dataset.pace = "";
      timer.star.hidden = true;
      return;
    }
    const label = index === landmarks.length ? "finish" : `cp ${pad(index + 1)}`;
    timer.splitLabel.textContent = `${label} · ${formatTime(timing.times[index])}`;
    const delta = formatSplitDelta(standings.times ? timing.times[index] - standings.times[index] : NaN);
    timer.delta.textContent = delta.text;
    timer.split.dataset.pace = delta.pace;
    timer.star.hidden = !isBestSector(standings, timing.times, index);
  }

  function renderPace(timing, medalIndex) {
    const medal = MEDALS[medalIndex];
    paceLine.root.hidden = !medal;
    if (!medal) return;
    paceLine.medal.dataset.medal = medal.id;
    const index = timing.times.length - 1;
    let label = `${medal.id} pace`,
      value = "",
      pace = "";
    if (timing.status === "finished") label = medal.id;
    else if (index < 0) {
      label = `${medal.id} under`;
      value = formatTime(medal.time);
    } else {
      const delta = timing.times[index] - paceSplit(medal, standings, fractions, index);
      value = `${signedSeconds(delta)} s ${deltaGlyph(delta)}`;
      pace = paceOf(delta);
    }
    paceLine.label.textContent = label;
    paceLine.value.textContent = value;
    paceLine.value.dataset.pace = pace;
  }

  function renderTimer(timing) {
    const visible = TIMED_STATES.has(timing.status);
    if (shown.timerVisible !== visible) {
      shown.timerVisible = visible;
      timer.root.hidden = !visible;
    }
    const statusChanged = syncStandings(timing);
    if (!visible) return false;
    const elapsed = timing.status === "ready" ? 0 : timing.elapsed;
    if (shown.elapsed !== elapsed) {
      shown.elapsed = elapsed;
      timer.time.textContent = formatTime(elapsed);
    }
    const medalIndex = medalIndexFor(elapsed);
    if (!statusChanged && shown.splitCount === timing.times.length && shown.medalIndex === medalIndex) return true;
    shown.splitCount = timing.times.length;
    shown.medalIndex = medalIndex;
    timer.root.dataset.status = timing.status;
    write(timer.label, TIMER_LABELS[timing.status]);
    write(timer.best, referenceLine());
    renderSplit(timing);
    renderPace(timing, medalIndex);
    return true;
  }

  function hidePointer() {
    if (pointer.root.hidden) return;
    pointer.root.hidden = true;
    shown.pointerSight = undefined;
  }

  function renderPointer(graphics, car, target) {
    if (!target) return hidePointer();
    graphics.project(car.x, car.y, car.z, true, pointer.from);
    graphics.project(target.x, target.y, target.z, true, pointer.to);
    const angle =
      Math.round((Math.atan2(pointer.to.y - pointer.from.y, pointer.to.x - pointer.from.x) * RADIANS_TO_DEGREES) / POINTER_ANGLE_STEP) *
      POINTER_ANGLE_STEP;
    const distance =
      Math.round(Math.hypot(target.x - car.x, target.z - car.z) / POINTER_DISTANCE_STEP) * POINTER_DISTANCE_STEP;
    if (shown.pointerSight !== target.sight) {
      shown.pointerSight = target.sight;
      pointer.root.style.setProperty("--sight-color", target.color);
      pointer.name.textContent = target.title;
    }
    if (shown.pointerAngle !== angle) {
      shown.pointerAngle = angle;
      pointer.arrow.style.transform = `rotate(${angle}deg)`;
    }
    if (shown.pointerDistance !== distance) {
      shown.pointerDistance = distance;
      pointer.distance.textContent = `${distance} m`;
    }
    if (pointer.root.hidden) pointer.root.hidden = false;
  }

  return {
    renderStatus,
    renderTimer,
    renderPointer,
    hidePointer,
    setVisited: strip.setVisited,
    setNextSight: strip.setNext,
    paceSlot: timer.pace,
    get splitDelta() {
      return timer.delta.textContent;
    },
    layoutElements: [byId("rally-brand"), byId("rally-actions"), timer.root, status.root, byId("stamp")],
  };
}
