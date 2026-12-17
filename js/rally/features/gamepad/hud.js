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
  [`${GLYPH.a} / ${GLYPH.rightBumper}`, "Handbrake / drift"],
  [GLYPH.x, "Stop, then explore the project"],
  [GLYPH.rightStick, "Scroll the story"],
  [GLYPH.y, "Jump to any project"],
  [GLYPH.back, "Restart at the last checkpoint"],
  [GLYPH.start, "Pause / resume"],
  [GLYPH.b, "Close"],
];
const KEY_SWAPS = [
  ["#travel-button kbd", GLYPH.y],
  ["#details-button kbd", GLYPH.x],
  ["#checkpoint-button kbd", GLYPH.back],
];

function createHints() {
  const hints = document.createElement("div");
  hints.className = "pad-hints";
  hints.innerHTML =
    `<span>${GLYPH.rightTrigger}${GLYPH.leftTrigger} accelerate / brake</span>` +
    `<span>${GLYPH.leftStick} steer</span>` +
    `<span>${GLYPH.a} let it slide</span>` +
    `<span>${GLYPH.back} checkpoint</span>`;
  return hints;
}

function createGuide(vibrationOn, showVibration) {
  const guide = document.createElement("section");
  guide.className = "pad-guide";
  guide.classList.toggle("has-phone-vibration", showVibration);
  guide.setAttribute("aria-labelledby", "pad-guide-title");
  const rows = GUIDE_ROWS.map(([buttons, action]) => `<div><dt>${buttons}</dt><dd>${action}</dd></div>`);
  guide.innerHTML =
    `<h3 id="pad-guide-title">Gamepad</h3>` +
    `<p class="pad-guide-idle">Press any button on a controller to wake it up.</p>` +
    `<dl class="pad-guide-map">${rows.join("")}</dl>` +
    `<label class="pad-vibration"><input type="checkbox" id="pad-vibration" /><span>Vibration</span></label>`;
  guide.querySelector("input").checked = vibrationOn;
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
  game.hud.mount(createHints(), "bottom");
  const guide = game.hud.mount(createGuide(vibrationOn, showVibration), "help");
  guide.querySelector("input").addEventListener("change", (event) => onVibrationChange(event.target.checked));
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
