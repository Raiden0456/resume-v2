export const MEDALS = [
  { id: "gold", label: "GOLD", time: 119 },
  { id: "silver", label: "SILVER", time: 126 },
  { id: "bronze", label: "BRONZE", time: 140 },
];

export function medalIndexFor(time) {
  if (!Number.isFinite(time)) return MEDALS.length;
  for (let i = 0; i < MEDALS.length; i++) if (time <= MEDALS[i].time) return i;
  return MEDALS.length;
}

export function medalFor(time) {
  return MEDALS[medalIndexFor(time)] || null;
}
