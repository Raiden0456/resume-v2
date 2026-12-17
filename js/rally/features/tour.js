import { createAutopilot } from "../sim/autopilot.js";
import { createTourHud } from "./tour/hud.js";
import {
  CHAUFFEUR_PACE,
  PARKED_SPEED,
  createStopPlan,
  forwardSpeed,
  nextStopIndex,
  parkControl,
  steerToStop,
} from "./tour/planner.js";
import { createWatchdog } from "./tour/watchdog.js";

export const styles = true;

const DWELL_SECONDS = 1.5;
const COUNTDOWN_SECONDS = 12;
const COUNTDOWN_AFTER_READING_SECONDS = 6;
const MAX_RESCUES = 3;
const INPUT_DEADZONE = 0.15;
const TOUCH_ZONES = ["left", "right", "gas", "brake", "handbrake"];
const TOGGLE_KEY = "KeyT";
const PROJECT_KEY = "KeyE";
const WHEEL_BACK = "Your wheel. T calls the chauffeur back.";

export default async function (game) {
  const { car, input, stops, timing, events, world } = game;
  const { FINISH_LINE } = world;
  const plan = createStopPlan(game.landmarks, world.CROSSINGS);
  const autopilot = createAutopilot({ pace: CHAUFFEUR_PACE });
  const watchdog = createWatchdog();
  const output = { throttle: 0, steer: 0, handbrake: false };
  let started = false,
    phase = "off",
    removeSource = null,
    servedIndex = -1,
    targetIndex = 0,
    shownTarget = -1,
    progress = 0,
    wait = 0,
    rescues = 0,
    rescuePending = false,
    sampled = false,
    enabledLastFrame = false;

  const hud = createTourHud(game, {
    onToggle: () => afterClick(phase === "off" ? engage : handBack),
    onEngage: () => afterClick(engage),
    onExplore: explore,
    onDriveOn: () => afterClick(driveOn),
  });

  function afterClick(action) {
    action();
    if (!stops.viewing) game.graphics.renderer.domElement.focus({ preventScroll: true });
  }

  function pressed(sample) {
    return (
      Math.abs(sample.throttle) > INPUT_DEADZONE ||
      Math.abs(sample.steer) > INPUT_DEADZONE ||
      Boolean(sample.handbrake)
    );
  }

  function playerDriving() {
    if (input.keys.size) return true;
    for (let i = 0; i < TOUCH_ZONES.length; i++) if (input.heldZones.has(TOUCH_ZONES[i])) return true;
    for (let i = 0; i < input.sources.length && input.sources[i] !== drive; i++) {
      const sample = input.sources[i]();
      if (sample && pressed(sample)) return true;
    }
    return false;
  }

  function overridden() {
    const { control } = game;
    const wasSampled = sampled,
      wasEnabled = enabledLastFrame;
    sampled = false;
    enabledLastFrame = input.enabled;
    if (!wasSampled) return wasEnabled && input.enabled;
    return (
      control.throttle !== output.throttle ||
      control.steer !== output.steer ||
      control.handbrake !== output.handbrake
    );
  }

  function drive() {
    if (playerDriving()) {
      release(WHEEL_BACK);
      return null;
    }
    sampled = true;
    const road = world.roadAt(car.x, car.z);
    if (road) progress = road.progress;
    let control = output;
    if (phase === "driving") {
      targetIndex = nextStopIndex(plan, progress, servedIndex);
      control = steerToStop(autopilot.control(car), car, progress, plan[targetIndex]);
    } else parkControl(control, forwardSpeed(car));
    output.throttle = control.throttle;
    output.steer = control.steer;
    output.handbrake = control.handbrake;
    return output;
  }

  function resume() {
    autopilot.reset();
    watchdog.reset();
    phase = "driving";
    shownTarget = -1;
    rescuePending = false;
    hud.setPrompt(false);
  }

  function engage() {
    if (phase !== "off") return;
    if (!started) document.getElementById("start-button").click();
    if (!started) return;
    if (stops.viewing) input.dispatch(PROJECT_KEY);
    const abandoned = timing.status === "running";
    timing.untimed = true;
    timing.travel(car);
    if (abandoned) events.emit("run-abandon");
    servedIndex = stops.nearby ? stops.nearby.index : -1;
    rescues = 0;
    resume();
    removeSource = input.addSource(drive);
    hud.setActive(true);
    game.announce(
      abandoned
        ? "Chauffeur driving. Timed run abandoned."
        : "Chauffeur driving. Touch the controls to take the wheel back.",
    );
  }

  function release(message) {
    phase = "off";
    removeSource?.();
    removeSource = null;
    timing.untimed = false;
    hud.setPrompt(false);
    hud.setActive(false);
    if (message) game.announce(message);
  }

  function handBack() {
    release(WHEEL_BACK);
  }

  function driveOn() {
    if (phase !== "arrived" && phase !== "waiting") return;
    if (stops.viewing) input.dispatch(PROJECT_KEY);
    servedIndex = targetIndex;
    resume();
  }

  function explore() {
    if (phase === "waiting" && stops.ready) input.dispatch(PROJECT_KEY);
  }

  function toggle() {
    if (phase === "off") engage();
    else if (phase === "driving") handBack();
    else driveOn();
  }

  function rescue() {
    rescuePending = false;
    if (++rescues > MAX_RESCUES) return release("Chauffeur gave up here. The wheel is yours.");
    game.restartCheckpoint();
    game.announce(`Chauffeur lost the road. Back at ${stops.checkpoint?.name || "the summit"}.`);
  }

  function pastFinish() {
    return (
      (car.x - FINISH_LINE.x) * Math.sin(FINISH_LINE.heading) -
        (car.z - FINISH_LINE.z) * Math.cos(FINISH_LINE.heading) >
      0
    );
  }

  function showTarget() {
    if (shownTarget === targetIndex) return;
    shownTarget = targetIndex;
    hud.setLabel(`next: ${plan[targetIndex]?.sight.name || "the finish arch"}`);
  }

  function updateDriving(dt) {
    const stop = plan[targetIndex];
    if (stop && stops.ready && stops.nearby === stop.sight) {
      phase = "arrived";
      wait = DWELL_SECONDS;
      rescues = 0;
      hud.setLabel(`at: ${stop.sight.name}`);
      return;
    }
    showTarget();
    if (pastFinish()) {
      if (!stop && car.speed < PARKED_SPEED) release("Chauffeur parked at the finish. The wheel is yours.");
      return;
    }
    if (!game.recovery.crashed && watchdog.stuck(progress, dt)) rescue();
  }

  function updateParked(dt) {
    if (stops.nearby !== plan[targetIndex].sight) return resume();
    wait -= dt;
    if (phase === "arrived") {
      if (wait > 0) return;
      phase = "waiting";
      wait = COUNTDOWN_SECONDS;
      hud.setPrompt(true);
    }
    if (wait <= 0) return driveOn();
    hud.setCountdown(Math.ceil(wait));
  }

  events.on("start", () => {
    started = true;
  });
  events.on("travel", ({ sight }) => {
    if (phase === "off") return;
    if (!sight) return release();
    servedIndex = -1;
    resume();
  });
  for (const teleport of ["restart", "respawn"])
    events.on(teleport, () => {
      if (phase !== "off") resume();
    });
  for (const mishap of ["water-entry", "explode"])
    events.on(mishap, () => {
      rescuePending = phase !== "off";
    });
  events.on("project-close", () => {
    if (phase === "waiting") wait = Math.max(wait, COUNTDOWN_AFTER_READING_SECONDS);
  });
  input.surface.addEventListener("pointerdown", (event) => {
    if (phase !== "off" && input.enabled && event.pointerType !== "mouse") release(WHEEL_BACK);
  });
  input.bindAction(TOGGLE_KEY, toggle, "Chauffeur: the car drives itself, lookout by lookout");

  return {
    update(dt, frame) {
      if (phase === "off") return;
      if (rescuePending) return rescue();
      if (overridden()) return release(WHEEL_BACK);
      if (frame.paused) return;
      if (phase === "driving") updateDriving(dt);
      else updateParked(dt);
    },
  };
}
