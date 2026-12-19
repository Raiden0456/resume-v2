import { formatTime } from "../sim/timing.js";
import { MEDALS, medalIndexFor } from "../features/ghost/medals.js";
import { byId, element } from "./dom.js";

function lastRunParts(time) {
  const index = medalIndexFor(time);
  const parts = [["", "last run "], ["bright", formatTime(time)]];
  if (MEDALS[index]) parts.push(["", ` · ${MEDALS[index].label.toLowerCase()}`]);
  if (index > 0) {
    const target = MEDALS[index - 1];
    parts.push(["", " · "], ["yellow", `${(time - target.time).toFixed(2)} s to ${target.label.toLowerCase()}`]);
  }
  return parts;
}

export function createIntro({ facts, lastRun, resumed, onStart, onList }) {
  const intro = byId("intro");
  const tourButton = byId("intro-tour-button");
  let tourAction = null;

  byId("intro-facts").replaceChildren(
    ...facts.map(([value, unit]) => {
      const chip = element("span", "chip");
      chip.append(element("b", "", value), ` ${unit}`);
      return chip;
    }),
  );
  if (Number.isFinite(lastRun)) {
    byId("intro-last-run").replaceChildren(
      ...lastRunParts(lastRun).map(([className, text]) => (className ? element("span", className, text) : text)),
    );
    byId("intro-last-run").hidden = false;
  }
  if (resumed) byId("start-label").textContent = "Continue the descent";

  byId("start-button").addEventListener("click", onStart);
  byId("intro-travel-button").addEventListener("click", onList);
  tourButton.addEventListener("click", () => tourAction?.());
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Enter" || event.repeat || intro.hidden || document.querySelector("dialog[open]")) return;
    if (event.target.closest?.("button, a, select, input")) return;
    event.preventDefault();
    onStart();
  });

  return {
    element: intro,
    get visible() {
      return !intro.hidden;
    },
    show() {
      byId("loading").hidden = true;
      intro.hidden = false;
      document.body.classList.add("is-intro");
    },
    hide() {
      intro.hidden = true;
      document.body.classList.remove("is-intro");
    },
    setTourAction(handler) {
      tourAction = handler;
      tourButton.hidden = !handler;
    },
  };
}
