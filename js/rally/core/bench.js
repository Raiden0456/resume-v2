export async function createBench(game) {
  const { createAutopilot } = await import("../sim/autopilot.js");
  const autopilot = createAutopilot({});
  const counts = { explosions: 0, splashes: 0, restarts: 0 };
  game.events.on("explode", () => counts.explosions++);
  game.events.on("water-entry", () => counts.splashes++);
  game.events.on("restart", () => counts.restarts++);
  let removeSource = null;
  return {
    start() {
      counts.explosions = counts.splashes = counts.restarts = 0;
      game.travelTo(null);
      autopilot.reset();
      removeSource?.();
      removeSource = game.input.addSource(() => autopilot.control(game.car));
    },
    finished: () => game.timing.status === "finished",
    report: () => ({
      finished: game.timing.status === "finished",
      elapsed: game.timing.elapsed,
      splits: game.timing.times,
      ...counts,
    }),
  };
}
