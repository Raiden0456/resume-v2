import { byId, element, pad, plainDashes, svgElement } from "./dom.js";
import { createToggle } from "./toggle.js";

const TABS = ["projects", "controls", "settings"];
const ROW_CHIPS = 2;
const MAP_DOT_RADIUS = 24;
const MAP_RIVER_STRIDE = 3;
const MAP_ROAD_STROKE_SCALE = 0.42;
const MAP_CAR_SCALE = 2.8;
const RADIANS_TO_DEGREES = 180 / Math.PI;
const BODY_CLASS = "is-sheet";

const polylinePoints = (points) => points.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(" ");

function actionButton(className, label, sight, handler) {
  const button = element("button", `row-action ${className}`, label);
  button.type = "button";
  button.dataset.sight = sight.id;
  button.addEventListener("click", () => handler(sight));
  return button;
}

function projectRow(sight, { onRead, onDrive }) {
  const row = element("li", "project-row");
  row.style.setProperty("--sight-color", sight.color);
  const main = element("div", "project-row-main");
  const meta = element("span", "project-row-meta");
  meta.append(element("span", "project-row-company", sight.company), " · ", element("span", "project-row-period", plainDashes(sight.period)));
  const stack = element("span", "project-row-stack");
  stack.append(...sight.stack.slice(0, ROW_CHIPS).map((tech) => element("span", "chip", tech)));
  main.append(element("strong", "project-row-name", sight.name), meta);
  const state = element("span", "project-row-state", "not yet");
  const read = actionButton("read-destination", "read ›", sight, onRead);
  read.setAttribute("aria-label", `Read ${sight.name}`);
  const drive = actionButton("travel-destination", "drive ›", sight, onDrive);
  drive.setAttribute("aria-label", `Drive to ${sight.name}`);
  row.append(element("i", "sight-dot"), element("span", "project-row-number", pad(sight.index + 1)), main, stack, state, read, drive);
  return { row, state };
}

function buildMinimap({ landmarks, routes, river, onDrive }) {
  byId("map-river").append(
    svgElement("polyline", {
      points: polylinePoints(river.filter((_, i) => i % MAP_RIVER_STRIDE === 0)),
      class: "map-river",
    }),
  );
  for (const route of routes)
    byId("map-routes").append(
      svgElement("polyline", {
        points: polylinePoints(route.samples),
        class: "map-road",
        "stroke-width": route.width * MAP_ROAD_STROKE_SCALE,
      }),
    );
  return landmarks.map((sight) => {
    const dot = svgElement("g", {
      transform: `translate(${sight.x} ${sight.z})`,
      class: "map-dot",
      role: "button",
      tabindex: "0",
      "aria-label": `Drive to ${sight.name}`,
    });
    dot.style.setProperty("--sight-color", sight.color);
    const title = svgElement("title");
    title.textContent = sight.name;
    const numeral = svgElement("text", { "text-anchor": "middle", dy: ".35em" });
    numeral.textContent = sight.index + 1;
    dot.append(title, svgElement("circle", { r: MAP_DOT_RADIUS }), numeral);
    dot.addEventListener("click", () => onDrive(sight));
    dot.addEventListener("keydown", (event) => {
      if (event.code !== "Enter" && event.code !== "Space") return;
      event.preventDefault();
      event.stopPropagation();
      onDrive(sight);
    });
    byId("map-sights").append(dot);
    return dot;
  });
}

export function createSheet({ landmarks, routes, river, onRead, onDrive, onRestart, onNewRun, onSound, onQuality, onClose }) {
  const dialog = byId("sheet");
  const tabs = TABS.map((id) => byId(`sheet-tab-${id}`));
  const panels = TABS.map((id) => byId(`sheet-${id}`));
  const rows = landmarks.map((sight) => projectRow(sight, { onRead, onDrive }));
  byId("travel-list").append(...rows.map(({ row }) => row));
  const mapDots = buildMinimap({ landmarks, routes, river, onDrive });
  const mapCar = byId("map-car");
  const sound = createToggle({ label: "Sound", hint: "Engine, gravel, splashes and the odd boom.", onChange: onSound });
  byId("sound-setting").append(sound.root);

  function selectTab(id, focus = false) {
    TABS.forEach((tab, index) => {
      const selected = tab === id;
      tabs[index].setAttribute("aria-selected", String(selected));
      tabs[index].tabIndex = selected ? 0 : -1;
      panels[index].hidden = !selected;
    });
    if (focus) tabs[TABS.indexOf(id)].focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(TABS[index]));
    tab.addEventListener("keydown", (event) => {
      const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      selectTab(TABS[(index + step + TABS.length) % TABS.length], true);
    });
  });
  byId("checkpoint-button").addEventListener("click", onRestart);
  byId("summit-button").addEventListener("click", onNewRun);
  byId("graphics-quality").addEventListener("change", (event) => onQuality(event.target.value));
  for (const button of dialog.querySelectorAll("[data-close-sheet]")) button.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    document.body.classList.remove(BODY_CLASS);
    onClose();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
      dialog.close();
  });

  return {
    element: dialog,
    keyGuide: byId("keyboard-guide"),
    slots: { controls: byId("controls-slot"), settings: byId("settings-slot") },
    get isOpen() {
      return dialog.open;
    },
    open(tab = "projects", { started = true } = {}) {
      byId("sheet-eyebrow").textContent = started ? "Paused" : "Before you drive";
      byId("sheet-close-label").textContent = started ? "Back to the road" : "Close";
      selectTab(tab);
      if (!dialog.open) dialog.showModal();
      document.body.classList.add(BODY_CLASS);
      tabs[TABS.indexOf(tab)].focus();
    },
    close() {
      if (dialog.open) dialog.close();
    },
    setVisited(visits) {
      landmarks.forEach((sight, index) => {
        const visited = visits.has(sight.id);
        rows[index].row.classList.toggle("visited", visited);
        rows[index].state.textContent = visited ? "✓ visited" : "not yet";
        mapDots[index].classList.toggle("visited", visited);
      });
      byId("sheet-visits").textContent = `${pad(visits.size)}/${pad(landmarks.length)} visited`;
    },
    setCheckpoint(sight) {
      const name = sight?.name || "the summit";
      byId("checkpoint-name").textContent = name;
      byId("checkpoint-button").setAttribute("aria-label", `Restart at ${name} (R)`);
      landmarks.forEach((place, index) => {
        rows[index].row.classList.toggle("checkpoint", place === sight);
        mapDots[index].classList.toggle("checkpoint", place === sight);
      });
    },
    setSecrets(found, total) {
      byId("secret-count").textContent = `secrets ${pad(found)}/${pad(total)}`;
    },
    setSound(enabled) {
      sound.set(enabled);
    },
    setQuality(quality) {
      byId("graphics-quality").value = quality;
    },
    placeCar(pose) {
      mapCar.setAttribute(
        "transform",
        `translate(${pose.x.toFixed(2)} ${pose.z.toFixed(2)}) rotate(${(pose.heading * RADIANS_TO_DEGREES).toFixed(1)}) scale(${MAP_CAR_SCALE})`,
      );
    },
  };
}
