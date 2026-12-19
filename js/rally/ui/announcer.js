import { PRIORITY, createAnnounceQueue } from "./announce-queue.js";
import { element } from "./dom.js";

export { PRIORITY };

const VISIBLE_MS = 3400;
const GAP_MS = 160;

export function createAnnouncer({ slot, liveRegion }) {
  const queue = createAnnounceQueue();
  const mark = element("span", "stamp-mark");
  const title = element("b", "stamp-title");
  const separator = element("span", "stamp-separator", " · ");
  const body = element("span", "stamp-text");
  const count = element("span", "stamp-count");
  const copy = element("span", "stamp-copy");
  copy.append(title, separator, body);
  slot.append(mark, copy, count);
  let current = null,
    timer;

  function render(message) {
    mark.textContent = message.mark || "";
    mark.hidden = !message.mark;
    title.textContent = message.title || "";
    title.hidden = separator.hidden = !message.title;
    body.textContent = message.text || "";
    count.textContent = message.count || "";
    count.hidden = !message.count;
    if (message.color) slot.style.setProperty("--sight-color", message.color);
    else slot.style.removeProperty("--sight-color");
    slot.dataset.kind = message.kind;
    slot.hidden = false;
  }

  function showNext() {
    current = queue.next();
    if (!current) {
      slot.hidden = true;
      return;
    }
    render(current);
    timer = setTimeout(finish, current.duration ?? VISIBLE_MS);
  }

  function finish() {
    clearTimeout(timer);
    slot.hidden = true;
    current = null;
    timer = setTimeout(showNext, GAP_MS);
  }

  function stamp(input) {
    const message = typeof input === "string" ? { text: input } : { ...input };
    message.priority ??= PRIORITY.info;
    message.kind ??= Object.keys(PRIORITY).find((kind) => PRIORITY[kind] === message.priority) || "info";
    liveRegion.textContent = [message.title, message.text, message.count].filter(Boolean).join(". ");
    if (current && current.title === message.title && current.text === message.text) return;
    queue.push(message);
    if (current && message.priority < current.priority) return;
    clearTimeout(timer);
    showNext();
  }

  function clear() {
    clearTimeout(timer);
    queue.clear();
    current = null;
    slot.hidden = true;
  }

  function unstamp(kind) {
    queue.removeKind(kind);
    if (current?.kind === kind) finish();
  }

  function speak(text) {
    liveRegion.textContent = text;
  }

  return { stamp, unstamp, speak, clear };
}
