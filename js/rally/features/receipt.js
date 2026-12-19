import { loadRecords } from "./ghost/records.js";
import { secretHint } from "./receipt/hints.js";
import { createReceiptPanel } from "./receipt/panel.js";
import { SHARE_TITLE, challengeUrl, resultText } from "./receipt/share.js";
import { NO_STANDINGS, courseFractions, loadStandings, parseTime } from "./receipt/standings.js";
import { summarizeRun } from "./receipt/summary.js";

export const styles = true;

const READS_KEY = "resume-rally-read-v1";
const PAUSE_REASON = "receipt";
const RECEIPT_DELAY_MS = 1600;
const DEEP_LINK_RETRY_MS = 50;
const GHOST_MATCH_SECONDS = 0.01;
const COARSE_POINTER = "(pointer: coarse)";
const BODY_CLASS = "is-receipt";

function loadReads(storage, landmarks) {
  try {
    const saved = JSON.parse(storage?.getItem(READS_KEY) || "[]");
    return new Set(landmarks.filter((sight) => saved.includes(sight.id)).map((sight) => sight.id));
  } catch {
    return new Set();
  }
}

function saveReads(storage, reads) {
  try {
    storage?.setItem(READS_KEY, JSON.stringify([...reads]));
  } catch {}
}

export default async function (game) {
  const { timing, events, landmarks, world, rest, storage } = game;
  const params = new URLSearchParams(window.location.search);
  const target = parseTime(params.get("vs"));
  const fractions = courseFractions(landmarks, world);
  const reads = loadReads(storage, landmarks);
  const canShare = typeof navigator.share === "function" && window.matchMedia(COARSE_POINTER).matches;
  let before = NO_STANDINGS,
    summary = null,
    releasePause = null,
    showTimer = 0;

  const panel = createReceiptPanel({
    canShare,
    onNewRun() {
      dismiss();
      game.travelTo(null);
    },
    onRead(sight) {
      dismiss();
      game.readProject(sight);
    },
    onCopy: copyResult,
    onShare: shareResult,
    onDismiss: dismiss,
  });

  function dismiss() {
    panel.close();
    document.body.classList.remove(BODY_CLASS);
    releasePause?.();
    releasePause = null;
  }

  function cancelPending() {
    clearTimeout(showTimer);
    dismiss();
  }

  function ghostSaved(total) {
    const ghost = loadRecords(storage, timing.ids.join("|")).ghost;
    return Boolean(ghost) && Math.abs(ghost.time - total) < GHOST_MATCH_SECONDS;
  }

  function show(times) {
    if (timing.status !== "finished") return;
    summary = summarizeRun({ times, before, landmarks, fractions, reads });
    panel.open(summary, {
      target,
      ghostSaved: ghostSaved(summary.total),
      secrets: { found: rest.found.size, total: rest.spots.length, hint: secretHint(rest.spots, rest.found) },
    });
    document.body.classList.add(BODY_CLASS);
    releasePause ??= game.holdPause(PAUSE_REASON);
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(resultText(summary, challengeUrl(window.location, summary.total)));
      panel.flashCopy("Copied ✓");
      game.hud.speak("Result copied.");
    } catch (error) {
      panel.flashCopy("Copy failed");
      console.error("Résumé Rally: could not copy the result.", error);
    }
  }

  async function shareResult() {
    try {
      await navigator.share({
        title: SHARE_TITLE,
        text: resultText(summary, ""),
        url: challengeUrl(window.location, summary.total),
      });
    } catch (error) {
      if (error?.name === "AbortError") return;
      panel.flashShare("Share failed");
      console.error("Résumé Rally: could not share the result.", error);
    }
  }

  function openDeepLink(sight) {
    if (document.body.classList.contains("is-loading")) return setTimeout(() => openDeepLink(sight), DEEP_LINK_RETRY_MS);
    game.readProject(sight);
  }

  events.on("run-start", () => {
    before = loadStandings(storage, timing.ids, timing.previous);
  });
  events.on("run-finish", () => {
    const times = [...timing.times];
    clearTimeout(showTimer);
    showTimer = setTimeout(() => show(times), RECEIPT_DELAY_MS);
  });
  events.on("travel", cancelPending);
  events.on("project-open", ({ sight }) => {
    if (reads.has(sight.id)) return;
    reads.add(sight.id);
    saveReads(storage, reads);
  });
  game.hud.mount(panel.element, "overlay");

  const deepSight = landmarks.find((sight) => sight.id === params.get("project"));
  if (deepSight) setTimeout(() => openDeepLink(deepSight));

  return {};
}
