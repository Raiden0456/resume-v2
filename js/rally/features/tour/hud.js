import { createModeRow } from "../../ui/mode-row.js";

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function createTourHud(game, { onEngage, onToggle }) {
  game.hud.mount(
    createModeRow({ label: "Chauffeur", hint: "The car drives itself, lookout by lookout.", key: "T", onClick: onEngage }),
    "controls",
  );
  game.hud.setTourAction?.(onEngage);

  const chip = element("div", "tour-chip");
  chip.hidden = true;
  chip.setAttribute("role", "group");
  chip.setAttribute("aria-label", "Chauffeur");
  const title = element("span", "tour-chip-title", "Chauffeur · ");
  const label = element("strong", "");
  title.append(label);
  const action = element("button", "tour-chip-button");
  action.type = "button";
  const actionLabel = element("span", "", "Take the wheel");
  const countdown = element("span", "tour-countdown");
  countdown.hidden = true;
  action.append(actionLabel, element("kbd", "", "T"), countdown);
  action.addEventListener("click", onToggle);
  chip.append(title, action);
  game.hud.mount(chip, "overlay");

  const shown = { label: "", seconds: -1 };
  return {
    setActive(active) {
      chip.hidden = !active;
    },
    setLabel(text) {
      if (shown.label === text) return;
      shown.label = text;
      label.textContent = text;
    },
    setPrompt(visible) {
      actionLabel.textContent = visible ? "Drive on" : "Take the wheel";
      countdown.hidden = !visible;
    },
    setCountdown(seconds) {
      if (shown.seconds === seconds) return;
      shown.seconds = seconds;
      countdown.textContent = seconds;
    },
  };
}
