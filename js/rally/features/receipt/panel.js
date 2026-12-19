import { formatTime } from "../../sim/timing.js";
import { element, pad } from "../../ui/dom.js";
import { shortName } from "../../ui/labels.js";
import { MEDALS } from "../ghost/medals.js";
import { deltaGlyph, paceOf, signedSeconds } from "./standings.js";
import { splitGlyph } from "./summary.js";

const UNREAD_LINKS = 1;
const FLASH_MS = 2000;
const NO_MEDAL_ID = "none";

const text = (className, value) => element("span", className, value);
const paceClass = (delta) => `receipt-${paceOf(delta)}`;
const signedDelta = (delta) => text(paceClass(delta), `${signedSeconds(delta)} s ${deltaGlyph(delta)}`);

const joined = (parts) => parts.filter(Boolean).flatMap((part, index) => (index ? [" · ", part] : [part]).flat());

function standingLine(summary, { target, ghostSaved }) {
  const { total, previousBest, newBest } = summary;
  const standing = newBest
    ? text("receipt-cyan", previousBest === null ? "first finish" : "new best")
    : text("", `best ${formatTime(previousBest)}`);
  return joined([
    standing,
    previousBest !== null && signedDelta(total - previousBest),
    ghostSaved && text("receipt-cyan", "ghost saved ✓"),
    target !== null && [text("", `vs ${formatTime(target)} `), signedDelta(total - target)],
  ]);
}

function medalBlock(summary) {
  const { medal, chase, chaseGap } = summary;
  const name = element("span", "receipt-medal-name");
  name.dataset.medal = medal?.id ?? NO_MEDAL_ID;
  name.append(element("i", "receipt-medal-dot"), medal?.id ?? "no medal");
  const goal = chase ?? MEDALS[0];
  const block = element("div", "receipt-medal");
  block.append(name);
  if (chase) block.append(text("receipt-yellow", `+${chaseGap.toFixed(2)} s to ${chase.id}`));
  block.append(text("receipt-muted", `${goal.id} under ${formatTime(goal.time)}`));
  return block;
}

function glyphNodes(summary) {
  return summary.splits.flatMap((split) => {
    const glyph = splitGlyph(split);
    if (!glyph) return [];
    return [element("b", split.best ? "receipt-best" : paceClass(split.delta), glyph)];
  });
}

const sectorName = (summary, index) =>
  index < summary.splits.length
    ? `the run into ${pad(index + 1)} ${shortName(summary.splits[index].sight)}`
    : "the run to the finish";

function createFlash(button) {
  const original = button.textContent;
  let timer = 0;
  return (label) => {
    button.textContent = label;
    clearTimeout(timer);
    timer = setTimeout(() => {
      button.textContent = original;
    }, FLASH_MS);
  };
}

const capitalised = (value) => value[0].toUpperCase() + value.slice(1);

export function createReceiptPanel({ onNewRun, onRead, onCopy, onShare, onDismiss, canShare }) {
  const dialog = element("dialog", "receipt");
  dialog.setAttribute("aria-labelledby", "receipt-title");
  const eyebrow = element("p", "label label-magenta");
  const total = element("h2", "receipt-total");
  total.id = "receipt-title";
  const standing = element("p", "receipt-standing");
  const medal = element("div");
  const head = element("div", "receipt-head");
  const headText = element("div");
  headText.append(eyebrow, total, standing);
  head.append(headText, medal);

  const result = element("div", "receipt-result");
  const glyphs = element("span", "receipt-glyphs");
  const resultTime = text("receipt-bright");
  const resultMedal = text("receipt-muted receipt-result-medal");
  result.append(text("receipt-muted", "result"), glyphs, resultTime, resultMedal);

  const newRun = element("button", "btn-primary");
  newRun.type = "button";
  newRun.autofocus = true;
  newRun.append("New run ", element("kbd", "", "Enter"));
  const copy = element("button", "btn-ghost", "Copy result");
  copy.type = "button";
  const share = element("button", "btn-ghost", "Share");
  share.type = "button";
  share.hidden = !canShare;
  const resume = element("a", "text-link receipt-resume");
  resume.href = "index.html";
  resume.append("Résumé ", text("", "↗"));
  resume.lastChild.setAttribute("aria-hidden", "true");
  const actions = element("div", "receipt-actions");
  actions.append(newRun, copy, share, resume);

  const left = element("div", "receipt-left");
  left.append(head, result, actions);

  const splitsTable = element("table", "receipt-splits");
  const goals = element("ul", "receipt-goals");
  const right = element("div", "receipt-right");
  right.append(element("div", "receipt-sep receipt-sep-top"), element("p", "label label-yellow receipt-splits-label", "Splits"), splitsTable, element("div", "receipt-sep"), goals);
  dialog.append(left, right);

  function readButton(sight, label) {
    const button = element("button", "text-link receipt-read", label);
    button.type = "button";
    button.addEventListener("click", () => onRead(sight));
    return button;
  }

  function splitRow(split, index) {
    const row = element("tr");
    const dot = element("i", "sight-dot");
    dot.style.setProperty("--sight-color", split.sight.color);
    const delta = element("td", "receipt-delta");
    if (split.delta !== null)
      delta.append(text(split.best ? "receipt-best" : paceClass(split.delta), `${signedSeconds(split.delta)} ${splitGlyph(split)}`));
    const state = element("td", "receipt-state");
    if (split.read) state.append(text("receipt-muted", "read "), text("receipt-cyan", "✓"));
    else state.append(readButton(split.sight, "open →"));
    const cell = (className, value) => {
      const node = element("td", className);
      node.append(value);
      return node;
    };
    row.append(
      cell("", dot),
      cell("receipt-muted", pad(index + 1)),
      cell("receipt-name", shortName(split.sight)),
      cell("receipt-bright", formatTime(split.time)),
      delta,
      state,
    );
    return row;
  }

  function goalLines(summary, secrets) {
    const lines = [];
    const sector = summary.slowest;
    const medalLine = summary.chase
      ? [`${capitalised(summary.chase.id)} is `, text("receipt-yellow", `${summary.chaseGap.toFixed(2)} s`), " away."]
      : ["Gold is yours."];
    if (sector && sector.loss > 0)
      lines.push([`${capitalised(sectorName(summary, sector.index))} cost you `, text("receipt-red", `${sector.loss.toFixed(2)} s`), ". ", ...medalLine]);
    else lines.push(medalLine);
    if (summary.unread.length) {
      const count = summary.unread.length;
      lines.push([
        `You passed ${count} ${count === 1 ? "project" : "projects"} without reading ${count === 1 ? "it" : "them"}. `,
        ...summary.unread.slice(0, UNREAD_LINKS).flatMap((sight) => [readButton(sight, `Read ${shortName(sight)} →`), " "]),
      ]);
    }
    const count = text("receipt-bright", `${pad(secrets.found)}/${pad(secrets.total)}`);
    lines.push(["Secrets ", count, secrets.hint ? `. ${secrets.hint}` : ". Every one of them found."]);
    return lines.map((parts) => {
      const item = element("li");
      item.append(...parts);
      return item;
    });
  }


  newRun.addEventListener("click", onNewRun);
  copy.addEventListener("click", onCopy);
  share.addEventListener("click", onShare);
  dialog.addEventListener("close", onDismiss);
  dialog.addEventListener("keydown", (event) => {
    if (event.code !== "Enter" || event.repeat || event.target.closest("button, a")) return;
    event.preventDefault();
    onNewRun();
  });

  return {
    element: dialog,
    get isOpen() {
      return dialog.open;
    },
    open(summary, context) {
      eyebrow.textContent = `Descent complete · ${summary.splits.length}/${summary.splits.length} checkpoints`;
      total.textContent = formatTime(summary.total);
      standing.replaceChildren(...standingLine(summary, context));
      medal.replaceChildren(medalBlock(summary));
      glyphs.replaceChildren(...glyphNodes(summary));
      resultTime.textContent = formatTime(summary.total);
      resultMedal.textContent = summary.medal?.id ?? "";
      splitsTable.replaceChildren(...summary.splits.map(splitRow));
      goals.replaceChildren(...goalLines(summary, context.secrets));
      dialog.showModal();
      newRun.focus({ preventScroll: true });
    },
    close() {
      if (dialog.open) dialog.close();
    },
    flashCopy: createFlash(copy),
    flashShare: createFlash(share),
  };
}
