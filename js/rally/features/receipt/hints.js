const SECRET_HINTS = {
  cottage: "Somebody by the river leaves the porch light on for the cats.",
  grave: "High on the east side, one small stone stands for one energy drink too many.",
  cablecar: "On the summit ledge, a lift still waits for passengers.",
  snowman: "Above the snow line, somebody built a friend beside the slate hairpins.",
  weather: "Something on the slate hairpins counts the wind and tells no one.",
  wreck: "Car 03 left the knife edge early. It never left the mountain.",
  campfire: "Smoke in the quarry bowl means somebody stayed the night.",
  lookout: "Early on the fast descent, an older lookout faces the other way.",
  swing: "Low on the fast descent, a rope hangs from a tree for no reason at all.",
  owl: "In the forest esses, something has watched every crash.",
  forager: "Late in the forest esses, somebody is picking the wrong mushrooms.",
  beehives: "Somebody keeps bees where the road stops hurrying.",
  fisherman: "On the valley run, a man by the water is still waiting for a bite.",
  tractor: "Somewhere on the valley run, the chickens took over the farm.",
};

export function secretHint(spots, found) {
  const spot = spots.find((candidate) => !found.has(candidate.id) && SECRET_HINTS[candidate.id]);
  return spot ? SECRET_HINTS[spot.id] : null;
}
