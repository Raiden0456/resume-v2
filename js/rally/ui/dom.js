const SVG_NS = "http://www.w3.org/2000/svg";

export const byId = (id) => document.getElementById(id);

export const pad = (value) => String(value).padStart(2, "0");

export function element(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

export function fillChips(container, items, max = items.length) {
  container.replaceChildren(...items.slice(0, max).map((item) => element("span", "", item)));
  if (items.length > max) container.append(element("span", "", `+${items.length - max}`));
}

export function plainDashes(text) {
  return String(text)
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1-$2")
    .replace(/\s*[\u2013\u2014]\s*/g, " - ");
}

export function createTextWriter() {
  const shown = new Map();
  return (node, text) => {
    if (shown.get(node) === text) return;
    shown.set(node, text);
    node.textContent = text;
  };
}
