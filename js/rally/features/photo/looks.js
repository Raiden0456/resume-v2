const AMBER = [229, 161, 92];
const UMBER = [58, 36, 22];
const SEPIA_SHADE = [42, 22, 8];
const GREY = [128, 128, 128];
const STEEL = [79, 127, 168];
const INK = [11, 17, 24];

export const MAX_LOOK_LAYERS = 3;
export const LOOKS = [
  { id: "natural", label: "Natural", layers: [] },
  {
    id: "warm",
    label: "Warm film",
    layers: [
      { blend: "soft-light", color: AMBER, opacity: 0.5 },
      { blend: "screen", color: UMBER, opacity: 0.45 },
      { blend: "multiply", color: SEPIA_SHADE, opacity: 0.6, clearUntil: 0.4 },
    ],
  },
  {
    id: "noir",
    label: "Cold noir",
    layers: [
      { blend: "saturation", color: GREY, opacity: 0.82 },
      { blend: "soft-light", color: STEEL, opacity: 0.55 },
      { blend: "multiply", color: INK, opacity: 0.75, clearUntil: 0.35 },
    ],
  },
];

export function findLook(id) {
  return LOOKS.find((look) => look.id === id) || LOOKS[0];
}

function rgba(color, opacity) {
  return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${opacity})`;
}

export function layerBackground(layer) {
  if (layer.clearUntil === undefined) return rgba(layer.color, layer.opacity);
  return `radial-gradient(ellipse farthest-corner at center, ${rgba(layer.color, 0)} ${layer.clearUntil * 100}%, ${rgba(layer.color, layer.opacity)} 100%)`;
}

function paintVignette(context, layer, width, height) {
  context.save();
  context.translate(width / 2, height / 2);
  context.scale(width * Math.SQRT1_2, height * Math.SQRT1_2);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(layer.clearUntil, rgba(layer.color, 0));
  gradient.addColorStop(1, rgba(layer.color, layer.opacity));
  context.fillStyle = gradient;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

export function paintLook(context, look, width, height) {
  for (const layer of look.layers) {
    context.globalCompositeOperation = layer.blend;
    if (layer.clearUntil === undefined) {
      context.fillStyle = rgba(layer.color, layer.opacity);
      context.fillRect(0, 0, width, height);
    } else paintVignette(context, layer, width, height);
  }
  context.globalCompositeOperation = "source-over";
}
