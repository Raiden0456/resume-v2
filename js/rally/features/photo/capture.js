import { paintLook } from "./looks.js";

export const CAPTION_BRAND = "RÉSUMÉ RALLY";
export const CAPTION_STRIP_HEIGHT = 40;
const CAPTION_PADDING = 22;
const CAPTION_FONT_SIZE = 11;
const CAPTION_LETTER_SPACING = 1.5;
const CAPTION_GAP = 12;
const CAPTION_FONT = '"Fira Code", "Cascadia Code", "JetBrains Mono", monospace';
const STRIP_COLOR = "#1d252ce8";
const PAPER = "#e7e2d0";
const RED = "#dd735f";
const MUTED = "#a3b5ac";
const FALLBACK_STAGE = "mountain";
const DOWNLOAD_RELEASE_MS = 10000;

export function photoFileName(stage) {
  const slug = String(stage)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `resume-rally-${slug || FALLBACK_STAGE}.png`;
}

export function capturePixelRatio(current, width, height, multiplier, pixelCap) {
  const capped = Math.sqrt(pixelCap / (width * height));
  return Math.max(current, Math.min(current * multiplier, capped));
}

function paintCaption(context, caption, width, height, scale) {
  const stripHeight = CAPTION_STRIP_HEIGHT * scale,
    baseline = height - stripHeight / 2,
    gap = CAPTION_GAP * scale;
  context.fillStyle = STRIP_COLOR;
  context.fillRect(0, height - stripHeight, width, stripHeight);
  context.font = `500 ${CAPTION_FONT_SIZE * scale}px ${CAPTION_FONT}`;
  context.letterSpacing = `${CAPTION_LETTER_SPACING * scale}px`;
  context.textBaseline = "middle";
  let x = CAPTION_PADDING * scale;
  for (const [text, color] of [
    [CAPTION_BRAND, PAPER],
    ["/", RED],
    [caption.stage, PAPER],
  ]) {
    context.fillStyle = color;
    context.fillText(text, x, baseline);
    x += context.measureText(text).width + gap;
  }
  context.textAlign = "right";
  context.fillStyle = MUTED;
  context.fillText(caption.altitude, width - CAPTION_PADDING * scale, baseline);
  context.textAlign = "left";
}

export function capturePhoto({ renderer, scene, camera, pixelRatio, viewportHeight, look, caption }) {
  const source = renderer.domElement,
    output = document.createElement("canvas"),
    context = output.getContext("2d"),
    previousRatio = renderer.getPixelRatio();
  try {
    renderer.setPixelRatio(pixelRatio);
    renderer.render(scene, camera);
    output.width = source.width;
    output.height = source.height;
    // The drawing buffer is not preserved, so it has to be copied in the task that rendered it.
    context.drawImage(source, 0, 0);
  } finally {
    renderer.setPixelRatio(previousRatio);
    renderer.render(scene, camera);
  }
  paintLook(context, look, output.width, output.height);
  if (caption) paintCaption(context, caption, output.width, output.height, output.height / viewportHeight);
  return output;
}

function download(blob, name) {
  const link = document.createElement("a"),
    url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_RELEASE_MS);
}

export async function deliverPhoto(canvas, name, preferShare) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The photo could not be encoded.");
  const file = new File([blob], name, { type: "image/png" });
  if (preferShare && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: CAPTION_BRAND });
      return "shared";
    } catch (error) {
      if (error.name === "AbortError") return "cancelled";
    }
  }
  download(blob, name);
  return "saved";
}
