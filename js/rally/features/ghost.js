import { formatTime } from "../sim/timing.js";
import { createBoard, createTargetChip } from "./ghost/hud.js";
import { MEDALS, medalIndexFor } from "./ghost/medals.js";
import { createRecorder, sampleTrack } from "./ghost/recording.js";
import { addResult, isBest, loadRecords, saveRecords } from "./ghost/records.js";
import { createGhostCar } from "./ghost/silhouette.js";

export const styles = true;

const GHOST_OPACITY = 0.42;
const OVERLAP_OPACITY = 0.12;
const OVERLAP_NEAR = 2.5;
const OVERLAP_FAR = 9;
const FADE_SECONDS = 0.8;
const TOGGLE_KEY = "KeyG";
const CHIP_HIDDEN = -1;
const CHIP_FINISHED_BASE = 10;
const NO_MEDAL = { id: "none", label: "NO MEDAL" };

const clamp01 = (value) => Math.max(0, Math.min(1, value));

export default async function (game) {
  const { timing, events, pose, graphics } = game;
  const records = loadRecords(game.storage, timing.ids.join("|"));
  const recorder = createRecorder();
  const ghostCar = createGhostCar(game.three);
  const ghostPose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  const chip = createTargetChip();
  const board = createBoard(setGhostShown);
  let reading = false,
    chipState = CHIP_HIDDEN;

  function setGhostShown(shown) {
    if (records.hidden === !shown) return;
    records.hidden = !shown;
    board.setGhostShown(shown);
    saveRecords(game.storage, records);
    game.announce(shown ? "Ghost on. It replays your best descent." : "Ghost hidden.");
  }

  function finishRun({ parts }) {
    const time = timing.elapsed;
    recorder.record(time, pose);
    const track = recorder.finish(time);
    const medal = MEDALS[medalIndexFor(time)] || NO_MEDAL;
    const ghostReplaced = Boolean(track) && isBest(records, time);
    if (ghostReplaced) records.ghost = track;
    const place = addResult(records, time, Date.now());
    const saved = saveRecords(game.storage, records);
    setTimeout(() => board.render(records.board));
    const standing =
      place === 0
        ? ghostReplaced && saved
          ? "NEW BEST, GHOST SAVED"
          : "NEW BEST"
        : place > 0
          ? `NO. ${place + 1} ON YOUR BOARD`
          : `BEST IS ${formatTime(records.board[0].time)}`;
    parts.push(`${medal.label}${medal === NO_MEDAL ? "" : " MEDAL"}`, standing);
  }

  function chipStateNow() {
    if (timing.status === "finished") return CHIP_FINISHED_BASE + medalIndexFor(timing.elapsed);
    if (timing.status === "running") return medalIndexFor(timing.elapsed);
    return timing.status === "ready" ? 0 : CHIP_HIDDEN;
  }

  function renderChip(state) {
    if (state === CHIP_HIDDEN) return chip.hide();
    const finished = state >= CHIP_FINISHED_BASE;
    const medal = MEDALS[finished ? state - CHIP_FINISHED_BASE : state] || NO_MEDAL;
    if (finished) chip.show(medal.id, "THIS DESCENT", medal === NO_MEDAL ? medal.label : `${medal.label} MEDAL`);
    else if (medal === NO_MEDAL) chip.show(medal.id, "MEDALS", "ALL GONE");
    else chip.show(medal.id, `${medal.label} UNDER`, formatTime(medal.time));
  }

  function updateChip() {
    const state = chipStateNow();
    if (state === chipState) return;
    chipState = state;
    renderChip(state);
  }

  function updateGhostCar(frame) {
    const track = records.ghost;
    const elapsed = timing.elapsed;
    const shown =
      track &&
      !records.hidden &&
      !reading &&
      timing.status === "running" &&
      elapsed < track.time + FADE_SECONDS;
    ghostCar.visible = Boolean(shown);
    if (!shown) return;
    sampleTrack(track, elapsed, ghostPose);
    const still = frame.reducedMotion;
    ghostCar.position.set(ghostPose.x, ghostPose.y, ghostPose.z);
    ghostCar.rotation.set(still ? 0 : ghostPose.pitch, -ghostPose.heading, still ? 0 : ghostPose.roll);
    const distance = Math.hypot(ghostPose.x - pose.x, ghostPose.z - pose.z);
    const clear = clamp01((distance - OVERLAP_NEAR) / (OVERLAP_FAR - OVERLAP_NEAR));
    const fade = still
      ? 1
      : Math.min(clamp01(elapsed / FADE_SECONDS), clamp01((track.time + FADE_SECONDS - elapsed) / FADE_SECONDS));
    ghostCar.material.opacity = (OVERLAP_OPACITY + (GHOST_OPACITY - OVERLAP_OPACITY) * clear) * fade;
  }

  events.on("run-start", () => recorder.begin(pose));
  events.on("run-finish", finishRun);
  events.on("travel", () => recorder.discard());
  events.on("run-abandon", () => recorder.discard());
  events.on("project-open", () => {
    reading = true;
  });
  events.on("project-close", () => {
    reading = false;
  });
  game.input.bindAction(TOGGLE_KEY, () => setGhostShown(records.hidden), "Show or hide the ghost");

  board.render(records.board);
  board.setGhostShown(!records.hidden);
  game.hud.mount(chip.root, "overlay");
  game.hud.mount(board.root, "help");

  graphics.scene.add(ghostCar);
  try {
    ghostCar.visible = true;
    await graphics.renderer.compileAsync(ghostCar, graphics.camera, graphics.scene);
  } catch (error) {
    graphics.scene.remove(ghostCar);
    throw error;
  } finally {
    ghostCar.visible = false;
  }

  return {
    update(dt, frame) {
      if (recorder.active && timing.status === "running") recorder.record(timing.elapsed, pose);
      updateGhostCar(frame);
      updateChip();
    },
  };
}
