import { formatTime } from "../../sim/timing.js";
import { createToggle } from "../../ui/toggle.js";
import { MEDALS, medalFor } from "./medals.js";

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function boardRow(entry, place) {
  const medal = medalFor(entry.time);
  const row = element("li");
  row.dataset.medal = medal?.id || "none";
  const date = element("time", "ghost-board-date", DATE_FORMATTER.format(entry.date));
  date.dateTime = new Date(entry.date).toISOString();
  row.append(
    element("span", "ghost-board-place", String(place + 1)),
    element("span", "ghost-board-time", formatTime(entry.time)),
    element("span", "ghost-board-medal", medal?.label || "NO MEDAL"),
    date,
  );
  return row;
}

export function createBoard(onToggle) {
  const root = element("section", "ghost-board help-feature");
  const title = element("h3", "ghost-board-title", "Best descents");
  title.id = "ghost-board-title";
  root.setAttribute("aria-labelledby", title.id);
  const list = element("ol", "ghost-board-list");
  const empty = element("p", "ghost-board-empty", "No finished descents yet. The clock starts at the chequered line.");
  const targets = element(
    "p",
    "ghost-board-targets",
    MEDALS.map((medal) => `${medal.label} ${formatTime(medal.time)}`).join(" · "),
  );
  const toggle = createToggle({ label: "Race the ghost", hint: "Replays your best descent. G toggles it.", onChange: onToggle });
  root.append(title, list, empty, targets, toggle.root);
  return {
    root,
    render(board) {
      list.replaceChildren(...board.map(boardRow));
      list.hidden = !board.length;
      empty.hidden = Boolean(board.length);
    },
    setGhostShown(shown) {
      toggle.set(shown);
    },
  };
}
