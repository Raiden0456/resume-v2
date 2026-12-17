const STUCK_SECONDS = 6;
const PROGRESS_STEP = 3;

export function createWatchdog() {
  let bestProgress = -Infinity,
    stalledFor = 0;
  return {
    reset() {
      bestProgress = -Infinity;
      stalledFor = 0;
    },
    stuck(progress, dt) {
      if (progress > bestProgress + PROGRESS_STEP) {
        bestProgress = progress;
        stalledFor = 0;
        return false;
      }
      stalledFor += dt;
      return stalledFor >= STUCK_SECONDS;
    },
  };
}
