import { createToggle } from "../../ui/toggle.js";

const ACTIVE_CLASS = "gamepad-active";
const CONNECTED_CLASS = "gamepad-connected";

const glyph = (kind, text) => `<i class="pad-glyph pad-glyph-${kind}">${text}</i>`;
const GLYPH = {
  a: glyph("face pad-glyph-a", "A"),
  b: glyph("face pad-glyph-b", "B"),
  x: glyph("face pad-glyph-x", "X"),
  y: glyph("face pad-glyph-y", "Y"),
  rightTrigger: glyph("trigger", "RT"),
  leftTrigger: glyph("trigger", "LT"),
  rightBumper: glyph("bumper", "RB"),
  leftStick: glyph("stick", "L"),
  rightStick: glyph("stick", "R"),
  back: glyph("menu", "back"),
  start: glyph("menu", "start"),
};
const GUIDE_ROWS = [
  [GLYPH.rightTrigger, "Accelerate"],
  [GLYPH.leftTrigger, "Brake, then reverse"],
  [`${GLYPH.leftStick} / d-pad`, "Steer"],
  [`${GLYPH.a} / ${GLYPH.rightBumper}`, "Handbrake, start a slide"],
  [GLYPH.x, "Read the project at a lookout"],
  [GLYPH.rightStick, "Scroll the story"],
  [GLYPH.y, "Projects list"],
  [GLYPH.back, "Restart at the last checkpoint"],
  [GLYPH.start, "Pause, projects and settings"],
  [GLYPH.b, "Close"],
];
const KEY_SWAPS = [
  ["#travel-button kbd", GLYPH.y],
  ["#details-button kbd", GLYPH.x],
  ["#checkpoint-button kbd", GLYPH.back],
];

function createGuide(vibrationOn, showVibration, onVibrationChange) {
  const guide = document.createElement("section");
  guide.className = "pad-guide";
  guide.classList.toggle("has-phone-vibration", showVibration);
  guide.setAttribute("aria-labelledby", "pad-guide-title");
  const rows = GUIDE_ROWS.map(([buttons, action]) => `<div><dt>${buttons}</dt><dd>${action}</dd></div>`);
  guide.innerHTML =
    `<h3 id="pad-guide-title">Gamepad</h3>` +
    `<p class="pad-guide-idle">Press any button on a controller to wake it up.</p>` +
    `<dl class="pad-guide-map">${rows.join("")}</dl>`;
  const vibration = createToggle({ label: "Vibration", checked: vibrationOn, onChange: onVibrationChange });
  vibration.root.classList.add("pad-vibration");
  guide.append(vibration.root);
  return guide;
}

function addKeySwaps() {
  for (const [selector, markup] of KEY_SWAPS) {
    const key = document.querySelector(selector);
    if (!key) continue;
    key.insertAdjacentHTML("afterend", markup);
    key.nextElementSibling.classList.add("pad-swap");
  }
}

export function createPadHud(game, { vibrationOn, showVibration, onVibrationChange }) {
  let active = false;
  game.hud.mount(createGuide(vibrationOn, showVibration, onVibrationChange), "controls");
  addKeySwaps();
  return {
    setConnected: (connected) => document.body.classList.toggle(CONNECTED_CLASS, connected),
    setActive(next) {
      if (next === active) return;
      active = next;
      document.body.classList.toggle(ACTIVE_CLASS, active);
    },
  };
}
