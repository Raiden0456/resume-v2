import { element } from "./dom.js";

export function createToggle({ label, hint = "", checked = false, onChange }) {
  const root = element("button", "setting-toggle");
  root.type = "button";
  root.setAttribute("role", "switch");
  const text = element("span", "setting-toggle-text");
  text.append(element("span", "setting-toggle-label", label));
  if (hint) text.append(element("small", "setting-toggle-hint", hint));
  const track = element("span", "setting-toggle-track");
  track.setAttribute("aria-hidden", "true");
  root.append(text, track);

  function set(value) {
    root.setAttribute("aria-checked", String(Boolean(value)));
  }

  set(checked);
  root.addEventListener("click", () => {
    const value = root.getAttribute("aria-checked") !== "true";
    set(value);
    onChange?.(value);
  });
  return {
    root,
    set,
    get checked() {
      return root.getAttribute("aria-checked") === "true";
    },
  };
}
