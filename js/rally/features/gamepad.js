import {
  AXIS,
  BUTTON,
  BUTTON_COUNT,
  STICK_DEADZONE,
  applyDeadzone,
  isPressed,
  readControl,
} from "./gamepad/mapping.js";
import { createRumble } from "./gamepad/rumble.js";
import { createPadHud } from "./gamepad/hud.js";

export const styles = true;

const STORAGE_KEY = "resume-rally-gamepad-v1";
const SCROLL_PIXELS_PER_SECOND = 900;
const MAX_POLL_GAP_MS = 100;
const DIALOG_TARGETS = "button, select, input, a[href]";
const DRIVING_ACTIONS = new Map([
  [BUTTON.back, "KeyR"],
  [BUTTON.start, "Escape"],
  [BUTTON.x, "KeyE"],
  [BUTTON.y, "KeyM"],
]);

function loadSettings(game) {
  const settings = { vibration: !game.reducedMotion() };
  try {
    const stored = JSON.parse(game.storage?.getItem(STORAGE_KEY) ?? "null");
    if (typeof stored?.vibration === "boolean") settings.vibration = stored.vibration;
  } catch {}
  return settings;
}

function saveSettings(game, settings) {
  try {
    game.storage?.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

function findStandardPad() {
  for (const candidate of navigator.getGamepads())
    if (candidate?.connected && candidate.mapping === "standard") return candidate;
  return null;
}

function moveFocus(dialog, direction) {
  const targets = [...dialog.querySelectorAll(DIALOG_TARGETS)].filter(
    (target) => !target.disabled && (target.checkVisibility?.() ?? true),
  );
  if (!targets.length) return;
  const current = targets.indexOf(document.activeElement);
  const next = current < 0 ? (direction > 0 ? 0 : targets.length - 1) : current + direction;
  targets[(next + targets.length) % targets.length].focus();
}

function activateFocused(dialog) {
  const focused = document.activeElement;
  if (focused === dialog || !dialog.contains(focused)) return;
  if (focused instanceof HTMLSelectElement) {
    focused.selectedIndex = (focused.selectedIndex + 1) % focused.options.length;
    focused.dispatchEvent(new Event("change", { bubbles: true }));
  } else focused.click();
}

function pressInDialog(dialog, index) {
  if (index === BUTTON.b || index === BUTTON.start) dialog.close();
  else if (index === BUTTON.a) activateFocused(dialog);
  else if (index === BUTTON.up) moveFocus(dialog, -1);
  else if (index === BUTTON.down) moveFocus(dialog, 1);
}

export default async function (game) {
  const settings = loadSettings(game);
  const control = { throttle: 0, steer: 0, handbrake: false };
  const held = new Uint8Array(BUTTON_COUNT);
  const intro = document.getElementById("intro");
  const startButton = document.getElementById("start-button");
  const projectScroll = document.querySelector(".project-scroll");
  let pad = null;
  let padIndex = -1;
  let controlActive = false;
  let lastPollAt = 0;
  let idleFrame = 0;
  let warnedUnsupported = false;

  const rumble = createRumble(game, settings, () => pad);
  const hud = createPadHud(game, {
    vibrationOn: settings.vibration,
    showVibration: rumble.phoneSupported(),
    onVibrationChange(vibrationOn) {
      settings.vibration = vibrationOn;
      saveSettings(game, settings);
      if (!vibrationOn) rumble.stop();
    },
  });

  function pressButton(index) {
    const dialog = document.querySelector("dialog[open]");
    if (dialog) return pressInDialog(dialog, index);
    if (!intro.hidden && (index === BUTTON.a || index === BUTTON.start)) return startButton.click();
    if (index === BUTTON.b && game.stops.viewing) return game.input.dispatch("Escape");
    const code = DRIVING_ACTIONS.get(index);
    if (code) game.input.dispatch(code);
  }

  function poll(now) {
    pad = navigator.getGamepads()[padIndex] ?? null;
    if (!pad?.connected) {
      controlActive = false;
      return;
    }
    const elapsedMs = Math.min(now - lastPollAt, MAX_POLL_GAP_MS);
    lastPollAt = now;
    let anyHeld = false;
    for (let i = 0; i < BUTTON_COUNT; i++) {
      const pressed = isPressed(pad, i);
      const wasHeld = held[i];
      held[i] = Number(pressed);
      anyHeld ||= pressed;
      if (pressed && !wasHeld) pressButton(i);
    }
    controlActive = readControl(pad, control);
    const scroll = applyDeadzone(pad.axes[AXIS.scroll] ?? 0, STICK_DEADZONE);
    if (scroll && game.stops.viewing)
      projectScroll?.scrollBy(0, (scroll * SCROLL_PIXELS_PER_SECOND * elapsedMs) / 1000);
    if (anyHeld || controlActive || scroll) hud.setActive(true);
  }

  function idleTick(now) {
    idleFrame = requestAnimationFrame(idleTick);
    if (!game.input.enabled) poll(now);
  }

  function attach(found) {
    pad = found;
    padIndex = found.index;
    for (let i = 0; i < BUTTON_COUNT; i++) held[i] = Number(isPressed(found, i));
    lastPollAt = performance.now();
    idleFrame = requestAnimationFrame(idleTick);
    hud.setConnected(true);
    hud.setActive(true);
    game.announce("Gamepad connected. Triggers drive, left stick steers.");
  }

  function detach() {
    rumble.stop();
    cancelAnimationFrame(idleFrame);
    pad = null;
    padIndex = -1;
    controlActive = false;
    hud.setConnected(false);
    hud.setActive(false);
    game.announce("Gamepad disconnected. Keys still work.");
  }

  function onConnect() {
    if (padIndex >= 0) return;
    const found = findStandardPad();
    if (found) attach(found);
    else if (!warnedUnsupported) {
      warnedUnsupported = true;
      game.announce("That controller has no standard layout. Keys still work.");
    }
  }

  function onDisconnect() {
    if (padIndex < 0 || navigator.getGamepads()[padIndex]?.connected) return;
    detach();
    const replacement = findStandardPad();
    if (replacement) attach(replacement);
  }

  game.events.on("land", ({ impact }) => rumble.land(impact));
  game.events.on("explode", rumble.explode);
  game.events.on("water-entry", rumble.splash);
  game.events.on("pause", rumble.stop);

  if (typeof navigator.getGamepads !== "function") return null;

  game.input.addSource(() => {
    if (padIndex < 0) return null;
    poll(performance.now());
    return controlActive ? control : null;
  });
  window.addEventListener("gamepadconnected", onConnect);
  window.addEventListener("gamepaddisconnected", onDisconnect);
  window.addEventListener("keydown", () => hud.setActive(false));
  window.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") hud.setActive(false);
  });

  return {
    update(dt, frame) {
      if (padIndex >= 0 && dt > 0) rumble.texture(game.car, frame.time);
    },
  };
}
