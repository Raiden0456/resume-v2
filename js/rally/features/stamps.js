import { element, pad } from "../ui/dom.js";
import { shortName } from "../ui/labels.js";
import { hookFor } from "./stamps/hooks.js";
import { loadStamps, saveStamps } from "./stamps/store.js";
import { playTick } from "./stamps/tick.js";

export const styles = true;

const STAMP_MS = 2500;
const STAMP_MARK = "✓";
const STAMP_BORDER = "var(--accent-green)";
const TINT_CLASSES = ["is-hit-a", "is-hit-b"];

export default async function (game) {
  const { landmarks, hud } = game;
  const stamped = loadStamps(game.storage, landmarks);
  const tint = element("div", "crash-tint");
  tint.setAttribute("aria-hidden", "true");
  hud.mount(tint, "overlay");
  let tintIndex = 0;

  game.events.on("checkpoint", ({ sight }) => {
    if (!sight) return;
    if (!stamped.has(sight.id)) {
      stamped.add(sight.id);
      saveStamps(game.storage, stamped);
    }
    hud.stamp({
      priority: hud.PRIORITY.stamp,
      mark: STAMP_MARK,
      title: `${pad(sight.index + 1)} ${shortName(sight)}`,
      text: hookFor(sight),
      count: `stamped ${pad(stamped.size)}/${pad(landmarks.length)}`,
      color: STAMP_BORDER,
      duration: STAMP_MS,
    });
    playTick(game.audio);
  });

  game.events.on("explode", () => {
    tint.classList.remove(TINT_CLASSES[tintIndex]);
    tintIndex = 1 - tintIndex;
    tint.classList.add(TINT_CLASSES[tintIndex]);
  });

  return {};
}
