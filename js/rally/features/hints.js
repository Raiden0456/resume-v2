import { element } from "../ui/dom.js";

export const styles = true;

const STORAGE_KEY = "resume-rally-hints-v1";
const CHECK_SECONDS = 0.1;
const MOVING_SPEED = 2;
const SLIDE_SPEED = 6;
const SLIDE_LEAD_METRES = 140;
const HAIRPIN_SPAN = 14;
const HAIRPIN_TURN = 1.1;
const PROJECTS_HINT_SECONDS = 6;
const TAU = Math.PI * 2;

const COPY = {
  keyboard: {
    gas: [["kbd", "↑"], " to drive"],
    steer: [["kbd", "←"], ["kbd", "→"], " to steer"],
    slide: ["hold ", ["kbd", "space"], " in the next hairpin to slide"],
    read: [["kbd", "E"], " to read"],
    projects: [["kbd", "esc"], " for projects"],
  },
  touch: {
    gas: ["hold GAS to drive"],
    steer: ["◀ ▶ on the left to steer"],
    read: ["tap Read to open the project"],
    projects: ["☰ for projects"],
  },
};

function firstHairpinProgress(world) {
  const points = world.ROUTES.flatMap((route) => route.samples);
  for (let i = HAIRPIN_SPAN; i < points.length - HAIRPIN_SPAN; i++) {
    const [ax, az] = points[i - HAIRPIN_SPAN],
      [bx, bz] = points[i],
      [cx, cz] = points[i + HAIRPIN_SPAN];
    const turn = Math.atan2(cz - bz, cx - bx) - Math.atan2(bz - az, bx - ax);
    if (Math.abs(((turn + TAU + Math.PI) % TAU) - Math.PI) > HAIRPIN_TURN) return world.roadAt(bx, bz)?.progress ?? null;
  }
  return null;
}

function loadDone(storage) {
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function render(parts) {
  return parts.map((part) => (typeof part === "string" ? part : element(part[0], "", part[1])));
}

export default async function (game) {
  const { car, control, stops, timing, events, storage, world } = game;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const copy = touch ? COPY.touch : COPY.keyboard;
  const done = loadDone(storage);
  const hairpin = touch ? null : firstHairpinProgress(world);
  const hint = element("div", "rally-hint");
  hint.hidden = true;
  game.hud.mount(hint, "bottom");
  const nodes = Object.fromEntries(Object.entries(copy).map(([id, parts]) => [id, render(parts)]));
  let shown = null,
    checkSeconds = 0,
    projectsArmed = false,
    projectsSeconds = 0;

  function dismiss(id) {
    if (done.has(id)) return;
    done.add(id);
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify([...done]));
    } catch {}
  }

  function pending(id) {
    return Boolean(nodes[id]) && !done.has(id);
  }

  function beforeHairpin() {
    if (hairpin === null || car.speed < MOVING_SPEED) return false;
    const progress = world.roadAt(car.x, car.z)?.progress;
    return progress !== undefined && progress > hairpin - SLIDE_LEAD_METRES && progress < hairpin;
  }

  function choose() {
    if (stops.ready && stops.nearby) return pending("read") ? "read" : null;
    if (pending("gas")) return "gas";
    if (pending("steer") && car.speed > MOVING_SPEED) return "steer";
    if (pending("slide") && beforeHairpin()) return "slide";
    if (pending("projects") && projectsArmed && projectsSeconds < PROJECTS_HINT_SECONDS) return "projects";
    return null;
  }

  function show(id) {
    if (id === shown) return;
    shown = id;
    hint.hidden = !id;
    if (id) hint.replaceChildren(...nodes[id]);
  }

  function trackUse() {
    if (control.throttle > 0) dismiss("gas");
    if (control.steer !== 0) dismiss("steer");
    if (control.handbrake && car.speed > SLIDE_SPEED) dismiss("slide");
  }

  events.on("project-open", () => dismiss("read"));
  events.on("checkpoint", () => {
    projectsArmed = true;
  });
  events.on("pause", () => {
    if (document.getElementById("sheet").open) dismiss("projects");
  });

  return {
    update(dt) {
      if (!game.isDriving() || timing.untimed) return show(null);
      trackUse();
      if (projectsArmed && shown === "projects") projectsSeconds += dt;
      checkSeconds += dt;
      if (checkSeconds < CHECK_SECONDS) return;
      checkSeconds = 0;
      show(choose());
    },
  };
}
