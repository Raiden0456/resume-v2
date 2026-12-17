const WHEEL_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7M10.1 11.4 3.4 9.6m10.5 1.8 6.7-1.8"/></svg>';

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function keyButton(label, key) {
  const button = element("button", "tour-chip-button", `${label} `);
  button.type = "button";
  button.append(element("kbd", "", key));
  return button;
}

export function createTourHud(game, { onToggle, onEngage, onExplore, onDriveOn }) {
  const toggle = element("button", "hud-button tour-button");
  toggle.type = "button";
  toggle.title = "Let the car drive itself to every lookout (T)";
  toggle.setAttribute("aria-pressed", "false");
  toggle.setAttribute("aria-label", "Chauffeur");
  toggle.innerHTML = `${WHEEL_ICON}<span>Chauffeur</span><kbd>T</kbd>`;
  toggle.addEventListener("click", onToggle);
  game.hud.mount(toggle, "top");

  const introLink = element("button", "text-button intro-travel", "Let the car drive ↘");
  introLink.type = "button";
  introLink.addEventListener("click", onEngage);
  document.querySelector(".intro-links").append(introLink);

  const chip = element("div", "tour-chip");
  chip.hidden = true;
  chip.setAttribute("role", "group");
  chip.setAttribute("aria-label", "Chauffeur");
  const title = element("span", "tour-chip-title", "CHAUFFEUR / ");
  const label = element("strong", "");
  title.append(label);
  const explore = keyButton("Explore", "E");
  const driveOn = keyButton("Drive on", "T");
  const countdown = element("span", "tour-countdown");
  driveOn.append(countdown);
  explore.hidden = driveOn.hidden = true;
  explore.addEventListener("click", onExplore);
  driveOn.addEventListener("click", onDriveOn);
  chip.append(title, explore, driveOn);
  game.hud.mount(chip, "overlay");

  const shown = { label: "", seconds: -1 };
  return {
    setActive(active) {
      chip.hidden = !active;
      toggle.setAttribute("aria-pressed", String(active));
    },
    setLabel(text) {
      if (shown.label === text) return;
      shown.label = text;
      label.textContent = text;
    },
    setPrompt(visible) {
      explore.hidden = driveOn.hidden = !visible;
    },
    setCountdown(seconds) {
      if (shown.seconds === seconds) return;
      shown.seconds = seconds;
      countdown.textContent = seconds;
    },
  };
}
