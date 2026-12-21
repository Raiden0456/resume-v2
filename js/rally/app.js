import {
  createLandmarks,
  loadVisits,
  saveVisits,
  WORLD,
  SPAWN,
  FINISH_LINE,
  SNOW_LINE,
  driveHeightAt,
  roadAt,
  RIVER,
  CROSSINGS,
  RAILS,
  riverAt,
} from "./world/world.js";
import { createCarState, resetCar, stepCar, FIXED_STEP } from "./sim/physics.js";
import { createScene } from "./render/scene.js";
import { RallyInput } from "./input/input.js";
import { RallyAudio } from "./audio/audio.js";
import { RallyStops } from "./sim/stops.js";
import { RallyTiming, formatTime } from "./sim/timing.js";
import { RallyRecovery } from "./sim/recovery.js";
import { enterImmersive } from "./input/fullscreen.js";
import { SECRETS } from "./world/secrets.js";
import { RallyRest } from "./sim/rest.js";
import { GRAPHICS_PROFILES, loadGraphicsQuality, saveGraphicsQuality } from "./core/graphics-profiles.js";
import { RallyFrameLoop } from "./core/frame-loop.js";
import { createEvents } from "./core/events.js";
import { createBench } from "./core/bench.js";
import { loadFeatures, disposeFeature } from "./features/index.js";
import { byId, element, pad } from "./ui/dom.js";
import { createHud } from "./ui/hud.js";
import { createWorldLabels, shortName } from "./ui/labels.js";
import { createLookoutCard } from "./ui/lookout-card.js";
import { createProjectPanel } from "./ui/project-panel.js";
import { createSheet } from "./ui/sheet.js";
import { createIntro } from "./ui/intro.js";
import { createAnnouncer, PRIORITY } from "./ui/announcer.js";
import * as world from "./world/world.js";
import * as THREE from "../vendor/three/three.module.min.js";

const TAU = Math.PI * 2;
const MS_TO_KMH = 3.6;
const UI_INTERVAL_SECONDS = 0.075;
const VIEWING_FPS = 30;
const CAMERA_SETTLE_MS = 2500;
const LAYOUT_SETTLE_MS = 600;
const RESTING_SPEED = 3;
const CAMERA_CARD_GAP = 24;
const SAFE_CROSSING_DISTANCE = 58;
const POINTER_OFF_ROAD_METRES = 15;
const POINTER_IDLE_SECONDS = 5;
const POINTER_IDLE_SPEED = 1;
const MINUTES_PER_RUN = "~2 min";
const POSE_FIELDS = ["x", "y", "z", "pitch", "roll", "suspension", "steer"];
const HUD_SLOTS = {
  bottom: "hud-bottom-slot",
  overlay: "rally",
  pace: "race-pace",
  controls: "controls-slot",
  settings: "settings-slot",
  help: "settings-slot",
};

function shortestTurn(from, to) {
  const turn = (to - from) % TAU;
  if (turn > Math.PI) return turn - TAU;
  return turn < -Math.PI ? turn + TAU : turn;
}

function pointerTargets(landmarks) {
  const targets = new Map(
    landmarks.map((sight) => [
      sight,
      {
        sight,
        x: sight.marker[0],
        y: sight.elevation,
        z: sight.marker[1],
        color: sight.color,
        title: `${pad(sight.index + 1)} ${shortName(sight)}`,
      },
    ]),
  );
  targets.set("finish", {
    sight: FINISH_LINE,
    x: FINISH_LINE.x,
    y: FINISH_LINE.elevation,
    z: FINISH_LINE.z,
    color: "var(--fg-bright)",
    title: "Finish line",
  });
  return targets;
}

export async function start() {
  const response = await fetch(new URL("../../resume.json", import.meta.url), {
    cache: "no-cache",
  });
  if (!response.ok) throw new Error(`Could not load resume (${response.status}).`);
  const resume = await response.json();
  const landmarks = createLandmarks(resume);
  if (!landmarks.length) throw new Error("No places to discover in this resume.");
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
  const portrait = window.matchMedia("(pointer: coarse) and (orientation: portrait)");
  const visits = loadVisits(storage, landmarks);
  const stops = new RallyStops(landmarks, storage);
  const timing = new RallyTiming(landmarks, storage);
  const recovery = new RallyRecovery();
  const rest = new RallyRest(SECRETS, storage);
  if (stops.checkpoint) {
    placeCar(stops.restartPose);
    graphics.snapCamera(car);
  }
  let started = false,
    blurred = false,
    stopped = false,
    pausedState = true,
    accumulator = 0,
    uiElapsed = 1,
    settleUntil = 0,
    lastFrameTime = 0,
    layoutDirty = true,
    layoutTimer = 0,
    idleSeconds = 0,
    roadProgress = 0,
    timerShown = false,
    shownCheckpoint = stops.checkpoint,
    orbitPaused = reducedMotion.matches,
    features = [];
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
  const labelState = { viewing: false, cardSight: null, startHidden: false };
  const cardRect = { right: 0 };
  const targets = pointerTargets(landmarks);
  const secretLine = byId("secret-line");

  const announcer = createAnnouncer({ slot: byId("stamp"), liveRegion: byId("announcement") });
  const announce = (message) => announcer.stamp(message);
  const hud = createHud({ landmarks, world });
  const labels = createWorldLabels({ container: byId("world-labels"), landmarks, world });
  const lookoutCard = createLookoutCard({ onRead: showProject });
  const projectPanel = createProjectPanel({
    landmarks,
    resume,
    timing,
    input,
    onClose: () => closeProject(),
    onNavigate: (sight) => readProject(sight, { quiet: true }),
  });
  const sheet = createSheet({
    landmarks,
    routes: graphics.routes,
    river: RIVER,
    onRead: readProject,
    onDrive: travelTo,
    onRestart: () => {
      sheet.close();
      restartCheckpoint();
    },
    onNewRun: () => travelTo(null),
    onSound: toggleSound,
    onQuality: setQuality,
    onClose() {
      syncInput();
      focusGame();
    },
  });
  const intro = createIntro({
    facts: [
      [String(landmarks.length), "lookouts"],
      [`${WORLD.summit} m`, "descent"],
      [MINUTES_PER_RUN, "per run"],
      [String(SECRETS.length), "secrets"],
    ],
    lastRun: timing.previous?.at(-1),
    resumed: Boolean(stops.checkpoint),
    onStart: startDriving,
    onList: () => openSheet("projects"),
  });
  timing.travel(car);
  recovery.reset(car);
  updateProgress();
  updateCheckpoint();
  updateSecrets();
  sheet.setQuality(quality);

  function updateSecrets() {
    sheet.setSecrets(rest.found.size, rest.spots.length);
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
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(() => {
      layoutDirty = true;
    }, LAYOUT_SETTLE_MS);
  }

  function measureLayout() {
    layoutDirty = false;
    const card = stops.viewing ? projectPanel.element : lookoutCard.visible ? lookoutCard.element : null;
    cardRect.right = card ? card.getBoundingClientRect().right : 0;
    labels.measure([...hud.layoutElements, lookoutCard.element]);
  }

  function updateProgress() {
    labels.setVisited(visits);
    hud.setVisited(visits);
    projectPanel.setVisited(visits);
    sheet.setVisited(visits);
  }

  function updateCheckpoint() {
    sheet.setCheckpoint(stops.checkpoint);
  }

  function isSuspended() {
    return (
      !started ||
      blurred ||
      document.hidden ||
      portrait.matches ||
      sheet.isOpen ||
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
    const visible = !blurred && !document.hidden && !portrait.matches && !stopped;
    let fps = 0;
    if (!isSuspended()) {
      if (!stops.viewing) fps = targetFps();
      // A still project view keeps rendering until the camera has eased into its final pose.
      else if ((!orbitPaused && !reducedMotion.matches) || performance.now() < settleUntil)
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
    byId("rally-scene").inert = portrait.matches || Boolean(stops.viewing);
    intro.element.inert = portrait.matches;
    projectPanel.element.inert = portrait.matches;
    document.querySelector(".rally-header").inert = portrait.matches;
    renderTimer();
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
      byId(stops.viewing ? "project-title" : "rally-scene").focus({ preventScroll: true });
  }

  function openSheet(tab = "projects") {
    if (stopped || portrait.matches || pauseHolds.size > 0) return;
    sheet.placeCar(pose);
    sheet.open(tab, { started });
    syncInput();
  }

  function beginDriving() {
    intro.hide();
    document.body.classList.add("is-driving");
    if (started) return;
    started = true;
    pausedState = isPaused();
    touchLayout();
    events.emit("start");
  }

  function startDriving() {
    if (portrait.matches || stopped) return;
    enterImmersive();
    beginDriving();
    syncInput();
    focusGame();
  }

  function clearEffects() {
    graphics.crashEffect.clear();
    graphics.splashEffect.clear();
    graphics.fireworks.clear();
  }

  function travelTo(sight, { quiet = false } = {}) {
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
    graphics.snapCamera(car);
    beginDriving();
    sheet.close();
    refreshNearby(null);
    discover();
    syncInput();
    focusGame();
    if (!quiet) announce(sight ? { title: sight.name, text: "free roam, the clock is off" } : "Summit start. Cross the line to start the clock.");
    events.emit("travel", { sight });
  }

  function readProject(sight, options) {
    travelTo(sight, options);
    stops.settle();
    showProject();
  }

  function showProject() {
    if (isPaused() || recovery.crashed || !stops.ready) return;
    const sight = stops.open();
    if (!sight) return;
    placeCar({ x: car.x, z: car.z, heading: car.heading });
    projectPanel.open(sight);
    refreshNearby(lookoutCard.sight);
    orbitPaused = reducedMotion.matches;
    settleUntil = performance.now() + CAMERA_SETTLE_MS;
    document.body.classList.add("is-viewing-project");
    touchLayout();
    syncInput();
    byId("project-title").focus({ preventScroll: true });
    events.emit("project-open", { sight });
  }

  function closeProject(focus = true) {
    const wasViewing = Boolean(stops.viewing);
    stops.close();
    projectPanel.close();
    document.body.classList.remove("is-viewing-project");
    refreshNearby(stops.nearby);
    touchLayout();
    syncInput();
    if (focus) focusGame();
    if (wasViewing) events.emit("project-close");
  }

  function refreshNearby(sight) {
    if (lookoutCard.update(sight, Boolean(stops.ready), Boolean(stops.viewing))) touchLayout();
  }

  function nextUnvisited(progress) {
    for (const sight of landmarks)
      if (!visits.has(sight.id) && sight.courseDistance >= progress - 1) return sight;
    return null;
  }

  function discover() {
    const sight = stops.reached;
    if (sight && !visits.has(sight.id)) {
      visits.add(sight.id);
      saveVisits(storage, visits);
      updateProgress();
      if (visits.size === landmarks.length) announce("Every story found. Thanks for coming along.");
      events.emit("discover", { sight });
    }
    refreshNearby(stops.nearby);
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
    refreshNearby(null);
    discover();
    syncInput();
    focusGame();
    announce(`Restarted at ${stops.checkpoint?.name || "the summit"}.`);
    events.emit("restart");
  }

  function mount(node, slot) {
    if (!Object.hasOwn(HUD_SLOTS, slot)) throw new Error(`Unknown HUD slot "${slot}".`);
    byId(HUD_SLOTS[slot]).append(node);
    return node;
  }

  function setSoundUi(enabled) {
    byId("sound-button").setAttribute("aria-pressed", String(enabled));
    sheet.setSound(enabled);
  }

  async function toggleSound() {
    try {
      setSoundUi(await audio.toggle());
      audio.update(car, 0, isPaused());
    } catch {
      setSoundUi(false);
      announce("Sound is unavailable in this browser.");
    }
  }

  async function setQuality(value) {
    quality = value;
    await graphics.setQuality(quality);
    saveGraphicsQuality(storage, quality);
    syncRendering(true);
    events.emit("quality", { quality });
  }

  input.onAction = (code) => {
    if (code === "Escape") {
      if (stops.viewing) closeProject();
      else openSheet();
    }
    if (code === "KeyR" && !isSuspended()) restartCheckpoint();
    if (code === "KeyE") {
      if (stops.viewing) closeProject();
      else showProject();
    }
    if (code === "KeyM") openSheet("projects");
  };
  input.onBind = (code, label) => {
    if (!label) return;
    const row = element("div");
    const term = element("dt");
    term.append(element("kbd", "", code.replace(/^(Key|Digit)/, "")));
    row.append(term, element("dd", "", label));
    sheet.keyGuide.append(row);
    return row;
  };
  for (const id of ["travel-button", "menu-button"]) byId(id).addEventListener("click", () => openSheet("projects"));
  byId("sound-button").addEventListener("click", async () => {
    await toggleSound();
    focusGame();
  });
  reducedMotion.addEventListener("change", () => {
    orbitPaused = reducedMotion.matches;
    syncRendering(true);
  });
  for (const option of byId("graphics-quality").options)
    option.textContent = option.textContent.replace(/\d+ FPS/, `${GRAPHICS_PROFILES[option.value].fps} FPS`);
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
    if (portrait.matches) sheet.close();
    graphics.resize();
    touchLayout();
    syncInput();
    syncRendering(true);
  });
  window.addEventListener("resize", () => {
    graphics.resize();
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
    intro.hide();
    lookoutCard.hide();
    sheet.close();
    announcer.clear();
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
    refreshNearby(null);
    syncInput();
    announce(
      outcome === "splash"
        ? "Splashed down. Back on the bank, keep some speed for the jump."
        : `Back at ${stops.checkpoint?.name || "the summit"}.${timing.status === "running" ? " The clock keeps running." : ""}`,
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
      refreshNearby(null);
      syncInput();
      announce("Boom. Back to your checkpoint.");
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
      discover();
      updateCheckpoint();
      events.emit("checkpoint", { sight: stops.checkpoint });
    }
    const wasRunning = timing.status === "running";
    const split = timing.update(car, dt, stops.reached);
    if (!wasRunning && timing.status === "running") events.emit("run-start");
    if (!split) return;
    discover();
    renderTimer();
    const parts = [
      split.finished ? "FINISH" : `CP ${pad(split.index + 1)}`,
      formatTime(split.time),
      hud.splitDelta,
    ];
    events.emit("split", split);
    if (split.finished) {
      graphics.fireworks.launch(FINISH_LINE, reducedMotion.matches);
      events.emit("run-finish", { times: timing.times, parts });
    }
    announcer.speak(parts.join(", "));
  }

  function updateSecret(dt, paused) {
    const arrival = rest.update(car, dt, !paused && car.grounded);
    if (!arrival.arrived) return;
    audio.cue(rest.visit.sound);
    if (arrival.discovered) {
      updateSecrets();
      announce({
        priority: PRIORITY.secret,
        text: rest.visit.name,
        count: `secret ${pad(rest.found.size)}/${pad(rest.spots.length)}`,
      });
    }
    events.emit("secret", { spot: rest.visit, discovered: arrival.discovered });
  }

  function awayFromCrossings() {
    for (const crossing of CROSSINGS)
      if (Math.hypot(car.x - crossing.x, car.z - crossing.z) <= SAFE_CROSSING_DISTANCE) return false;
    return true;
  }

  function renderTimer() {
    const visible = hud.renderTimer(timing);
    if (visible === timerShown) return;
    timerShown = visible;
    touchLayout();
  }

  function pointerTarget() {
    if (timing.status === "running") {
      const next = timing.next;
      return next ? targets.get(next.id === FINISH_LINE.id ? "finish" : next) : null;
    }
    const sight = nextUnvisited(roadProgress);
    return sight ? targets.get(sight) : null;
  }

  function updatePointer(road, elapsed) {
    idleSeconds = car.speed < POINTER_IDLE_SPEED ? idleSeconds + elapsed : 0;
    const offRoad = !road || road.distance - road.width / 2 > POINTER_OFF_ROAD_METRES;
    const target = pointerTarget();
    hud.setNextSight(target?.sight);
    if (lookoutCard.visible || !(offRoad || idleSeconds > POINTER_IDLE_SECONDS)) return hud.hidePointer();
    hud.renderPointer(graphics, pose, target);
  }

  function updateHud(paused, elapsed) {
    renderTimer();
    const road = paused ? null : roadAt(car.x, car.z);
    if (road) roadProgress = road.progress;
    hud.renderStatus(timing, visits.size, Math.round(car.speed * MS_TO_KMH), roadProgress);
    if (paused) return hud.hidePointer();
    discover();
    updatePointer(road, elapsed);
    // Water recovery must land on a safe stretch of road, so crossings never become the safe pose.
    if (car.grounded && !car.inWater && road && road.distance < road.width / 2 && awayFromCrossings())
      setSafePose(road);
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

  function updateSecretLine() {
    const resting = Boolean(rest.visit) && car.speed < RESTING_SPEED;
    if (secretLine.hidden === resting) {
      secretLine.hidden = !resting;
      if (resting) secretLine.textContent = rest.visit.line;
    }
    return resting;
  }

  function frame(time, dt) {
    if (stopped) return;
    const paused = isPaused();
    const control = input.sample();
    simulate(dt, paused, control);
    updateSecret(dt, paused);
    const stopSight = stops.viewing || (stops.ready ? stops.nearby : null);
    const resting = updateSecretLine();
    if (layoutDirty) measureLayout();
    view.sight = stopSight || (resting ? rest.visit.sight : null);
    view.orbit = Boolean(stops.viewing);
    view.paused = orbitPaused;
    view.panelWidth = stopSight ? cardRect.right + CAMERA_CARD_GAP : 0;
    view.checkpoint = stops.checkpoint;
    view.crashed = recovery.crashed;
    view.parked = resting && !control.throttle;
    const renderDt = isSuspended() && started ? 0 : dt;
    frameInfo.alpha = paused ? 0 : accumulator / FIXED_STEP;
    frameInfo.paused = paused;
    frameInfo.reducedMotion = reducedMotion.matches;
    frameInfo.time = time;
    runFeatures("update", renderDt, frameInfo);
    graphics.render(pose, renderDt, !paused && !recovery.crashed, reducedMotion.matches, view);
    if (dt > 0) graphics.reportFrame?.(time - lastFrameTime);
    lastFrameTime = time;
    audio.update(car, control.throttle, paused, view.parked);
    uiElapsed += dt;
    if (uiElapsed >= UI_INTERVAL_SECONDS) {
      updateHud(paused, uiElapsed);
      uiElapsed = 0;
    }
    labelState.viewing = Boolean(stops.viewing);
    labelState.cardSight = lookoutCard.visible ? lookoutCard.sight : null;
    labelState.startHidden = timing.status === "running";
    labels.update(graphics, pose, labelState);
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
    readProject,
    openSheet,
    closeSheet: () => sheet.close(),
    restartCheckpoint,
    three: THREE,
    hud: {
      mount,
      stamp: announcer.stamp,
      unstamp: announcer.unstamp,
      speak: announcer.speak,
      PRIORITY,
      paceSlot: hud.paceSlot,
      setTourAction: intro.setTourAction,
    },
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
  intro.show();
  document.body.classList.remove("is-loading");
  syncInput();
  syncRendering(true);
}
