import { CAPTION_BRAND } from "./capture.js";
import { LOOKS, MAX_LOOK_LAYERS, layerBackground } from "./looks.js";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function barButton(label, className, onClick) {
  const button = element("button", `photo-button ${className}`, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

export function createPanel({ onLook, onCaption, onSave, onClose }) {
  const lookLayers = Array.from({ length: MAX_LOOK_LAYERS }, () => {
    const layer = element("div", "photo-look");
    layer.setAttribute("aria-hidden", "true");
    return layer;
  });
  const root = element("section", "photo-ui");
  root.setAttribute("aria-label", "Photo mode");
  root.hidden = true;
  const surface = element("div", "photo-surface");
  surface.tabIndex = -1;
  const stage = element("span", "photo-caption-stage"),
    altitude = element("span", "photo-caption-altitude");
  const strip = element("div", "photo-caption");
  strip.append(element("strong", "", CAPTION_BRAND), element("i", "", "·"), stage, altitude);
  const lookButtons = LOOKS.map((look) => barButton(look.label, "photo-look-button", () => onLook(look.id)));
  const looks = element("div", "photo-looks");
  looks.setAttribute("role", "group");
  looks.setAttribute("aria-label", "Look");
  looks.append(...lookButtons);
  const captionButton = barButton("Caption", "photo-caption-button", onCaption);
  const status = element("span", "photo-status");
  status.setAttribute("role", "status");
  const hint = element("span", "photo-hint");
  hint.append(
    element("span", "photo-hint-mouse", "drag to orbit · wheel to zoom · arrows to nudge"),
    element("span", "photo-hint-touch", "drag to orbit · pinch to zoom · two fingers to nudge"),
  );
  const saveButton = barButton("Save ↓", "photo-save", onSave);
  const closeButton = barButton("Close ×", "photo-close", onClose);
  const bar = element("div", "photo-bar");
  bar.append(looks, captionButton, hint, status, saveButton, closeButton);
  const dock = element("footer", "photo-dock");
  dock.append(strip, bar);
  root.append(surface, dock);

  return {
    root,
    surface,
    lookLayers,
    saveButton,
    setLook(look) {
      lookButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(LOOKS[index] === look)));
      lookLayers.forEach((layer, index) => {
        const spec = look.layers[index];
        layer.hidden = !spec;
        if (!spec) return;
        layer.style.background = layerBackground(spec);
        layer.style.mixBlendMode = spec.blend;
      });
    },
    setCaptionShown(visible) {
      strip.hidden = !visible;
      captionButton.setAttribute("aria-pressed", String(visible));
    },
    setCaption(caption) {
      stage.textContent = caption.stage;
      altitude.textContent = caption.altitude;
    },
    setStatus(message) {
      status.textContent = message;
      hint.hidden = Boolean(message);
    },
  };
}
