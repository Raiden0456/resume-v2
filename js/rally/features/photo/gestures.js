const MAX_POINTERS = 2;
const PRIMARY_BUTTON = 0;
const WHEEL_ZOOM_RATE = 0.0015;
const MAX_WHEEL_DELTA = 240;

export function createGestures(surface, { onOrbit, onPan, onZoom }) {
  const ids = new Array(MAX_POINTERS).fill(null),
    xs = new Float64Array(MAX_POINTERS),
    ys = new Float64Array(MAX_POINTERS);
  let panning = false;

  const slotOf = (id) => ids.indexOf(id);
  const heldCount = () => Number(ids[0] !== null) + Number(ids[1] !== null);
  const spread = () => Math.hypot(xs[0] - xs[1], ys[0] - ys[1]);

  function release(event) {
    const slot = slotOf(event.pointerId);
    if (slot < 0) return;
    ids[slot] = null;
    surface.classList.toggle("dragging", heldCount() > 0);
  }

  function moveOne(slot, x, y) {
    const deltaX = x - xs[slot],
      deltaY = y - ys[slot];
    if (panning) onPan(deltaX, deltaY);
    else onOrbit(deltaX, deltaY);
  }

  function moveTwo(slot, x, y) {
    const spreadBefore = spread();
    const deltaX = (x - xs[slot]) / 2,
      deltaY = (y - ys[slot]) / 2;
    xs[slot] = x;
    ys[slot] = y;
    const spreadAfter = spread();
    if (spreadBefore > 0 && spreadAfter > 0) onZoom(spreadAfter / spreadBefore);
    onPan(deltaX, deltaY);
  }

  surface.addEventListener("pointerdown", (event) => {
    const slot = slotOf(null);
    if (slot < 0) return;
    event.preventDefault();
    surface.setPointerCapture(event.pointerId);
    ids[slot] = event.pointerId;
    xs[slot] = event.clientX;
    ys[slot] = event.clientY;
    panning = event.button !== PRIMARY_BUTTON || event.shiftKey;
    surface.classList.add("dragging");
  });
  surface.addEventListener("pointermove", (event) => {
    const slot = slotOf(event.pointerId);
    if (slot < 0) return;
    if (heldCount() === MAX_POINTERS) moveTwo(slot, event.clientX, event.clientY);
    else moveOne(slot, event.clientX, event.clientY);
    xs[slot] = event.clientX;
    ys[slot] = event.clientY;
  });
  surface.addEventListener("pointerup", release);
  surface.addEventListener("pointercancel", release);
  surface.addEventListener("lostpointercapture", release);
  surface.addEventListener("contextmenu", (event) => event.preventDefault());
  surface.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, event.deltaY));
      onZoom(Math.exp(-delta * WHEEL_ZOOM_RATE));
    },
    { passive: false },
  );
  return {
    reset() {
      ids.fill(null);
      surface.classList.remove("dragging");
    },
  };
}
