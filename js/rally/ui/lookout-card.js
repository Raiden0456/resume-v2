import { byId, fillChips, pad, plainDashes } from "./dom.js";

const PREVIEW_CHIPS = 4;

export function createLookoutCard({ onRead }) {
  const card = byId("nearby-card");
  const readButton = byId("details-button");
  const shown = { sight: null, ready: false, viewing: false };
  readButton.addEventListener("click", onRead);

  function fill(sight) {
    card.style.setProperty("--sight-color", sight.color);
    byId("nearby-label").textContent = `${pad(sight.index + 1)} · ${sight.label}`;
    byId("nearby-name").textContent = sight.name;
    byId("nearby-company").textContent = sight.company;
    byId("nearby-description").textContent = plainDashes(sight.description);
    fillChips(byId("nearby-stack"), sight.stack, PREVIEW_CHIPS);
  }

  function update(sight, ready, viewing) {
    if (sight === shown.sight && ready === shown.ready && viewing === shown.viewing) return false;
    const changed = sight !== shown.sight;
    shown.sight = sight;
    shown.ready = ready;
    shown.viewing = viewing;
    card.hidden = !sight || !ready || viewing;
    readButton.setAttribute("aria-expanded", String(viewing));
    if (sight && changed) fill(sight);
    return true;
  }

  return {
    element: card,
    update,
    hide() {
      card.hidden = true;
    },
    get sight() {
      return shown.sight;
    },
    get visible() {
      return !card.hidden;
    },
  };
}
