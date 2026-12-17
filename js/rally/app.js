import {
  createLandmarks,
  loadVisits,
  saveVisits,
  WORLD,
  SPAWN,
  START_LINE,
  FINISH_LINE,
  SNOW_LINE,
  driveHeightAt,
  roadAt,
  RIVER,
  CROSSINGS,
  RAILS,
  riverAt,
  crossingPoint,
  crossingDeckHeight,
} from "./world/world.js";
import { createCarState, resetCar, stepCar, FIXED_STEP } from "./sim/physics.js";
import { createScene } from "./render/scene.js";
import { RallyInput } from "./input/input.js";
import { RallyAudio } from "./audio/audio.js";
import { RallyStops } from "./sim/stops.js";
import { RallyTiming, formatTime, formatDelta } from "./sim/timing.js";
import { RallyRecovery } from "./sim/recovery.js";
import { enterImmersive } from "./input/fullscreen.js";
import { SECRETS } from "./world/secrets.js";
import { RallyRest } from "./sim/rest.js";
import { GRAPHICS_PROFILES, loadGraphicsQuality, saveGraphicsQuality } from "./core/graphics-profiles.js";
import { RallyFrameLoop } from "./core/frame-loop.js";
import { createEvents } from "./core/events.js";
import { createBench } from "./core/bench.js";
import { loadFeatures, disposeFeature } from "./features/index.js";
import * as world from "./world/world.js";
import * as THREE from "../vendor/three/three.module.min.js";

const byId = (id) => document.getElementById(id);
const pad = (value) => String(value).padStart(2, "0");
const SVG_NS = "http://www.w3.org/2000/svg";
const TAU = Math.PI * 2;
const RADIANS_TO_DEGREES = 180 / Math.PI;
const MS_TO_KMH = 3.6;
const UI_INTERVAL_SECONDS = 0.075;
const VIEWING_FPS = 30;
const CAMERA_SETTLE_MS = 2500;
const LAYOUT_SETTLE_MS = 600;
const TOAST_MS = 4300;
const RESTING_SPEED = 3;
const MAP_CAR_SCALE = 2.8;
const CAMERA_CARD_GAP = 24;
const SAFE_CROSSING_DISTANCE = 58;
const CROSSING_LABEL_RANGE = 95;
const SMALL_SCREEN_HEIGHT = 550;
const LABEL_MARGIN = { side: 90, top: 112, topSmall: 96, bottom: 132, bottomSmall: 88 };
const CARD_CLEARANCE = { right: 100, top: 10, bottom: 40 };
const LABEL_HEIGHTS = { tower: 19, arcade: 13 };
const DEFAULT_LABEL_HEIGHT = 11;
const POSE_FIELDS = ["x", "y", "z", "pitch", "roll", "suspension", "steer"];
const HUD_SLOTS = { top: ".rally-actions", bottom: ".driving-hints", overlay: "#rally" };
const MAP_DOT_RADIUS = 24;
const MAP_RIVER_STRIDE = 3;
const MAP_ROAD_STROKE_SCALE = 0.42;
const MINIMAP_VIEWBOX = "-420 -490 840 980";
const JUMP_COLOR = "#e5c07b";
const BRIDGE_COLOR = "#76c9d4";
const JUMP_LABEL_LEAD = 8;
const CROSSING_LABEL_HEIGHT = 7;
const LINE_LABEL_HEIGHT = 10;
const SHORT_NAMES = { "Supplier Success Accelerator": "Supplier Success" };

function svgElement(tag, attributes) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, value);
  return element;
}

function populateStack(container, stack, max = stack.length) {
  container.replaceChildren();
  for (const tech of stack.slice(0, max)) {
    const tag = document.createElement("span");
    tag.textContent = tech;
    container.append(tag);
  }
  if (stack.length > max) {
    const more = document.createElement("span");
    more.textContent = `+${stack.length - max}`;
    container.append(more);
  }
}

const shortName = (sight) => SHORT_NAMES[sight.name] ?? sight.name;

function shortestTurn(from, to) {
  const turn = (to - from) % TAU;
  if (turn > Math.PI) return turn - TAU;
  return turn < -Math.PI ? turn + TAU : turn;
}

export async function start() {
  const response = await fetch(new URL("../../resume.json", import.meta.url), {
    cache: "no-cache",
  });
  if (!response.ok)
    throw new Error(`Could not load resume (${response.status}).`);
  const resume = await response.json();
  const landmarks = createLandmarks(resume);
  if (!landmarks.length)
    throw new Error("No places to discover in this resume.");
  let storage;
  try {
    storage = window.localStorage;
  } catch {}
  let quality = loadGraphicsQuality(storage);
  const params = new URLSearchParams(window.location.search);
  const uncapped = params.has("bench") && params.has("uncapped");
  const events = createEvents();
  const graphics = createScene(byId("rally-scene"), landmarks, { quality });
  await graphics.prepare();
  const car = createCarState();
  const pose = { ...car };
  const previousPose = { ...car };
  const drift = { active: false, seconds: 0, distance: 0 };
  let airborne = false;
  const input = new RallyInput(byId("touch-surface"));
  const audio = new RallyAudio();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const portrait = window.matchMedia(
    "(pointer: coarse) and (orientation: portrait)",
  );
  const visits = loadVisits(storage, landmarks);
  const stops = new RallyStops(landmarks, storage);
  const timing = new RallyTiming(landmarks, storage);
  const recovery = new RallyRecovery();
  if (stops.checkpoint) {
    placeCar(stops.restartPose);
    graphics.snapCamera(car);
    byId("intro-description").textContent =
      `Continue from ${stops.checkpoint.name}. Your checkpoint and field notes are saved.`;
    byId("start-button").firstChild.textContent = "Continue driving ";
  }
  document.body.classList.toggle(
    "is-first-visit",
    !stops.checkpoint && !visits.size,
  );
  let started = false,
    blurred = false,
    stopped = false,
    pausedState = true;
  let currentSight = null,
    toastTimer = 0;
  const rest = new RallyRest(SECRETS, storage);
  const updateSecrets = () => {
    byId("secret-count").textContent =
      `SECRETS ${pad(rest.found.size)} / ${pad(rest.spots.length)}${rest.found.size === rest.spots.length ? " · you found them all" : " · stop by anything odd off the road"}`;
  };
  updateSecrets();
  let accumulator = 0,
    uiElapsed = 1,
    settleUntil = 0,
    lastFrameTime = 0;
  let layoutDirty = true,
    layoutSettleUntil = 0,
    viewportWidth = window.innerWidth,
    viewportHeight = window.innerHeight;
  let features = [];
  const pauseHolds = new Set();
  const frameLoop = new RallyFrameLoop(frame);
  const lastSafePose = { ...stops.restartPose };
  const environment = {
    rails: RAILS,
    snowLine: SNOW_LINE,
    heightAt: driveHeightAt,
    supportAt: driveHeightAt,
    waterAt: riverAt,
    onRoad: true,
    obstacles: null,
  };
  const view = {
    sight: null,
    orbit: false,
    paused: false,
    panelWidth: 0,
    checkpoint: null,
    crashed: false,
    parked: false,
  };
  const frameInfo = { alpha: 0, paused: true, reducedMotion: false, time: 0 };
  const cardRect = { right: 0, top: 0, bottom: 0 };
  const shown = {
    text: new Map(),
    speed: -1,
    altitude: NaN,
    ascent: NaN,
    drifting: false,
    mapX: NaN,
    mapZ: NaN,
    mapHeading: NaN,
    elapsed: undefined,
    status: "",
    splitCount: -1,
    reference: undefined,
    previous: undefined,
    nearbyReady: false,
    nearbyViewing: false,
    nearbyHidden: true,
    nextSight: undefined,
    nextStatus: "",
    timingNext: undefined,
    visitCount: -1,
  };
  const dom = {
    racePanel: byId("race-panel"),
    raceStatus: byId("race-status"),
    raceTime: byId("race-time"),
    raceSplitLabel: byId("race-split-label"),
    raceDelta: byId("race-delta"),
    raceNext: byId("race-next"),
    nextStop: byId("next-stop"),
    nearbyCard: byId("nearby-card"),
    secretLine: byId("secret-line"),
    speed: byId("speed"),
    driftStatus: byId("drift-status"),
    mapCar: byId("map-car"),
    altitude: byId("altitude"),
    ascentMeter: byId("ascent-meter"),
    helpDialog: byId("help-dialog"),
    travelDialog: byId("travel-dialog"),
  };
  let shownCheckpoint = stops.checkpoint,
    orbitPaused = reducedMotion.matches;
  const labels = [],
    mapDots = [],
    slots = [],
    destinations = [],
    splitNodes = [],
    statusNodes = [];
  const dialogs = [dom.helpDialog, dom.travelDialog];
  const panel = byId("project-panel");
  timing.travel(car);
  recovery.reset(car);

  byId("intro-count").textContent = pad(landmarks.length);
  for (const sight of landmarks) {
    const label = document.createElement("div");
    label.className = "world-label";
    label.style.setProperty("--sight-color", sight.color);
    const name = document.createElement("span");
    name.className = "world-label-name";
    const number = document.createElement("b");
    number.textContent = pad(sight.index + 1);
    name.append(
      number,
      document.createTextNode(shortName(sight)),
    );
    const subtitle = document.createElement("small");
    subtitle.textContent = `${sight.label} / ${Math.round(sight.elevation)} M`;
    label.append(name, subtitle);
    byId("world-labels").append(label);
    labels.push({
      element: label,
      hidden: false,
      screenX: NaN,
      screenY: NaN,
      height: LABEL_HEIGHTS[sight.type] ?? DEFAULT_LABEL_HEIGHT,
    });

    const dot = svgElement("g", {
      transform: `translate(${sight.x} ${sight.z})`,
      class: "map-dot",
      role: "button",
      tabindex: "0",
      "aria-label": `Go to ${sight.name}`,
    });
    dot.style.setProperty("--sight-color", sight.color);
    const title = svgElement("title", {});
    title.textContent = sight.name;
    dot.append(title);
    const marker = svgElement("circle", { r: MAP_DOT_RADIUS });
    const numeral = svgElement("text", {
      "text-anchor": "middle",
      dy: ".35em",
    });
    numeral.textContent = sight.index + 1;
    dot.append(marker, numeral);
    dot.addEventListener("click", () => travelTo(sight));
    dot.addEventListener("keydown", (event) => {
      if (["Enter", "Space"].includes(event.code)) {
        event.preventDefault();
        event.stopPropagation();
        travelTo(sight);
      }
    });
    byId("map-sights").append(dot);
    mapDots.push(dot);

    const slot = document.createElement("i");
    slot.style.setProperty("--sight-color", sight.color);
    byId("discovery-slots").append(slot);
    slots.push(slot);

    const item = document.createElement("li");
    const destination = document.createElement("button");
    destination.className = "travel-destination";
    destination.dataset.sight = sight.id;
    destination.style.setProperty("--sight-color", sight.color);
    destination.setAttribute(
      "aria-label",
      `Go to ${sight.name}, ${Math.round(sight.elevation)} metres`,
    );
    const order = document.createElement("span");
    order.className = "travel-number";
    order.textContent = pad(sight.index + 1);
    const text = document.createElement("span");
    text.className = "travel-info";
    const destinationName = document.createElement("strong");
    destinationName.textContent = sight.name;
    const caption = document.createElement("small");
    caption.textContent = `${sight.label} · ${Math.round(sight.elevation)} M`;
    const split = document.createElement("small");
    split.className = "travel-split";
    text.append(destinationName, caption, split);
    const status = document.createElement("span");
    status.className = "travel-status";
    status.textContent = "↗";
    status.setAttribute("aria-hidden", "true");
    destination.append(order, text, status);
    destination.addEventListener("click", () => travelTo(sight));
    item.append(destination);
    byId("travel-list").append(item);
    destinations.push(destination);
    splitNodes.push(split);
    statusNodes.push(status);
  }
  byId("map-river").append(
    svgElement("polyline", {
      points: RIVER.filter((_, i) => i % MAP_RIVER_STRIDE === 0)
        .map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`)
        .join(" "),
      class: "map-river",
    }),
  );
  const crossingLabels = CROSSINGS.map((crossing) => {
    const element = document.createElement("div");
    element.className = "world-label crossing-label";
    element.style.setProperty(
      "--sight-color",
      crossing.type === "jump" ? JUMP_COLOR : BRIDGE_COLOR,
    );
    const title = document.createElement("span");
    title.className = "world-label-name";
    title.textContent = `${crossing.type === "jump" ? "↗" : "≈"} ${crossing.label}`;
    const caption = document.createElement("small");
    caption.textContent =
      crossing.type === "jump"
        ? "KEEP YOUR SPEED / CLEAR THE RIVER"
        : crossing.style === "timber"
          ? "NO RAILS / MIND THE EDGE"
          : "OVER THE MOUNTAIN STREAM";
    element.append(title, caption);
    byId("world-labels").append(element);
    const along = crossing.type === "jump" ? -crossing.gap - JUMP_LABEL_LEAD : 0;
    return {
      element,
      hidden: false,
      screenX: NaN,
      screenY: NaN,
      ...crossingPoint(crossing, along),
      y: crossingDeckHeight(crossing, along) + CROSSING_LABEL_HEIGHT,
    };
  });
  for (const [line, title, caption] of [
    [START_LINE, "START / THE DESCENT", "CROSS THE LINE TO START THE CLOCK"],
    [FINISH_LINE, "FINISH", "ALL NINE CHECKPOINTS / ONE DESCENT"],
  ]) {
    const element = document.createElement("div");
    element.className = "world-label crossing-label";
    element.style.setProperty("--sight-color", JUMP_COLOR);
    const name = document.createElement("span");
    name.className = "world-label-name";
    name.textContent = title;
    const hint = document.createElement("small");
    hint.textContent = caption;
    element.append(name, hint);
    byId("world-labels").append(element);
    crossingLabels.push({
      element,
      hidden: false,
      screenX: NaN,
      screenY: NaN,
      x: line.x,
      z: line.z,
      y: line.elevation + LINE_LABEL_HEIGHT,
    });
  }
  for (const route of graphics.routes) {
    const points = route.samples
      .map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`)
      .join(" ");
    byId("map-routes").append(
      svgElement("polyline", {
        points,
        class: "map-road",
        "stroke-width": route.width * MAP_ROAD_STROKE_SCALE,
      }),
    );
  }
  byId("minimap").setAttribute("viewBox", MINIMAP_VIEWBOX);

  function setText(node, text) {
    if (shown.text.get(node) === text) return;
    shown.text.set(node, text);
    node.textContent = text;
  }

  function recordPose() {
    for (let i = 0; i < POSE_FIELDS.length; i++) previousPose[POSE_FIELDS[i]] = car[POSE_FIELDS[i]];
    previousPose.heading = car.heading;
  }

  function snapPose() {
    recordPose();
    Object.assign(pose, car);
  }

  function blendPose(alpha) {
    Object.assign(pose, car);
    for (let i = 0; i < POSE_FIELDS.length; i++) {
      const field = POSE_FIELDS[i];
      pose[field] = previousPose[field] + (car[field] - previousPose[field]) * alpha;
    }
    pose.heading = previousPose.heading + shortestTurn(previousPose.heading, car.heading) * alpha;
  }

  function placeCar(target) {
    resetCar(car, target);
    endDrift();
    airborne = false;
    snapPose();
  }

  function endDrift() {
    if (!drift.active) return;
    drift.active = false;
    events.emit("drift-end", { seconds: drift.seconds, distance: drift.distance });
  }

  function trackMotion(airtimeBefore) {
    if (airborne === car.grounded) {
      airborne = !car.grounded;
      if (airborne) events.emit("takeoff");
      else events.emit("land", { airtime: airtimeBefore, impact: car.landing });
    }
    if (car.drift && !drift.active) {
      drift.active = true;
      drift.seconds = drift.distance = 0;
      events.emit("drift-start");
    }
    if (!drift.active) return;
    if (!car.drift) return endDrift();
    drift.seconds += FIXED_STEP;
    drift.distance += car.speed * FIXED_STEP;
  }

  function setSafePose(target) {
    lastSafePose.x = target.x;
    lastSafePose.z = target.z;
    lastSafePose.heading = target.heading;
  }

  function touchLayout() {
    layoutDirty = true;
    layoutSettleUntil = performance.now() + LAYOUT_SETTLE_MS;
  }

  function measureCard() {
    const rect = (stops.viewing ? panel : dom.nearbyCard).getBoundingClientRect();
    cardRect.right = rect.right;
    cardRect.top = rect.top;
    cardRect.bottom = rect.bottom;
    layoutDirty = false;
  }

  function updateProgress() {
    const remainder = document.createElement("span");
    remainder.textContent = `/ ${pad(landmarks.length)}`;
    byId("visit-count").replaceChildren(
      document.createTextNode(`${pad(visits.size)} `),
      remainder,
    );
    landmarks.forEach((sight, index) => {
      const visited = visits.has(sight.id);
      labels[index].element.classList.toggle("visited", visited);
      mapDots[index].classList.toggle("visited", visited);
      slots[index].classList.toggle("visited", visited);
      destinations[index].classList.toggle("visited", visited);
      statusNodes[index].textContent = visited ? "✓ ↗" : "↗";
    });
    byId("visit-caption").textContent =
      visits.size === landmarks.length
        ? "every story found"
        : "places discovered";
    if (visits.size === landmarks.length)
      setText(dom.nextStop, "Every chapter. A whole mountain of work.");
  }
  updateProgress();
  updateCheckpoint();
  updateTiming();

  function raceStatusText(status) {
    if (status === "finished") return "FINISH / ALL CHECKPOINTS";
    if (status === "running") return isPaused() ? "DESCENT / PAUSED" : "DESCENT / ON THE CLOCK";
    return status === "ready" ? "READY / CROSS THE START LINE" : "FREE ROAM / START AT SUMMIT";
  }

  function updateTiming() {
    const status = timing.status;
    setText(dom.raceStatus, raceStatusText(status));
    const elapsed = status === "idle" ? null : timing.elapsed;
    if (shown.elapsed !== elapsed) {
      shown.elapsed = elapsed;
      dom.raceTime.textContent = formatTime(elapsed);
    }
    const splitCount = timing.times.length;
    if (
      shown.status === status &&
      shown.splitCount === splitCount &&
      shown.reference === timing.reference &&
      shown.previous === timing.previous
    )
      return;
    shown.status = status;
    shown.splitCount = splitCount;
    shown.reference = timing.reference;
    shown.previous = timing.previous;
    updateSplits(status === "finished", splitCount - 1);
  }

  function updateSplits(finished, index) {
    dom.racePanel.dataset.status = timing.status;
    dom.raceSplitLabel.textContent =
      index >= 0
        ? `${finished ? "FINISH" : `CP ${pad(index + 1)}`} · ${formatTime(timing.times[index])}`
        : "PREVIOUS DESCENT";
    const delta = index >= 0 ? timing.delta(index) : null;
    dom.raceDelta.textContent =
      index >= 0
        ? formatDelta(delta)
        : timing.previous
          ? formatTime(timing.previous.at(-1))
          : "-";
    dom.raceDelta.dataset.pace =
      delta === null ? "" : delta < 0 ? "ahead" : "behind";
    dom.raceNext.textContent = timing.next
      ? timing.next.id === "finish"
        ? "Next: the finish arch ↓"
        : `Next: ${pad(timing.next.index + 1)} / ${timing.next.name}`
      : finished
        ? "Descent complete. Another run?"
        : "Start in the circle before Rowte.io.";
    landmarks.forEach((sight, i) => {
      const current = timing.times[i],
        previous = timing.reference?.[i];
      splitNodes[i].textContent = Number.isFinite(current)
        ? `SPLIT ${formatTime(current)} · ${formatDelta(timing.delta(i))}`
        : Number.isFinite(previous)
          ? `PREVIOUS ${formatTime(previous)}`
          : "";
    });
  }

  function updateCheckpoint() {
    const name = stops.checkpoint?.name || "Summit start";
    byId("checkpoint-name").textContent = name;
    byId("checkpoint-button").setAttribute(
      "aria-label",
      `Restart from ${name} (R)`,
    );
    byId("checkpoint-button").title = `Restart from ${name} (R)`;
    landmarks.forEach((sight, index) => {
      mapDots[index].classList.toggle("checkpoint", stops.checkpoint === sight);
      destinations[index].classList.toggle(
        "checkpoint",
        stops.checkpoint === sight,
      );
    });
  }

  function announce(message) {
    byId("announcement").textContent = message;
    byId("toast").textContent = message;
    byId("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      byId("toast").hidden = true;
    }, TOAST_MS);
  }

  function isSuspended() {
    return (
      !started ||
      blurred ||
      document.hidden ||
      portrait.matches ||
      dom.helpDialog.open ||
      dom.travelDialog.open ||
      pauseHolds.size > 0 ||
      stopped
    );
  }

  function isPaused() {
    return isSuspended() || Boolean(stops.viewing);
  }

  function isDriving() {
    return !isPaused() && !recovery.crashed;
  }

  function targetFps() {
    return uncapped ? Infinity : GRAPHICS_PROFILES[quality].fps;
  }

  function syncRendering(invalidate = false) {
    const visible =
      !blurred && !document.hidden && !portrait.matches && !stopped;
    let fps = 0;
    if (!isSuspended()) {
      if (!stops.viewing) fps = targetFps();
      // A still project view keeps rendering until the camera has eased into its final pose.
      else if (
        (!orbitPaused && !reducedMotion.matches) ||
        performance.now() < settleUntil
      )
        fps = Math.min(VIEWING_FPS, targetFps());
    }
    frameLoop.setRate(fps);
    if (invalidate && visible) frameLoop.invalidate();
  }

  function syncInput() {
    input.enabled = isDriving();
    if (!input.enabled) {
      input.clear();
      accumulator = 0;
      audio.update(car, 0, true);
    }
    byId("rally-scene").inert = portrait.matches;
    byId("intro").inert = portrait.matches;
    panel.inert = portrait.matches;
    dom.racePanel.inert = portrait.matches;
    document.querySelector(".rally-header").inert = portrait.matches;
    updateTiming();
    syncRendering();
    const paused = isPaused();
    if (started && paused !== pausedState) {
      pausedState = paused;
      events.emit(paused ? "pause" : "resume");
    }
  }

  function holdPause(reason) {
    pauseHolds.add(reason);
    syncInput();
    return () => {
      pauseHolds.delete(reason);
      syncInput();
      syncRendering(true);
    };
  }

  function focusGame() {
    if (started && !isSuspended())
      byId(stops.viewing ? "project-title" : "rally-scene").focus({
        preventScroll: true,
      });
  }

  function openHelp() {
    if (stopped || portrait.matches || pauseHolds.size > 0 || dialogs.some((dialog) => dialog.open))
      return;
    dom.helpDialog.showModal();
    document.body.classList.remove("is-first-visit");
    syncInput();
  }

  function openTravel() {
    if (stopped || portrait.matches || pauseHolds.size > 0 || dom.travelDialog.open) return;
    dialogs.forEach((dialog) => {
      if (dialog.open) dialog.close();
    });
    dom.travelDialog.showModal();
    syncInput();
  }

  function beginDriving() {
    byId("intro").hidden = true;
    document.body.classList.remove("is-first-visit");
    document.body.classList.add("is-driving");
    if (started) return;
    started = true;
    pausedState = isPaused();
    events.emit("start");
  }

  function clearEffects() {
    graphics.crashEffect.clear();
    graphics.splashEffect.clear();
    graphics.fireworks.clear();
  }

  function travelTo(sight) {
    if (stopped || portrait.matches) return;
    enterImmersive();
    closeProject(false);
    input.clear();
    accumulator = 0;
    const arrival = sight?.arrival || SPAWN;
    placeCar(arrival);
    if (sight) stops.activate(sight);
    else stops.resetToSummit();
    stops.clearApproach();
    stops.update(car, 0);
    shownCheckpoint = stops.checkpoint;
    updateCheckpoint();
    setSafePose(arrival);
    timing.travel(car);
    recovery.reset(car);
    clearEffects();
    updateTiming();
    graphics.snapCamera(car);
    beginDriving();
    dialogs.forEach((dialog) => {
      if (dialog.open) dialog.close();
    });
    setNearby(null);
    discover();
    syncInput();
    focusGame();
    announce(
      !sight
        ? "Summit start. Cross the chequered line to start the clock."
        : `${sight.name} · Free roam. New run returns to the start circle.`,
    );
    events.emit("travel", { sight });
  }

  function showProject() {
    if (isPaused() || recovery.crashed || !stops.ready) return;
    const sight = stops.open();
    if (!sight) return;
    placeCar({ x: car.x, z: car.z, heading: car.heading });
    panel.style.setProperty("--rally-red", sight.color);
    byId("project-eyebrow").textContent =
      `${pad(sight.index + 1)} / ${sight.label} / ${Math.round(sight.elevation)} M`;
    byId("project-title").textContent = sight.name;
    byId("project-meta").textContent =
      `${sight.company} · ${sight.role} · ${sight.period}`;
    byId("project-description").textContent = sight.description;
    populateStack(byId("project-stack"), sight.stack);
    byId("project-sections").replaceChildren();
    for (const subsection of sight.subsections) {
      const section = document.createElement("section");
      section.className = "project-section";
      const heading = document.createElement("h3");
      heading.textContent = subsection.title || "What I built";
      const list = document.createElement("ul");
      for (const item of subsection.items || []) {
        const li = document.createElement("li");
        li.textContent = item;
        list.append(li);
      }
      section.append(heading, list);
      byId("project-sections").append(section);
    }
    let url;
    try {
      url = new URL(sight.url);
    } catch {}
    const safeUrl = url && ["https:", "http:"].includes(url.protocol);
    byId("project-link").hidden = !safeUrl;
    if (safeUrl) byId("project-link").href = url.href;
    else byId("project-link").removeAttribute("href");
    panel.hidden = false;
    panel.classList.remove("expanded");
    byId("expand-project").setAttribute("aria-expanded", "false");
    byId("expand-project").textContent = "Wider view ↔";
    byId("project-scroll").scrollTop = 0;
    byId("details-button").setAttribute("aria-expanded", "true");
    setNearby(currentSight);
    orbitPaused = reducedMotion.matches;
    updateOrbitButton();
    settleUntil = performance.now() + CAMERA_SETTLE_MS;
    document.body.classList.add("is-viewing-project");
    touchLayout();
    syncInput();
    byId("project-title").focus({ preventScroll: true });
    events.emit("project-open", { sight });
  }

  function updateOrbitButton() {
    byId("orbit-button").setAttribute("aria-pressed", String(orbitPaused));
    byId("orbit-button").textContent = orbitPaused
      ? "Resume camera ▶"
      : "Pause camera Ⅱ";
    byId("orbit-button").disabled = reducedMotion.matches;
    if (reducedMotion.matches) byId("orbit-button").textContent = "Still view";
  }

  function closeProject(focus = true) {
    const wasViewing = Boolean(stops.viewing);
    stops.close();
    panel.hidden = true;
    document.body.classList.remove("is-viewing-project");
    byId("details-button").setAttribute("aria-expanded", "false");
    setNearby(stops.nearby);
    touchLayout();
    syncInput();
    if (focus) focusGame();
    if (wasViewing) events.emit("project-close");
  }

  function setNearby(sight) {
    const viewing = Boolean(stops.viewing),
      ready = Boolean(stops.ready);
    if (
      sight === currentSight &&
      ready === shown.nearbyReady &&
      viewing === shown.nearbyViewing
    )
      return;
    const changed = currentSight !== sight;
    currentSight = sight;
    shown.nearbyReady = ready;
    shown.nearbyViewing = viewing;
    shown.nearbyHidden = !sight || viewing;
    dom.nearbyCard.hidden = shown.nearbyHidden;
    touchLayout();
    if (!sight) return;
    dom.nearbyCard.classList.toggle("ready", ready);
    byId("stop-hint").textContent = ready
      ? "Parked. Take a closer look."
      : "Brake to a stop to explore.";
    byId("details-button").hidden = !ready;
    byId("details-button").disabled = !ready;
    if (!changed) return;
    dom.nearbyCard.style.setProperty("--sight-color", sight.color);
    byId("nearby-label").textContent = `${pad(sight.index + 1)} / ${sight.label}`;
    byId("nearby-name").textContent = sight.name;
    byId("nearby-description").textContent = sight.description;
    populateStack(byId("nearby-stack"), sight.stack, 4);
  }

  function nextUnvisited(progress) {
    for (const sight of landmarks)
      if (!visits.has(sight.id) && sight.courseDistance >= progress - 1) return sight;
    return null;
  }

  function nextStopText(next) {
    if (timing.status === "finished") return "Descent complete. Every checkpoint cleared.";
    if (timing.next)
      return timing.next.id === "finish"
        ? "All checkpoints cleared. Finish under the arch ↓"
        : `Next checkpoint: ${pad(timing.next.index + 1)} / ${timing.next.name}`;
    if (visits.size === landmarks.length) return "Every chapter. A whole mountain of work.";
    if (next)
      return `Next lookout: ${shortName(next)}`;
    return `${landmarks.length - visits.size} stories left. Choose one in Projects ↗`;
  }

  function discover(road = roadAt(car.x, car.z)) {
    const sight = stops.reached;
    if (sight && !visits.has(sight.id)) {
      visits.add(sight.id);
      saveVisits(storage, visits);
      updateProgress();
      if (visits.size === landmarks.length)
        announce("Every story found. What a ride. Thanks for coming along!");
      events.emit("discover", { sight });
    }
    setNearby(stops.nearby);
    const next = nextUnvisited(road?.progress ?? 0);
    if (
      shown.nextSight === next &&
      shown.visitCount === visits.size &&
      shown.nextStatus === timing.status &&
      shown.timingNext === timing.next
    )
      return;
    shown.nextSight = next;
    shown.visitCount = visits.size;
    shown.nextStatus = timing.status;
    shown.timingNext = timing.next;
    setText(dom.nextStop, nextStopText(next));
  }

  function restartCheckpoint() {
    closeProject(false);
    input.clear();
    accumulator = 0;
    placeCar(stops.restartPose);
    stops.clearApproach();
    stops.update(car, 0);
    setSafePose(stops.restartPose);
    recovery.reset(car);
    clearEffects();
    graphics.snapCamera(car);
    setNearby(null);
    discover();
    syncInput();
    focusGame();
    announce(`Restarted at ${stops.checkpoint?.name || "the summit start"}.`);
    events.emit("restart");
  }

  function mount(element, slot) {
    if (slot === "help") dom.helpDialog.querySelector(".dialog-bottom").before(element);
    else if (Object.hasOwn(HUD_SLOTS, slot)) document.querySelector(HUD_SLOTS[slot]).append(element);
    else throw new Error(`Unknown HUD slot "${slot}".`);
    return element;
  }

  input.onAction = (code) => {
    if (code === "Escape") {
      if (stops.viewing) closeProject();
      else openHelp();
    }
    if (code === "KeyR" && !isSuspended()) restartCheckpoint();
    if (code === "KeyE") {
      if (stops.viewing) closeProject();
      else showProject();
    }
    if (code === "KeyM") openTravel();
  };
  input.onBind = (code, label) => {
    if (!label) return;
    const row = document.createElement("div"),
      term = document.createElement("dt"),
      key = document.createElement("kbd"),
      description = document.createElement("dd");
    key.textContent = code.replace(/^(Key|Digit)/, "");
    description.textContent = label;
    term.append(key);
    row.append(term, description);
    document.querySelector(".keyboard-guide").append(row);
    return row;
  };
  byId("start-button").addEventListener("click", () => {
    if (portrait.matches || stopped) return;
    enterImmersive();
    beginDriving();
    syncInput();
    focusGame();
    if (window.matchMedia("(pointer: coarse)").matches)
      announce(
        "Left half: steer left and right buttons. Right half: gas, brake and handbrake.",
      );
  });
  for (const id of ["help-button", "intro-help-button"])
    byId(id).addEventListener("click", openHelp);
  byId("map-toggle").addEventListener("click", () => {
    const mapShown = document.body.classList.toggle("show-map");
    byId("map-toggle").setAttribute("aria-pressed", String(mapShown));
  });
  for (const id of ["travel-button", "map-button", "intro-travel-button"])
    byId(id).addEventListener("click", openTravel);
  byId("details-button").addEventListener("click", showProject);
  byId("reset-button").addEventListener("click", () => {
    restartCheckpoint();
    dom.helpDialog.close();
  });
  byId("checkpoint-button").addEventListener("click", restartCheckpoint);
  byId("summit-button").addEventListener("click", () => travelTo(null));
  for (const id of ["close-project", "resume-driving"])
    byId(id).addEventListener("click", () => closeProject());
  byId("orbit-button").addEventListener("click", () => {
    orbitPaused = !orbitPaused;
    updateOrbitButton();
    settleUntil = performance.now() + CAMERA_SETTLE_MS;
    syncRendering(true);
  });
  byId("expand-project").addEventListener("click", () => {
    const expanded = panel.classList.toggle("expanded");
    byId("expand-project").setAttribute("aria-expanded", String(expanded));
    byId("expand-project").textContent = expanded
      ? "Compact view ↔"
      : "Wider view ↔";
    settleUntil = performance.now() + CAMERA_SETTLE_MS;
    touchLayout();
    syncRendering(true);
  });
  panel.addEventListener("keydown", (event) => {
    if (
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      !input.isAction(event.code)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    input.dispatch(event.code);
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) orbitPaused = true;
    updateOrbitButton();
    syncRendering(true);
  });
  for (const option of byId("graphics-quality").options)
    option.textContent = option.textContent.replace(
      /\d+ FPS/,
      `${GRAPHICS_PROFILES[option.value].fps} FPS`,
    );
  byId("graphics-quality").value = quality;
  byId("graphics-quality").addEventListener("change", async (event) => {
    quality = event.target.value;
    await graphics.setQuality(quality);
    saveGraphicsQuality(storage, quality);
    syncRendering(true);
    events.emit("quality", { quality });
  });
  byId("sound-button").addEventListener("click", async () => {
    try {
      const enabled = await audio.toggle();
      byId("sound-button").setAttribute("aria-pressed", String(enabled));
      byId("sound-button").querySelector("span").textContent = enabled
        ? "Sound on"
        : "Sound off";
      audio.update(car, 0, isPaused());
    } catch {
      announce(
        "Sound is unavailable in this browser. The road is still yours.",
      );
    }
    focusGame();
  });
  document
    .querySelectorAll("[data-close]")
    .forEach((button) =>
      button.addEventListener("click", () => byId(button.dataset.close).close()),
    );
  for (const dialog of dialogs) {
    dialog.addEventListener("close", () => {
      syncInput();
      focusGame();
    });
    dialog.addEventListener("click", (event) => {
      const rect = dialog.getBoundingClientRect();
      if (
        event.target === dialog &&
        (event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom)
      )
        dialog.close();
    });
  }
  window.addEventListener("blur", () => {
    blurred = true;
    syncInput();
  });
  window.addEventListener("focus", () => {
    blurred = false;
    syncInput();
    syncRendering(true);
  });
  document.addEventListener("visibilitychange", () => {
    syncInput();
    syncRendering(true);
  });
  portrait.addEventListener("change", () => {
    if (portrait.matches)
      dialogs.forEach((dialog) => {
        if (dialog.open) dialog.close();
      });
    graphics.resize();
    touchLayout();
    syncInput();
    syncRendering(true);
  });
  window.addEventListener("resize", () => {
    graphics.resize();
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;
    settleUntil = performance.now() + CAMERA_SETTLE_MS;
    touchLayout();
    syncInput();
    syncRendering(true);
  });
  byId("touch-surface").addEventListener("pointerdown", enterImmersive);
  byId("rally-scene").addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stopped = true;
    syncInput();
    document.body.classList.add("has-error");
    closeProject(false);
    byId("intro").hidden = true;
    dom.nearbyCard.hidden = true;
    dialogs.forEach((dialog) => {
      if (dialog.open) dialog.close();
    });
    byId("error-message").textContent =
      "The graphics connection was interrupted. Reload to get back on the road; your discoveries are saved.";
    byId("error-panel").hidden = false;
    byId("retry-button").onclick = () => window.location.reload();
  });

  function runFeatures(method, dt, info) {
    for (let i = 0; i < features.length; i++) {
      const record = features[i];
      if (!record.feature[method]) continue;
      try {
        record.feature[method](dt, info);
      } catch (error) {
        console.error(`Résumé Rally: feature "${record.id}" failed in ${method} and was removed.`, error);
        features.splice(i--, 1);
        disposeFeature(record);
      }
    }
  }

  function recover(outcome) {
    const target = outcome === "splash" ? lastSafePose : stops.restartPose;
    placeCar(target);
    recovery.reset(car);
    graphics.crashEffect.clear();
    graphics.splashEffect.clear();
    input.clear();
    accumulator = 0;
    stops.clearApproach();
    graphics.snapCamera(car);
    setNearby(null);
    syncInput();
    announce(
      outcome === "splash"
        ? "Splashed down. Back on the bank. Keep some speed for the jump!"
        : `Back at ${stops.checkpoint?.name || "the summit"}.${timing.status === "running" ? " The clock keeps running." : " Ready to drive."}`,
    );
    events.emit("respawn", { reason: outcome === "splash" ? "water" : "crash" });
  }

  function handleRecovery(outcome) {
    if (outcome === "water-entry") {
      graphics.splashEffect.splash(car, riverAt(car.x, car.z)?.y ?? car.y, reducedMotion.matches);
      audio.impact("splash");
      events.emit("water-entry");
    } else if (outcome === "explode") {
      graphics.crashEffect.explode(car, reducedMotion.matches);
      audio.impact("boom");
      stops.clearApproach();
      setNearby(null);
      syncInput();
      announce("BOOM! Back to your checkpoint…");
      events.emit("explode");
    } else recover(outcome);
  }

  function fixedStep(control) {
    recordPose();
    environment.onRoad = graphics.isRoad(car.x, car.z);
    environment.obstacles = graphics.obstaclesNear(car.x, car.z);
    if (!recovery.crashed) {
      const airtimeBefore = car.airtime;
      stepCar(car, control, FIXED_STEP, environment);
      trackMotion(airtimeBefore);
    }
    const outcome = recovery.update(car, FIXED_STEP);
    if (outcome) handleRecovery(outcome);
    runFeatures("fixedUpdate", FIXED_STEP);
  }

  function updateRules(dt) {
    stops.update(car, dt);
    if (shownCheckpoint !== stops.checkpoint) {
      shownCheckpoint = stops.checkpoint;
      updateCheckpoint();
      announce(`${stops.checkpoint.name} · Checkpoint saved. R restarts here.`);
      events.emit("checkpoint", { sight: stops.checkpoint });
    }
    const wasRunning = timing.status === "running";
    const split = timing.update(car, dt, stops.reached);
    if (!wasRunning && timing.status === "running") events.emit("run-start");
    if (!split) return;
    discover();
    const parts = [
      split.finished ? "FINISH" : `CP ${pad(split.index + 1)}`,
      formatTime(split.time),
      `${formatDelta(split.delta)}${split.delta === null ? "" : " vs previous descent"}`,
    ];
    events.emit("split", split);
    if (split.finished) {
      graphics.fireworks.launch(FINISH_LINE, reducedMotion.matches);
      events.emit("run-finish", { times: timing.times, parts });
    }
    announce(parts.join(" · "));
  }

  function updateSecret(dt, paused) {
    const arrival = rest.update(car, dt, !paused && car.grounded);
    if (!arrival.arrived) return;
    audio.cue(rest.visit.sound);
    if (arrival.discovered) {
      updateSecrets();
      announce(`Secret ${pad(rest.found.size)} / ${pad(rest.spots.length)} · ${rest.visit.name}`);
    }
    events.emit("secret", { spot: rest.visit, discovered: arrival.discovered });
  }


  function updateMapCar() {
    const mapX = Math.round(pose.x * 100),
      mapZ = Math.round(pose.z * 100),
      mapHeading = Math.round(pose.heading * RADIANS_TO_DEGREES * 10);
    if (mapX === shown.mapX && mapZ === shown.mapZ && mapHeading === shown.mapHeading) return;
    shown.mapX = mapX;
    shown.mapZ = mapZ;
    shown.mapHeading = mapHeading;
    dom.mapCar.setAttribute(
      "transform",
      `translate(${mapX / 100} ${mapZ / 100}) rotate(${mapHeading / 10}) scale(${MAP_CAR_SCALE})`,
    );
  }

  function awayFromCrossings() {
    for (const crossing of CROSSINGS)
      if (Math.hypot(car.x - crossing.x, car.z - crossing.z) <= SAFE_CROSSING_DISTANCE) return false;
    return true;
  }

  function updateHud(paused) {
    updateTiming();
    const speed = Math.round(car.speed * MS_TO_KMH);
    if (shown.speed !== speed) {
      shown.speed = speed;
      dom.speed.textContent = speed;
    }
    const drifting = Boolean(car.drift) && !paused;
    if (shown.drifting !== drifting) {
      shown.drifting = drifting;
      dom.driftStatus.classList.toggle("visible", drifting);
    }
    updateMapCar();
    const altitude = Math.round(pose.y);
    if (shown.altitude !== altitude) {
      shown.altitude = altitude;
      dom.altitude.textContent = `${altitude} m`;
    }
    const ascent = Math.round(Math.max(0, Math.min(1, pose.y / WORLD.summit)) * 1000) / 10;
    if (shown.ascent !== ascent) {
      shown.ascent = ascent;
      dom.ascentMeter.style.setProperty("--ascent", `${ascent}%`);
    }
    if (paused) return;
    const road = roadAt(car.x, car.z);
    discover(road);
    // Water recovery must land on a safe stretch of road, so crossings never become the safe pose.
    if (car.grounded && !car.inWater && road && road.distance < road.width / 2 && awayFromCrossings())
      setSafePose(road);
  }

  function labelVisible(projected, cardShown) {
    const small = viewportHeight < SMALL_SCREEN_HEIGHT;
    return (
      projected.visible &&
      projected.x > LABEL_MARGIN.side &&
      projected.x < viewportWidth - LABEL_MARGIN.side &&
      projected.y > (small ? LABEL_MARGIN.topSmall : LABEL_MARGIN.top) &&
      projected.y < viewportHeight - (small ? LABEL_MARGIN.bottomSmall : LABEL_MARGIN.bottom) &&
      !(
        cardShown &&
        projected.x < cardRect.right + CARD_CLEARANCE.right &&
        projected.y > cardRect.top - CARD_CLEARANCE.top &&
        projected.y < cardRect.bottom + CARD_CLEARANCE.bottom
      )
    );
  }

  function placeLabel(label, projected, visible) {
    if (label.hidden === visible) {
      label.hidden = !visible;
      label.element.hidden = !visible;
    }
    if (!visible) return;
    const screenX = Math.round(projected.x),
      screenY = Math.round(projected.y);
    if (screenX === label.screenX && screenY === label.screenY) return;
    label.screenX = screenX;
    label.screenY = screenY;
    label.element.style.transform = `translate(${screenX}px, ${screenY}px) translate(-50%, -100%)`;
  }

  function updateLabels() {
    const viewing = Boolean(stops.viewing),
      cardShown = viewing || !shown.nearbyHidden;
    for (let i = 0; i < landmarks.length; i++) {
      const projected = graphics.project(landmarks[i].x, labels[i].height, landmarks[i].z);
      placeLabel(labels[i], projected, !viewing && labelVisible(projected, cardShown));
    }
    for (let i = 0; i < crossingLabels.length; i++) {
      const label = crossingLabels[i];
      const projected = graphics.project(label.x, label.y, label.z, true);
      const near = Math.hypot(pose.x - label.x, pose.z - label.z) <= CROSSING_LABEL_RANGE;
      placeLabel(label, projected, !viewing && near && labelVisible(projected, cardShown));
    }
  }

  function simulate(dt, paused, control) {
    if (paused) {
      accumulator = 0;
      snapPose();
      return;
    }
    accumulator += dt;
    while (accumulator >= FIXED_STEP) {
      accumulator -= FIXED_STEP;
      fixedStep(control);
    }
    updateRules(dt);
    blendPose(accumulator / FIXED_STEP);
  }

  function frame(time, dt) {
    if (stopped) return;
    const paused = isPaused();
    const control = input.sample();
    simulate(dt, paused, control);
    updateSecret(dt, paused);
    const stopSight = stops.viewing || (stops.ready ? stops.nearby : null);
    const resting = Boolean(rest.visit) && car.speed < RESTING_SPEED;
    const parked = resting && !control.throttle;
    if (dom.secretLine.hidden === resting) {
      dom.secretLine.hidden = !resting;
      if (resting) dom.secretLine.textContent = rest.visit.line;
    }
    if (layoutDirty || time < layoutSettleUntil) measureCard();
    view.sight = stopSight || (resting ? rest.visit.sight : null);
    view.orbit = Boolean(stops.viewing);
    view.paused = orbitPaused;
    view.panelWidth = stopSight ? cardRect.right + CAMERA_CARD_GAP : 0;
    view.checkpoint = stops.checkpoint;
    view.crashed = recovery.crashed;
    view.parked = parked;
    const renderDt = isSuspended() && started ? 0 : dt;
    frameInfo.alpha = paused ? 0 : accumulator / FIXED_STEP;
    frameInfo.paused = paused;
    frameInfo.reducedMotion = reducedMotion.matches;
    frameInfo.time = time;
    runFeatures("update", renderDt, frameInfo);
    graphics.render(pose, renderDt, !paused && !recovery.crashed, reducedMotion.matches, view);
    if (dt > 0) graphics.reportFrame?.(time - lastFrameTime);
    lastFrameTime = time;
    audio.update(car, control.throttle, paused, parked);
    uiElapsed += dt;
    if (uiElapsed >= UI_INTERVAL_SECONDS) {
      uiElapsed = 0;
      updateHud(paused);
    }
    updateLabels();
    syncRendering();
  }

  const game = {
    car,
    pose,
    control: input.value,
    landmarks,
    world,
    graphics,
    audio,
    input,
    timing,
    stops,
    recovery,
    rest,
    storage,
    events,
    quality: () => quality,
    reducedMotion: () => reducedMotion.matches,
    isPaused,
    isDriving,
    holdPause,
    announce,
    travelTo,
    restartCheckpoint,
    three: THREE,
    hud: { mount },
  };
  graphics.render(pose, 1 / 60, false, reducedMotion.matches, view);
  features = await loadFeatures(game, params);
  if (params.has("debug") || params.has("bench")) window.__rally = game;
  if (params.has("bench")) {
    try {
      game.bench = await createBench(game);
    } catch (error) {
      console.error("Résumé Rally: bench mode is unavailable.", error);
    }
  }
  byId("loading").hidden = true;
  byId("intro").hidden = false;
  document.body.classList.remove("is-loading");
  syncInput();
  syncRendering(true);
}
