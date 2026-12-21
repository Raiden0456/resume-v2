import { element } from "./dom.js";

export function createModeRow({ label, hint, key, onClick }) {
  const root = element("button", "setting-toggle mode-row");
  root.type = "button";
  const text = element("span", "setting-toggle-text");
  text.append(element("span", "setting-toggle-label", label), element("small", "setting-toggle-hint", hint));
  root.append(text, element("kbd", "", key));
  root.addEventListener("click", onClick);
  return root;
}
