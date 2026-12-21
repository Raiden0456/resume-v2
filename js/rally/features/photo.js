import { capturePhoto, capturePixelRatio, deliverPhoto, photoFileName } from "./photo/capture.js";
import { createGestures } from "./photo/gestures.js";
import { findLook } from "./photo/looks.js";
import { createOrbit } from "./photo/orbit.js";
import { createModeRow } from "../ui/mode-row.js";
import { createPanel } from "./photo/panel.js";

export const styles = true;

const STORAGE_KEY = "resume-rally-photo-v1";
const PAUSE_REASON = "photo";
const BODY_CLASS = "is-photo-mode";
const CAR_FOCUS_HEIGHT = 1;
const ORBIT_RADIANS_PER_PIXEL = 0.006;
const KEY_ORBIT_RADIANS = 0.12;
const KEY_NUDGE_UNITS = 3;
const KEY_ZOOM_FACTOR = 1.15;
const FIRST_STEP_SECONDS = 1 / 60;
const MAX_STEP_SECONDS = 0.05;
const SUPERSAMPLE = { eco: 1, balanced: 2, high: 2 };
const DESKTOP_PIXEL_CAP = 3840 * 2160;
const PHONE_PIXEL_CAP = 2560 * 1440;
const OFF_ROAD_STAGE = "The scenic route";
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const ZOOM_KEYS = { Equal: KEY_ZOOM_FACTOR, NumpadAdd: KEY_ZOOM_FACTOR, Minus: 1 / KEY_ZOOM_FACTOR, NumpadSubtract: 1 / KEY_ZOOM_FACTOR };
const OUTCOME_STATUS = { shared: "Shared", cancelled: "" };

function loadPreferences(storage) {
  try {
    return JSON.parse(storage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function savePreferences(storage, preferences) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {}
}

export default async function (game) {
  if (!game.holdPause) throw new Error("Photo mode needs game.holdPause to freeze the game.");
  const { graphics, events } = game;
  const { camera, renderer, scene, cameraRig } = graphics;
  const coarsePointer = window.matchMedia("(pointer: coarse)");
  const stored = loadPreferences(game.storage);
  const preferences = { look: findLook(stored.look).id, caption: stored.caption !== false };
  const orbit = createOrbit();
  const saved = { position: new game.three.Vector3(), quaternion: new game.three.Quaternion(), zoom: 1 };
  const pivot = { x: 0, y: 0, z: 0 };
  const placement = { x: 0, y: 0, z: 0, focusX: 0, focusY: 0, focusZ: 0, zoom: 1 };
  const caption = { stage: OFF_ROAD_STAGE, altitude: "" };
  let active = false,
    saving = false,
    releasePause = null,
    rigUpdate = null,
    renderHandle = 0,
    lastRenderTime = 0,
    viewportWidth = window.innerWidth,
    viewportHeight = window.innerHeight;

  const panel = createPanel({
    onLook(id) {
      preferences.look = id;
      panel.setLook(findLook(id));
      savePreferences(game.storage, preferences);
    },
    onCaption() {
      preferences.caption = !preferences.caption;
      panel.setCaptionShown(preferences.caption);
      savePreferences(game.storage, preferences);
    },
    onSave: save,
    onClose: exit,
  });
  panel.setLook(findLook(preferences.look));
  panel.setCaptionShown(preferences.caption);
  for (const layer of panel.lookLayers) game.hud.mount(layer, "overlay");
  game.hud.mount(panel.root, "overlay");
  game.hud.mount(
    createModeRow({
      label: "Photo mode",
      hint: "Freeze the drive, orbit the car and save a shot.",
      key: "P",
      onClick() {
        game.closeSheet();
        enter();
      },
    }),
    "controls",
  );

  function applyCamera() {
    orbit.place(pivot, placement);
    camera.position.set(placement.x, placement.y, placement.z);
    camera.lookAt(placement.focusX, placement.focusY, placement.focusZ);
    camera.zoom = placement.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function renderFrame(time) {
    renderHandle = 0;
    if (!active) return;
    const dt = lastRenderTime ? Math.min((time - lastRenderTime) / 1000, MAX_STEP_SECONDS) : FIRST_STEP_SECONDS;
    const settled = orbit.step(dt, !game.reducedMotion());
    applyCamera();
    renderer.render(scene, camera);
    lastRenderTime = settled ? 0 : time;
    if (!settled) requestRender();
  }

  function requestRender() {
    if (!renderHandle) renderHandle = requestAnimationFrame(renderFrame);
  }

  function worldPerPixel() {
    return (camera.top - camera.bottom) / (orbit.zoom * viewportHeight);
  }

  const gestures = createGestures(panel.surface, {
    onOrbit(deltaX, deltaY) {
      orbit.rotate(-deltaX * ORBIT_RADIANS_PER_PIXEL, deltaY * ORBIT_RADIANS_PER_PIXEL);
      requestRender();
    },
    onPan(deltaX, deltaY) {
      orbit.pan(-deltaX * worldPerPixel(), deltaY * worldPerPixel());
      requestRender();
    },
    onZoom(factor) {
      orbit.zoomBy(factor);
      requestRender();
    },
  });

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopImmediatePropagation();
    if (event.code === "Escape" || event.code === "KeyP") {
      event.preventDefault();
      if (!event.repeat) exit();
      return;
    }
    const arrow = ARROWS[event.code],
      zoomFactor = ZOOM_KEYS[event.code];
    if (!arrow && !zoomFactor) return;
    event.preventDefault();
    if (zoomFactor) orbit.zoomBy(zoomFactor);
    else if (event.shiftKey) orbit.rotate(arrow[0] * KEY_ORBIT_RADIANS, arrow[1] * KEY_ORBIT_RADIANS);
    else orbit.pan(arrow[0] * KEY_NUDGE_UNITS, arrow[1] * KEY_NUDGE_UNITS);
    requestRender();
  }

  function describeShot() {
    const road = game.world.roadAt(game.car.x, game.car.z);
    caption.stage = road?.name || OFF_ROAD_STAGE;
    caption.altitude = `alt ${Math.round(game.pose.y)} m`;
    panel.setCaption(caption);
  }

  function enter() {
    if (active || game.isPaused()) return;
    active = true;
    releasePause = game.holdPause(PAUSE_REASON);
    saved.position.copy(camera.position);
    saved.quaternion.copy(camera.quaternion);
    saved.zoom = camera.zoom;
    const focus = cameraRig.focus;
    pivot.x = game.pose.x;
    pivot.y = game.pose.y + CAR_FOCUS_HEIGHT;
    pivot.z = game.pose.z;
    orbit.begin(
      camera.position.x - focus.x,
      camera.position.y - focus.y,
      camera.position.z - focus.z,
      focus.x - pivot.x,
      focus.y - pivot.y,
      focus.z - pivot.z,
      camera.zoom,
    );
    // The core still draws a frame on resize or refocus; this keeps that frame on the photo camera.
    rigUpdate = cameraRig.update;
    cameraRig.update = applyCamera;
    describeShot();
    panel.setStatus("");
    panel.root.hidden = false;
    document.body.classList.add(BODY_CLASS);
    window.addEventListener("keydown", onKey, true);
    panel.surface.focus({ preventScroll: true });
    game.announce("Photo mode. Drag to orbit, P or Escape to leave.");
    requestRender();
  }

  function exit() {
    if (!active) return;
    active = false;
    cancelAnimationFrame(renderHandle);
    renderHandle = lastRenderTime = 0;
    gestures.reset();
    window.removeEventListener("keydown", onKey, true);
    cameraRig.update = rigUpdate;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.zoom = saved.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    panel.root.hidden = true;
    document.body.classList.remove(BODY_CLASS);
    releasePause();
    renderer.domElement.focus({ preventScroll: true });
  }

  async function save() {
    if (!active || saving) return;
    saving = true;
    panel.saveButton.disabled = true;
    const name = photoFileName(caption.stage);
    try {
      applyCamera();
      const photo = capturePhoto({
        renderer,
        scene,
        camera,
        pixelRatio: capturePixelRatio(
          renderer.getPixelRatio(),
          viewportWidth,
          viewportHeight,
          SUPERSAMPLE[game.quality()] ?? 1,
          coarsePointer.matches ? PHONE_PIXEL_CAP : DESKTOP_PIXEL_CAP,
        ),
        viewportHeight,
        look: findLook(preferences.look),
        caption: preferences.caption ? caption : null,
      });
      const outcome = await deliverPhoto(photo, name, coarsePointer.matches);
      panel.setStatus(OUTCOME_STATUS[outcome] ?? `Saved ${name}`);
    } catch (error) {
      console.error("Résumé Rally: the photo could not be saved.", error);
      panel.setStatus("Could not save the photo");
    } finally {
      saving = false;
      panel.saveButton.disabled = false;
    }
  }

  game.input.bindAction("KeyP", enter);
  for (const type of ["travel", "restart", "respawn"]) events.on(type, exit);
  renderer.domElement.addEventListener("webglcontextlost", exit);
  window.addEventListener("resize", () => {
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;
  });
}
