const REFRESH_WINDOW = 60;
const DEFAULT_REFRESH_MS = 1000 / 60;
const MAX_FRAME_SECONDS = 0.1;
const DIVISOR_BIAS = 0.2;
const SNAP_TOLERANCE = 0.2;
const DIVISOR_HYSTERESIS = 0.05;
const REFRESH_OUTLIER = 0.4;

export class RallyFrameLoop {
  constructor(
    draw,
    request = (callback) => requestAnimationFrame(callback),
    cancel = (id) => cancelAnimationFrame(id),
  ) {
    this.draw = draw;
    this.request = request;
    this.cancel = cancel;
    this.pending = null;
    this.fps = 0;
    this.dirty = false;
    this.refreshMs = DEFAULT_REFRESH_MS;
    this.samples = new Float64Array(REFRESH_WINDOW);
    this.sorted = new Float64Array(REFRESH_WINDOW);
    this.sampleCount = 0;
    this.sampleIndex = 0;
    this.lastTick = null;
    this.lastDraw = null;
    this.refreshesSinceDraw = 0;
    this.divisor = 1;
    this.tick = (time) => {
      this.pending = null;
      const sinceTick = this.lastTick === null ? 0 : time - this.lastTick;
      if (sinceTick > 0) this.measure(sinceTick);
      this.lastTick = this.fps ? time : null;
      this.refreshesSinceDraw += Math.max(1, Math.round(sinceTick / this.refreshMs));
      const due = this.fps && (this.lastDraw === null || this.refreshesSinceDraw >= this.divisor);
      if (this.dirty || due) {
        const dt = this.fps && this.lastDraw !== null ? this.frameSeconds(time - this.lastDraw) : 0;
        this.lastDraw = this.fps ? time : null;
        this.refreshesSinceDraw = 0;
        this.dirty = false;
        this.draw(time, dt);
      }
      if (this.fps || this.dirty) this.schedule();
    };
  }

  get refreshHz() {
    return 1000 / this.refreshMs;
  }

  updateDivisor(sticky) {
    const ratio = this.refreshHz / this.fps + DIVISOR_BIAS;
    const settled =
      sticky &&
      Math.floor(ratio - DIVISOR_HYSTERESIS) <= this.divisor &&
      this.divisor <= Math.floor(ratio + DIVISOR_HYSTERESIS);
    if (!settled) this.divisor = Math.max(1, Math.floor(ratio));
  }

  measure(sinceTick) {
    this.samples[this.sampleIndex] = sinceTick;
    this.sampleIndex = (this.sampleIndex + 1) % REFRESH_WINDOW;
    const warming = this.sampleCount < REFRESH_WINDOW;
    if (warming) this.sampleCount++;
    // Once warm, re-estimate once per window so every frame in it gets the same snapped step.
    if (!warming && this.sampleIndex) return;
    this.sorted.set(this.samples);
    this.sorted.fill(Infinity, this.sampleCount);
    this.sorted.sort();
    const median = this.sorted[this.sampleCount >> 1];
    let total = 0,
      counted = 0;
    for (let i = 0; i < this.sampleCount; i++) {
      if (Math.abs(this.sorted[i] - median) > median * REFRESH_OUTLIER) continue;
      total += this.sorted[i];
      counted++;
    }
    this.refreshMs = total / counted;
    if (this.fps) this.updateDivisor(true);
  }

  frameSeconds(sinceDraw) {
    const steady = this.divisor * this.refreshMs;
    const snapped = Math.abs(sinceDraw - steady) <= steady * SNAP_TOLERANCE ? steady : sinceDraw;
    return Math.min(Math.max(0, snapped) / 1000, MAX_FRAME_SECONDS);
  }

  schedule() {
    if (this.pending === null) this.pending = this.request(this.tick);
  }

  setRate(fps) {
    if (fps === this.fps && fps) return;
    const running = fps && this.fps;
    this.fps = fps;
    if (fps) this.updateDivisor(false);
    if (running) return;
    this.lastTick = this.lastDraw = null;
    this.refreshesSinceDraw = 0;
    if (this.pending !== null) this.cancel(this.pending);
    this.pending = null;
    this.dirty = false;
    if (fps) this.schedule();
  }

  invalidate() {
    if (this.fps) return;
    this.dirty = true;
    this.schedule();
  }
}
