import { formatTime } from "../../sim/timing.js";
import { splitGlyph } from "./summary.js";

export const SHARE_TITLE = "Resume Rally";

export function challengeUrl(location, total) {
  return `${location.origin}${location.pathname}?vs=${formatTime(total)}`;
}

export const resultGlyphs = (summary) => summary.splits.map(splitGlyph).join("");

export function resultText(summary, url) {
  const headline = [SHARE_TITLE, formatTime(summary.total), summary.medal?.id].filter(Boolean).join(" ");
  return [headline, resultGlyphs(summary), url].filter(Boolean).join("\n");
}
