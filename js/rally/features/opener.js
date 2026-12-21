import { resetCar } from "../sim/physics.js";
import { shortName } from "../ui/labels.js";

export const styles = true;

const STEP_SECONDS = 0.8;
const GO_MS = 900;
const START_LINE_GAP = 0.2;
const HOLD = { throttle: 0, steer: 0, handbrake: true };
const STEPS = [
  { title: "Ready", text: "the clock starts at the line" },
  { title: "Set", text: "the clock starts at the line" },
];

export default async function (game) {
  const { car, timing, stops, hud, world } = game;
  const goMessage = {
    title: "Go",
    text: `${game.landmarks.length} lookouts, ${world.WORLD.summit} m down`,
    color: "var(--accent-green)",
  };
  const startLabel = document.getElementById("start-label");
  let step = -1,
    stepSeconds = 0,
    armPending = false;

  if (stops.checkpoint) startLabel.textContent = `Continue from ${shortName(stops.checkpoint)}`;

  function stamp(message, duration) {
    hud.stamp({ ...message, priority: hud.PRIORITY.stamp, kind: "opener", duration });
  }

  function placeOnStartLine() {
    const line = world.START_LINE;
    resetCar(car, {
      x: line.x - Math.sin(line.heading) * START_LINE_GAP,
      z: line.z + Math.cos(line.heading) * START_LINE_GAP,
      heading: line.heading,
    });
    Object.assign(game.pose, car);
    timing.travel(car);
    game.graphics.snapCamera(car);
  }

  function go() {
    step = -1;
    stamp(goMessage, GO_MS);
  }

  function begin() {
    if (step >= 0 || timing.untimed || timing.status !== "ready") return;
    placeOnStartLine();
    if (game.reducedMotion()) return go();
    step = 0;
    stepSeconds = 0;
    stamp(STEPS[0], STEP_SECONDS * 1000 * STEPS.length);
  }

  function cancel() {
    if (step >= 0) hud.unstamp("opener");
    step = -1;
  }

  game.input.addSource(() => (step >= 0 ? HOLD : null));
  game.events.on("start", () => {
    armPending = true;
  });
  game.events.on("travel", ({ sight }) => {
    cancel();
    armPending = !sight;
  });
  game.events.on("restart", () => {
    cancel();
    armPending = !stops.checkpoint;
  });
  game.events.on("respawn", cancel);

  return {
    update(dt, frame) {
      if (frame.paused) return;
      if (armPending) {
        armPending = false;
        begin();
      }
      if (step < 0) return;
      if (timing.untimed) return cancel();
      stepSeconds += dt;
      if (stepSeconds < STEP_SECONDS) return;
      stepSeconds -= STEP_SECONDS;
      step++;
      if (step < STEPS.length) stamp(STEPS[step], STEP_SECONDS * 1000 * (STEPS.length - step));
      else go();
    },
  };
}
