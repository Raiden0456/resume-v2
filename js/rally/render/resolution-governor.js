const SMOOTHING = 0.1;
const OVER_BUDGET_RATIO = 1.12;
const ON_BUDGET_RATIO = 1.04;
const LOWER_AFTER_MS = 750;
const RAISE_AFTER_MS = 4000;
const MAX_RAISE_AFTER_MS = 64000;
const SETTLE_MS = 500;
const STALL_MS = 250;
const SCALE_STEP = 0.87;

export function createResolutionGovernor() {
  let scale = 1,
    smoothedMs = 0,
    overBudgetMs = 0,
    onBudgetMs = 0,
    settleMs = SETTLE_MS,
    raiseAfterMs = RAISE_AFTER_MS,
    lastChangeRaised = false;
  function settle() {
    smoothedMs = overBudgetMs = onBudgetMs = 0;
    settleMs = SETTLE_MS;
  }
  function lower(minScale) {
    scale = Math.max(minScale, scale * SCALE_STEP);
    if (lastChangeRaised) raiseAfterMs = Math.min(raiseAfterMs * 2, MAX_RAISE_AFTER_MS);
    lastChangeRaised = false;
  }
  function raise() {
    scale = Math.min(1, scale / SCALE_STEP);
    lastChangeRaised = true;
  }
  return {
    get scale() {
      return scale;
    },
    settle,
    reset() {
      scale = 1;
      raiseAfterMs = RAISE_AFTER_MS;
      lastChangeRaised = false;
      settle();
    },
    report(intervalMs, budgetMs, minScale) {
      if (!(intervalMs > 0) || intervalMs > STALL_MS) {
        settle();
        return false;
      }
      if (settleMs > 0) {
        settleMs -= intervalMs;
        return false;
      }
      smoothedMs = smoothedMs ? smoothedMs + (intervalMs - smoothedMs) * SMOOTHING : intervalMs;
      const overBudget = smoothedMs > budgetMs * OVER_BUDGET_RATIO,
        onBudget = smoothedMs < budgetMs * ON_BUDGET_RATIO;
      overBudgetMs = overBudget ? overBudgetMs + intervalMs : 0;
      onBudgetMs = onBudget ? onBudgetMs + intervalMs : 0;
      const canLower = overBudgetMs >= LOWER_AFTER_MS && scale > minScale,
        canRaise = onBudgetMs >= raiseAfterMs && scale < 1;
      if (!canLower && !canRaise) return false;
      if (canLower) lower(minScale);
      else raise();
      settle();
      return true;
    },
  };
}
