const DRIVE_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "Space",
]);
const CORE_ACTIONS = new Set(["KeyR", "KeyE", "KeyM", "Escape"]);

export class RallyInput {
  constructor(surface) {
    this.keys = new Set();
    this.pointers = new Map();
    this.heldZones = new Set();
    this.value = { throttle: 0, steer: 0, handbrake: false };
    this.enabled = false;
    this.surface = surface;
    this.onAction = () => {};
    this.onBind = () => {};
    this.sources = [];
    this.bindings = new Map();
    window.addEventListener("keydown", (event) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)
      )
        return;
      const inDialog = Boolean(event.target.closest("dialog"));
      if (this.enabled && DRIVE_KEYS.has(event.code) && !inDialog && !event.target.closest("button, a")) {
        event.preventDefault();
        this.keys.add(event.code);
      }
      if (!event.repeat && !inDialog && this.isAction(event.code)) {
        // Escape's default action would immediately close a dialog opened by this same key event.
        event.preventDefault();
        this.dispatch(event.code);
      }
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.code));
    // Keyup or pointerup can happen outside the page and would leave the throttle stuck.
    window.addEventListener("blur", () => this.clear());
    document.addEventListener("visibilitychange", () => this.clear());
    this.zones = [...surface.querySelectorAll("[data-zone]")];
    surface.addEventListener("pointerdown", (event) => {
      if (!this.enabled || event.pointerType === "mouse") return;
      event.preventDefault();
      surface.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, this.zoneAt(event.clientX, event.clientY));
      this.updateTouchHint();
    });
    surface.addEventListener("pointermove", (event) => {
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.set(event.pointerId, this.zoneAt(event.clientX, event.clientY));
      this.updateTouchHint();
    });
    const release = (event) => {
      this.pointers.delete(event.pointerId);
      this.updateTouchHint();
    };
    surface.addEventListener("pointerup", release);
    surface.addEventListener("pointercancel", release);
    surface.addEventListener("lostpointercapture", release);
    surface.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  isAction(code) {
    return CORE_ACTIONS.has(code) || this.bindings.has(code);
  }

  dispatch(code) {
    const handler = this.bindings.get(code);
    if (handler) handler(code);
    else this.onAction(code);
  }

  bindAction(code, handler, label) {
    if (DRIVE_KEYS.has(code) || this.isAction(code)) throw new Error(`Key ${code} is already in use.`);
    this.bindings.set(code, handler);
    const helpRow = this.onBind(code, label);
    return () => {
      if (this.bindings.get(code) === handler) this.bindings.delete(code);
      helpRow?.remove();
    };
  }

  addSource(source) {
    this.sources.push(source);
    return () => {
      const index = this.sources.indexOf(source);
      if (index >= 0) this.sources.splice(index, 1);
    };
  }

  zoneAt(x, y) {
    const hit = this.zones.find((zone) => {
      const rect = zone.getBoundingClientRect();
      return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
    });
    return hit?.dataset.zone ?? null;
  }

  updateTouchHint() {
    this.heldZones = new Set(this.pointers.values());
    for (const zone of this.zones)
      zone.classList.toggle("active", this.heldZones.has(zone.dataset.zone));
  }

  sample() {
    const { keys, heldZones, value } = this;
    value.throttle = value.steer = 0;
    value.handbrake = false;
    if (!this.enabled) return value;
    value.throttle =
      Number(keys.has("ArrowUp") || keys.has("KeyW")) -
      Number(keys.has("ArrowDown") || keys.has("KeyS"));
    value.steer =
      Number(keys.has("ArrowRight") || keys.has("KeyD")) -
      Number(keys.has("ArrowLeft") || keys.has("KeyA"));
    value.handbrake = keys.has("Space") || heldZones.has("handbrake");
    if (heldZones.has("left") || heldZones.has("right"))
      value.steer = Number(heldZones.has("right")) - Number(heldZones.has("left"));
    if (heldZones.has("gas") || heldZones.has("brake"))
      value.throttle = Number(heldZones.has("gas")) - Number(heldZones.has("brake"));
    for (let i = this.sources.length - 1; i >= 0; i--) {
      const override = this.sources[i]();
      if (!override) continue;
      value.throttle = override.throttle;
      value.steer = override.steer;
      value.handbrake = Boolean(override.handbrake);
      break;
    }
    return value;
  }

  clear() {
    this.keys.clear();
    this.pointers.clear();
    this.updateTouchHint();
  }
}
