import { element, pad } from "./dom.js";

const SHORT_NAMES = { "Supplier Success Accelerator": "Supplier Success" };
const LABEL_HEIGHTS = { tower: 19, arcade: 13 };
const DEFAULT_LABEL_HEIGHT = 11;
const CROSSING_LABEL_HEIGHT = 7;
const LINE_LABEL_HEIGHT = 10;
const JUMP_LABEL_LEAD = 8;
const CROSSING_LABEL_RANGE = 95;
const EDGE_MARGIN = 24;
const LABEL_HALF_WIDTH = 90;
const LABEL_BOX_HEIGHT = 52;
const MAX_HUD_RECTS = 12;

export const shortName = (sight) => SHORT_NAMES[sight.name] ?? sight.name;

function plate(className, name, caption) {
  const root = element("div", `world-label ${className}`);
  const title = element("span", "world-label-name");
  title.append(...name);
  root.append(title, element("small", "world-label-caption", caption));
  return root;
}

function crossingCaption(crossing) {
  if (crossing.type === "jump") return "keep your speed, clear the river";
  return crossing.style === "timber" ? "no rails, mind the edge" : "over the mountain stream";
}

export function createWorldLabels({ container, landmarks, world }) {
  const { CROSSINGS, START_LINE, FINISH_LINE, crossingPoint, crossingDeckHeight, terrainHeight } = world;
  const projected = { x: 0, y: 0, visible: false };
  const hudRects = Array.from({ length: MAX_HUD_RECTS }, () => ({ left: 0, top: 0, right: 0, bottom: 0 }));
  let hudRectCount = 0,
    viewportWidth = window.innerWidth,
    viewportHeight = window.innerHeight;

  function track(root, x, y, z) {
    container.append(root);
    return { element: root, hidden: false, screenX: NaN, screenY: NaN, x, y, z };
  }

  const sightLabels = landmarks.map((sight) => {
    const dot = element("i", "sight-dot");
    const number = element("b", "", pad(sight.index + 1));
    const root = plate("sight-label", [dot, number, shortName(sight)], `${sight.label} · ${Math.round(sight.elevation)} m`);
    root.style.setProperty("--sight-color", sight.color);
    const height = LABEL_HEIGHTS[sight.type] ?? DEFAULT_LABEL_HEIGHT;
    return track(root, sight.x, terrainHeight(sight.x, sight.z) + height, sight.z);
  });

  const crossingLabels = CROSSINGS.map((crossing) => {
    const along = crossing.type === "jump" ? -crossing.gap - JUMP_LABEL_LEAD : 0;
    const point = crossingPoint(crossing, along);
    const root = plate("crossing-label", [crossing.label], crossingCaption(crossing));
    return track(root, point.x, crossingDeckHeight(crossing, along) + CROSSING_LABEL_HEIGHT, point.z);
  });
  const startLabel = track(
    plate("crossing-label line-label", ["Start line"], "cross it to start the clock"),
    START_LINE.x,
    START_LINE.elevation + LINE_LABEL_HEIGHT,
    START_LINE.z,
  );
  const finishLabel = track(
    plate("crossing-label line-label", ["Finish"], "all nine lookouts, one descent"),
    FINISH_LINE.x,
    FINISH_LINE.elevation + LINE_LABEL_HEIGHT,
    FINISH_LINE.z,
  );
  const nearbyLabels = [...crossingLabels, startLabel, finishLabel];

  function coversHud(x, y) {
    const left = x - LABEL_HALF_WIDTH,
      right = x + LABEL_HALF_WIDTH,
      top = y - LABEL_BOX_HEIGHT;
    for (let i = 0; i < hudRectCount; i++) {
      const rect = hudRects[i];
      if (right > rect.left && left < rect.right && y > rect.top && top < rect.bottom) return true;
    }
    return false;
  }

  function onScreen(point) {
    return (
      point.visible &&
      point.x > EDGE_MARGIN &&
      point.x < viewportWidth - EDGE_MARGIN &&
      point.y > EDGE_MARGIN &&
      point.y < viewportHeight - EDGE_MARGIN &&
      !coversHud(point.x, point.y)
    );
  }

  function place(label, graphics, allowed) {
    const point = allowed ? graphics.project(label.x, label.y, label.z, true, projected) : null;
    const visible = allowed && onScreen(point);
    if (label.hidden === visible) {
      label.hidden = !visible;
      label.element.hidden = !visible;
    }
    if (!visible) return;
    const screenX = Math.round(point.x),
      screenY = Math.round(point.y);
    if (screenX === label.screenX && screenY === label.screenY) return;
    label.screenX = screenX;
    label.screenY = screenY;
    label.element.style.transform = `translate(${screenX}px, ${screenY}px) translate(-50%, -100%)`;
  }

  return {
    update(graphics, pose, { viewing, cardSight, startHidden }) {
      for (let i = 0; i < sightLabels.length; i++)
        place(sightLabels[i], graphics, !viewing && landmarks[i] !== cardSight);
      for (let i = 0; i < nearbyLabels.length; i++) {
        const label = nearbyLabels[i];
        const near = Math.hypot(pose.x - label.x, pose.z - label.z) <= CROSSING_LABEL_RANGE;
        place(label, graphics, !viewing && near && !(startHidden && label === startLabel));
      }
    },
    measure(elements) {
      viewportWidth = window.innerWidth;
      viewportHeight = window.innerHeight;
      hudRectCount = 0;
      for (const node of elements) {
        if (!node || hudRectCount === MAX_HUD_RECTS) continue;
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const target = hudRects[hudRectCount++];
        target.left = rect.left;
        target.top = rect.top;
        target.right = rect.right;
        target.bottom = rect.bottom;
      }
    },
    setVisited(visits) {
      landmarks.forEach((sight, index) => sightLabels[index].element.classList.toggle("visited", visits.has(sight.id)));
    },
  };
}
