import { CatmullRomCurve3, Vector3 } from "../../vendor/three/three.module.min.js";

export const WORLD = { width: 1320, depth: 1480, limitX: 400, limitZ: 465, summit: 300 };
export const SNOW_LINE = 238;
export const MEADOW_LINE = 45;
export const SPAWN = { x: -110, z: -351, heading: Math.PI };
export const START_LINE = {
  x: SPAWN.x,
  z: SPAWN.z + 6.6,
  heading: SPAWN.heading,
  elevation: 300,
  halfWidth: 7,
};

// Authored stages, newest to oldest, as [x, z, elevation]; one continuous spline joins them all.
export const STAGES = [
  {
    name: "SUMMIT LEDGE",
    width: 8.5,
    tint: "#827c6b",
    points: [
      [-110, -351, 300],
      [-110, -326, 300],
      [-131, -301, 298],
      [-185, -308, 284],
      [-232, -289, 274],
      [-242, -251, 266],
      [-208, -221, 258],
    ],
  },
  {
    name: "SLATE HAIRPINS",
    width: 9,
    tint: "#7c7466",
    points: [
      [-164, -203, 250],
      [-120, -183, 242],
      [-79, -173, 237],
      [-43, -194, 233],
      [-31, -174, 230],
      [-71, -146, 226],
    ],
  },
  {
    name: "KNIFE EDGE",
    width: 8,
    tint: "#847b68",
    points: [
      [-24, -123, 220],
      [33, -139, 210],
      [63, -191, 200],
      [104, -237, 190],
      [157, -256, 182],
    ],
  },
  {
    name: "QUARRY BOWL",
    width: 12,
    tint: "#8c7861",
    points: [
      [202, -247, 177],
      [218, -209, 169],
      [193, -169, 160],
      [214, -123, 152],
      [256, -134, 149],
      [285, -109, 143],
      [257, -68, 137],
    ],
  },
  {
    name: "THE FAST DESCENT",
    width: 11,
    tint: "#7b7059",
    points: [
      [227, -35, 133],
      [177, -16, 125],
      [143, 25, 113],
      [148, 70, 104],
      [112, 107, 96],
    ],
  },
  {
    name: "FOREST ESSES",
    width: 10,
    tint: "#716950",
    points: [
      [66, 124, 94],
      [16, 104, 89],
      [-20, 120, 86],
      [-67, 113, 81],
      [-88, 73, 78],
      [-138, 65, 73],
      [-179, 87, 69],
    ],
  },
  {
    name: "CREEK CUT",
    width: 9,
    tint: "#776953",
    points: [
      [-188, 139, 65],
      [-239, 171, 57],
      [-264, 203, 49],
      [-251, 245, 43],
      [-205, 260, 38],
    ],
  },
  {
    name: "VALLEY RUN",
    width: 13,
    tint: "#7d7059",
    points: [
      [-155, 244, 35],
      [-109, 265, 31],
      [-64, 251, 27],
      [-24, 285, 21],
      [20, 321, 14],
      [83, 350, 8],
      [150, 337, 6],
      [190, 367, 3],
      [230, 390, 0],
    ],
  },
];
const nodes = STAGES.flatMap((stage) => stage.points);
const curve = new CatmullRomCurve3(
  nodes.map(([x, z, y]) => new Vector3(x, y, z)),
  false,
  "centripetal",
);
let nodeIndex = 0;
export const ROUTES = STAGES.map((stage, index) => {
  const start = index ? nodeIndex - 1 : 0;
  nodeIndex += stage.points.length;
  const end = nodeIndex - 1;
  const samples = [];
  // Sampling per control segment keeps one centreline for painting, grading and the map.
  for (let node = start; node < end; node++) {
    const a = nodes[node],
      b = nodes[node + 1];
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1);
    for (let i = 0; i < count; i++) {
      const point = curve.getPoint((node + i / count) / (nodes.length - 1));
      samples.push([point.x, point.z, point.y]);
    }
  }
  samples.push(nodes[end]);
  return { ...stage, closed: false, samples };
});

export const SIGHTS = {
  "Rowte.io": {
    id: "rowte",
    stage: 8,
    type: "bank",
    label: "THE SUMMIT EXCHANGE",
    color: "#df8b74",
    x: -133,
    z: -331,
    marker: [-110, -326],
    altitude: 300,
  },
  NextStreet: {
    id: "nextstreet",
    stage: 7,
    type: "hub",
    label: "THE BUSINESS HUB",
    color: "#dfae5a",
    x: -206,
    z: -247,
    marker: [-208, -221],
    altitude: 258,
  },
  "Supplier Success Accelerator": {
    id: "supplier",
    stage: 6,
    type: "accelerator",
    label: "THE BUSINESS ACCELERATOR",
    color: "#dfae5a",
    x: -89,
    z: -130,
    marker: [-71, -146],
    altitude: 226,
  },
  OkVPN: {
    id: "okvpn",
    stage: 5,
    type: "tower",
    label: "SIGNAL RIDGE",
    color: "#8fc48e",
    x: 159,
    z: -278,
    marker: [157, -256],
    altitude: 182,
  },
  "RedNeck Studio": {
    id: "redneck",
    stage: 4,
    type: "arcade",
    label: "THE QUARRY ARCADE",
    color: "#e06c75",
    x: 282,
    z: -69,
    marker: [257, -68],
    altitude: 137,
  },
  AURUS: {
    id: "aurus",
    stage: 3,
    type: "showroom",
    label: "THE GRAND SHOWROOM",
    color: "#e5c07b",
    x: 131,
    z: 123,
    marker: [112, 107],
    altitude: 96,
  },
  CROSSNETICS: {
    id: "crossnetics",
    stage: 2,
    type: "web3",
    label: "THE FOREST NODE",
    color: "#7a86d6",
    x: -202,
    z: 76,
    marker: [-179, 87],
    altitude: 69,
  },
  FaceStellar: {
    id: "facestellar",
    stage: 1,
    type: "salon",
    label: "THE BEAUTY SALON",
    color: "#8f86cf",
    x: -212,
    z: 282,
    marker: [-205, 260],
    altitude: 38,
  },
  "Highway Logistic Group": {
    id: "highway",
    stage: 0,
    type: "depot",
    label: "THE VALLEY DEPOT",
    color: "#c9926b",
    x: 170,
    z: 322,
    marker: [150, 337],
    altitude: 6,
  },
};
const smoothstep = (min, max, value) => {
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return ratio * ratio * (3 - 2 * ratio);
};

// Unequal rocky masses as [x, z, summit, radius x, radius z], not an extruded north/south profile.
const PEAKS = [
  [-121, -368, 343, 260, 250],
  [-203, -294, 318, 230, 220],
  [-72, -235, 352, 260, 235],
  [45, -200, 276, 215, 200],
  [156, -258, 245, 190, 190],
  [290, -188, 232, 140, 185],
  [186, -29, 181, 190, 205],
  [40, 56, 156, 215, 185],
  [-123, 117, 134, 210, 185],
  [-250, 213, 92, 180, 180],
  [-26, 283, 47, 235, 170],
  [148, 323, 21, 180, 150],
  [-170, -500, 470, 300, 220],
  [-165, -590, 490, 330, 260],
  [-520, -420, 300, 230, 300],
  [430, -470, 230, 220, 260],
];
const PEAK_STRIDE = 5;
const PEAK_FIELDS = Float64Array.from(PEAKS.flat());
const PEAK_SHARPNESS = 0.85;
const CRAG_FLOOR = 8;

function baseHeight(x, z) {
  let height = 0;
  for (let offset = 0; offset < PEAK_FIELDS.length; offset += PEAK_STRIDE) {
    const offsetX = x - PEAK_FIELDS[offset],
      offsetZ = z - PEAK_FIELDS[offset + 1],
      radiusX = PEAK_FIELDS[offset + 3],
      radiusZ = PEAK_FIELDS[offset + 4];
    if (Math.abs(offsetX) >= radiusX || Math.abs(offsetZ) >= radiusZ) continue;
    const distance = Math.hypot(offsetX / radiusX, offsetZ / radiusZ);
    height = Math.max(
      height,
      PEAK_FIELDS[offset + 2] * Math.max(0, 1 - distance) ** PEAK_SHARPNESS,
    );
  }
  if (height > CRAG_FLOOR) {
    const crags =
      Math.sin(x * 0.044 + z * 0.019) * Math.sin(z * 0.057) * 12 +
      Math.abs(Math.sin(x * 0.035 - z * 0.031)) * 10 +
      Math.sin(x * 0.14 + z * 0.087) * 2;
    height += crags * smoothstep(CRAG_FLOOR, 100, height);
  }
  const ravine =
    Math.exp(-(((x + 25 + z * 0.24) / 24) ** 2)) * Math.exp(-(((z - 5) / 90) ** 4)) * 65;
  const quarry = Math.exp(-(((x - 245) / 26) ** 2) - ((z + 183) / 52) ** 2) * 65;
  const edge = (1 - smoothstep(560, 650, Math.abs(x))) * (1 - smoothstep(640, 730, Math.abs(z)));
  return Math.max(0, height - ravine - quarry) * edge;
}

const GRID_SPAN = 128;
function createCellGrid(cellSize) {
  const cells = new Array(GRID_SPAN * GRID_SPAN);
  const keyOf = (column, row) => (row + GRID_SPAN / 2) * GRID_SPAN + column + GRID_SPAN / 2;
  return {
    add(minX, maxX, minZ, maxZ, entry) {
      for (let column = Math.floor(minX / cellSize); column <= Math.floor(maxX / cellSize); column++)
        for (let row = Math.floor(minZ / cellSize); row <= Math.floor(maxZ / cellSize); row++)
          (cells[keyOf(column, row)] ||= []).push(entry);
    },
    at(x, z) {
      const column = Math.floor(x / cellSize) + GRID_SPAN / 2,
        row = Math.floor(z / cellSize) + GRID_SPAN / 2;
      if (!(column >= 0 && column < GRID_SPAN && row >= 0 && row < GRID_SPAN)) return undefined;
      return cells[row * GRID_SPAN + column];
    },
  };
}

// The grids only return segments near a cell, so a far query sees its cell's nearest, not the course's.
const CELL = 32;
const ROAD_SHOULDER = 3,
  ROAD_GRADING = 27;
const roadGrid = createCellGrid(CELL);
const courseSegments = [];
let courseDistance = 0,
  roadLookupReach = 0;
for (const route of ROUTES)
  for (let i = 0; i < route.samples.length - 1; i++) {
    const a = route.samples[i],
      b = route.samples[i + 1],
      reach = route.width / 2 + ROAD_GRADING,
      dx = b[0] - a[0],
      dz = b[1] - a[1];
    const length = Math.hypot(dx, dz),
      heading = Math.atan2(dx, -dz);
    const segment = {
      a,
      b,
      dx,
      dz,
      rise: b[2] - a[2],
      lengthSquared: dx * dx + dz * dz || 1,
      heading,
      headingSin: Math.sin(heading),
      headingCos: Math.cos(heading),
      width: route.width,
      name: route.name,
      progress: courseDistance,
      length,
    };
    courseSegments.push(segment);
    courseDistance += length;
    roadLookupReach = Math.max(roadLookupReach, reach * Math.SQRT2 + length);
    roadGrid.add(
      Math.min(a[0], b[0]) - reach,
      Math.max(a[0], b[0]) + reach,
      Math.min(a[1], b[1]) - reach,
      Math.max(a[1], b[1]) + reach,
      segment,
    );
  }
roadLookupReach += CELL * Math.SQRT2;

let roadSegment = null,
  roadFraction = 0,
  roadDistance = 0;
function findRoad(x, z) {
  const candidates = roadGrid.at(x, z);
  let nearest = null,
    nearestFraction = 0,
    best = Infinity;
  if (candidates)
    for (let i = 0; i < candidates.length; i++) {
      const segment = candidates[i],
        offsetX = x - segment.a[0],
        offsetZ = z - segment.a[1];
      const fraction = Math.max(
        0,
        Math.min(1, (offsetX * segment.dx + offsetZ * segment.dz) / segment.lengthSquared),
      );
      const distance =
        (offsetX - segment.dx * fraction) ** 2 + (offsetZ - segment.dz * fraction) ** 2;
      if (distance < best) {
        best = distance;
        nearest = segment;
        nearestFraction = fraction;
      }
    }
  roadSegment = nearest;
  roadFraction = nearestFraction;
  roadDistance = Math.sqrt(best);
  return nearest !== null;
}
export function roadAt(x, z) {
  if (!findRoad(x, z)) return null;
  const segment = roadSegment,
    start = segment.a;
  return {
    x: start[0] + segment.dx * roadFraction,
    z: start[1] + segment.dz * roadFraction,
    distance: roadDistance,
    y: start[2] + segment.rise * roadFraction,
    heading: segment.heading,
    width: segment.width,
    name: segment.name,
    progress: segment.progress + segment.length * roadFraction,
  };
}
export const FINISH_LINE = {
  id: "finish",
  name: "Finish line",
  x: 230,
  z: 390,
  elevation: 0,
  heading: roadAt(230, 390).heading,
  halfWidth: 9,
};
export const CAMPS = [
  { id: "start", ...SPAWN, elevation: WORLD.summit, radius: 34, outer: 46 },
  { id: "finish", ...FINISH_LINE, radius: 42, outer: 54 },
];
const SIGHT_PAD = { radius: 22, outer: 34 };
const PADS = [
  ...Object.values(SIGHTS).map((sight) => ({
    x: (sight.x + sight.marker[0]) / 2,
    z: (sight.z + sight.marker[1]) / 2,
    y: sight.altitude,
    ...SIGHT_PAD,
  })),
  ...CAMPS.map((camp) => ({
    x: camp.x,
    z: camp.z,
    y: camp.elevation,
    radius: camp.radius,
    outer: camp.outer,
  })),
];

export function landHeight(x, z) {
  let height = baseHeight(x, z);
  if (findRoad(x, z)) {
    const halfWidth = roadSegment.width / 2,
      roadHeight = roadSegment.a[2] + roadSegment.rise * roadFraction;
    height +=
      (roadHeight - height) *
      (1 - smoothstep(halfWidth + ROAD_SHOULDER, halfWidth + ROAD_GRADING, roadDistance));
  }
  for (let i = 0; i < PADS.length; i++) {
    const pad = PADS[i],
      offsetX = x - pad.x,
      offsetZ = z - pad.z;
    if (Math.abs(offsetX) >= pad.outer || Math.abs(offsetZ) >= pad.outer) continue;
    const distance = Math.hypot(offsetX, offsetZ);
    if (distance < pad.outer)
      height += (pad.y - height) * (1 - smoothstep(pad.radius, pad.outer, distance));
  }
  return height;
}

// One continuous stream from the headwaters to the valley, as [x, z, elevation].
const riverNodes = [
  [-162, -612, 424],
  [-166, -560, 405],
  [-169, -500, 372],
  [-170, -455, 335],
  [-170, -415, 319],
  [-179, -362, 298],
  [-188, -309, 273],
  [-169, -272, 260],
  [-108, -251, 232],
  [-30, -239, 209],
  [76, -206, 186],
  [116, -113, 162],
  [95, -36, 129],
  [49, 24, 107],
  [29, 109, 79],
  [-11, 159, 68],
  [-121, 187, 53],
  [-251, 199, 39],
  [-269, 273, 25],
  [-272, 318, 21],
  [-131, 352, 16],
  [-2, 380, 9],
  [108, 313, 4],
  [140, 272, 2],
  [286, 285, 1],
  [371, 372, 0.6],
  [358, 482, 0.3],
];
const riverCurve = new CatmullRomCurve3(
  riverNodes.map(([x, z, y]) => new Vector3(x, y, z)),
  false,
  "centripetal",
);
let lastWaterHeight = Infinity;
export const RIVER = riverCurve.getPoints(1500).map((point, index) => {
  // Spline interpolation can overshoot vertically; water must never flow uphill along the route.
  lastWaterHeight = Math.min(lastWaterHeight, point.y);
  // River samples use [x, z, elevation, half-width], not Three.js's [x, y, z] order.
  return [point.x, point.z, lastWaterHeight, 4 + (index / 1500) * 2];
});
const RIVER_BANK = 19,
  RIVER_REACH = RIVER_BANK + 3;
const riverGrid = createCellGrid(CELL);
for (let index = 0; index < RIVER.length - 1; index++) {
  const a = RIVER[index],
    b = RIVER[index + 1],
    reach = a[3] + RIVER_REACH,
    dx = b[0] - a[0],
    dz = b[1] - a[1];
  riverGrid.add(
    Math.min(a[0], b[0]) - reach,
    Math.max(a[0], b[0]) + reach,
    Math.min(a[1], b[1]) - reach,
    Math.max(a[1], b[1]) + reach,
    {
      a,
      b,
      index,
      dx,
      dz,
      lengthSquared: dx * dx + dz * dz || 1,
      fall: b[2] - a[2],
      widening: b[3] - a[3],
      heading: Math.atan2(dx, -dz),
    },
  );
}

// A candidate whose squared distance exceeds the best by this factor cannot win the exact comparison.
const HYPOT_TOLERANCE = 1.000001;
let riverSegment = null,
  riverFraction = 0,
  riverDistance = 0;
function findRiver(x, z) {
  const candidates = riverGrid.at(x, z);
  let nearest = null,
    nearestFraction = 0,
    best = Infinity,
    bestSquared = Infinity;
  if (candidates)
    for (let i = 0; i < candidates.length; i++) {
      const segment = candidates[i],
        offsetX = x - segment.a[0],
        offsetZ = z - segment.a[1];
      const fraction = Math.max(
        0,
        Math.min(1, (offsetX * segment.dx + offsetZ * segment.dz) / segment.lengthSquared),
      );
      const gapX = offsetX - segment.dx * fraction,
        gapZ = offsetZ - segment.dz * fraction;
      if (gapX * gapX + gapZ * gapZ > bestSquared) continue;
      const distance = Math.hypot(gapX, gapZ);
      if (distance < best) {
        best = distance;
        bestSquared = distance * distance * HYPOT_TOLERANCE;
        nearest = segment;
        nearestFraction = fraction;
      }
    }
  riverSegment = nearest;
  riverFraction = nearestFraction;
  riverDistance = best;
  return nearest !== null;
}
export function riverAt(x, z) {
  if (!findRiver(x, z)) return null;
  const segment = riverSegment;
  return {
    distance: riverDistance,
    y: segment.a[2] + segment.fall * riverFraction,
    width: segment.a[3] + segment.widening * riverFraction,
    heading: segment.heading,
    index: segment.index,
  };
}

// secrets.js fills these registries during module initialization; height queries then include them.
export const TERRACES = [];
export const CORRIDORS = [];
const BOUNDS_MARGIN = 0.01;
export function registerCorridor({ path, startY, endY, width, outer }) {
  const legs = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [startX, startZ] = path[i],
      dx = path[i + 1][0] - startX,
      dz = path[i + 1][1] - startZ,
      length = Math.hypot(dx, dz);
    legs.push({ startX, startZ, dx, dz, lengthSquared: dx * dx + dz * dz || 1, length, before: total });
    total += length;
  }
  const reach = outer + BOUNDS_MARGIN;
  CORRIDORS.push({
    path,
    startY,
    endY,
    width,
    outer,
    legs,
    total,
    minX: Math.min(...path.map((point) => point[0])) - reach,
    maxX: Math.max(...path.map((point) => point[0])) + reach,
    minZ: Math.min(...path.map((point) => point[1])) - reach,
    maxZ: Math.max(...path.map((point) => point[1])) + reach,
  });
}
let corridorDistance = 0,
  corridorFraction = 0;
function measureCorridor(corridor, x, z) {
  let best = Infinity,
    along = 0;
  for (let i = 0; i < corridor.legs.length; i++) {
    const leg = corridor.legs[i],
      offsetX = x - leg.startX,
      offsetZ = z - leg.startZ;
    const fraction = Math.max(
      0,
      Math.min(1, (offsetX * leg.dx + offsetZ * leg.dz) / leg.lengthSquared),
    );
    const distance = Math.hypot(offsetX - leg.dx * fraction, offsetZ - leg.dz * fraction);
    if (distance < best) {
      best = distance;
      along = leg.before + fraction * leg.length;
    }
  }
  corridorDistance = best;
  corridorFraction = corridor.total ? along / corridor.total : 0;
}

export const CROSSINGS = [];
for (const route of ROUTES)
  for (let i = 1; i < route.samples.length; i++) {
    const a = route.samples[i - 1],
      b = route.samples[i],
      dx = b[0] - a[0],
      dz = b[1] - a[1];
    for (const { a: c, b: d, index } of riverGrid.at(a[0], a[1]) || []) {
      const ex = d[0] - c[0],
        ez = d[1] - c[1],
        denominator = dx * ez - dz * ex;
      if (Math.abs(denominator) < 1e-8) continue;
      const t = ((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / denominator;
      const u = ((c[0] - a[0]) * dz - (c[1] - a[1]) * dx) / denominator;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = a[0] + dx * t,
        z = a[1] + dz * t;
      if (CROSSINGS.some((crossing) => Math.hypot(x - crossing.x, z - crossing.z) < 4)) continue;
      // This is the sine of the crossing angle: oblique crossings need a longer span over the water.
      const angle = Math.abs(denominator) / (Math.hypot(dx, dz) * Math.hypot(ex, ez));
      const type = ["KNIFE EDGE", "VALLEY RUN"].includes(route.name) ? "jump" : "bridge";
      const bridgeIndex = CROSSINGS.filter((crossing) => crossing.type === "bridge").length;
      CROSSINGS.push({
        id: `crossing-${CROSSINGS.length}`,
        type,
        x,
        z,
        y: a[2] + (b[2] - a[2]) * t,
        style: bridgeIndex === 1 ? "timber" : "rail",
        heading: Math.atan2(dx, -dz),
        grade: (b[2] - a[2]) / Math.hypot(dx, dz),
        progress: roadAt(x, z).progress,
        halfWidth: route.width / 2 + 0.6,
        gap: c[3] / Math.max(0.3, angle) + (type === "jump" ? 1 : 2.2),
        rampLength: 17,
        rise: type === "jump" ? 6 : 0,
        riverIndex: index,
        label:
          type === "jump"
            ? route.name === "KNIFE EDGE"
              ? "RIDGE JUMP"
              : "VALLEY JUMP"
            : `${["SLATE", "FOREST", "CREEK"][bridgeIndex]} BRIDGE`,
      });
    }
  }

let crossingAlong = 0,
  crossingAcross = 0;
// Bridges follow the curved road; ramps use a straight takeoff/landing axis.
function locateOnCrossing(crossing, x, z, segment, fraction) {
  if (crossing.type === "bridge" && segment) {
    const start = segment.a;
    crossingAlong = segment.progress + segment.length * fraction - crossing.progress;
    crossingAcross =
      (x - (start[0] + segment.dx * fraction)) * segment.headingCos +
      (z - (start[1] + segment.dz * fraction)) * segment.headingSin;
    return;
  }
  const dx = x - crossing.x,
    dz = z - crossing.z;
  crossingAlong = dx * Math.sin(crossing.heading) - dz * Math.cos(crossing.heading);
  crossingAcross = dx * Math.cos(crossing.heading) + dz * Math.sin(crossing.heading);
}
export function crossingCoordinates(crossing, x, z) {
  if (crossing.type === "bridge") findRoad(x, z);
  locateOnCrossing(crossing, x, z, roadSegment, roadFraction);
  return { along: crossingAlong, across: crossingAcross };
}
export function crossingPoint(crossing, along, across = 0) {
  if (crossing.type === "bridge") {
    const progress = crossing.progress + along;
    let low = 0,
      high = courseSegments.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (courseSegments[middle].progress <= progress) low = middle;
      else high = middle - 1;
    }
    const { a, b, progress: start, length } = courseSegments[low];
    const t = Math.max(0, Math.min(1, (progress - start) / length)),
      dx = b[0] - a[0],
      dz = b[1] - a[1];
    return { x: a[0] + dx * t - (dz / length) * across, z: a[1] + dz * t + (dx / length) * across };
  }
  return {
    x: crossing.x + Math.sin(crossing.heading) * along + Math.cos(crossing.heading) * across,
    z: crossing.z - Math.cos(crossing.heading) * along + Math.sin(crossing.heading) * across,
  };
}
export function crossingDeckHeight(crossing, along, across = 0) {
  const { x, z } = crossingPoint(crossing, along);
  const original = landHeight(x, z);
  if (crossing.type === "bridge") {
    return (
      original +
      0.14 * smoothstep(0, 4, Math.min(along - crossing.deckStart, crossing.deckEnd - along))
    );
  }
  if (along <= -crossing.gap) {
    const t = Math.max(
      0,
      Math.min(1, (along + crossing.gap + crossing.rampLength) / crossing.rampLength),
    );
    return original + crossing.rise * t * t;
  }
  return original + 1.5 * (1 - smoothstep(crossing.gap, crossing.gap + crossing.rampLength, along));
}

// The terrain is the riverbed; a bridge or ramp is a separate driveable surface with air beneath.
export function terrainHeight(x, z) {
  const land = landHeight(x, z);
  const road = roadSegment,
    roadGap = roadDistance;
  let height = land,
    dry = 1;
  if (findRiver(x, z)) {
    const gap = riverDistance,
      width = riverSegment.a[3] + riverSegment.widening * riverFraction;
    if (gap < width + RIVER_BANK) {
      const bank =
        riverSegment.a[2] +
        riverSegment.fall * riverFraction -
        1.8 +
        smoothstep(width * 0.55, width + 7, gap) * 6;
      height += (bank - height) * (1 - smoothstep(width + 1, width + RIVER_BANK, gap));
      if (road && roadGap < road.width / 2 + 5) {
        const approach =
          smoothstep(width + 0.8, width + 3.5, gap) *
          (1 - smoothstep(road.width / 2, road.width / 2 + 5, roadGap));
        height += (land - height) * approach;
      }
    }
    dry = smoothstep(width + 0.2, width + 1.6, gap);
  }
  for (let i = 0; i < CORRIDORS.length; i++) {
    const corridor = CORRIDORS[i];
    if (x < corridor.minX || x > corridor.maxX || z < corridor.minZ || z > corridor.maxZ) continue;
    measureCorridor(corridor, x, z);
    if (corridorDistance >= corridor.outer) continue;
    const target =
      corridor.startY + (corridor.endY - corridor.startY) * smoothstep(0, 1, corridorFraction);
    height +=
      (target - height) *
      (1 - smoothstep(corridor.width, corridor.outer, corridorDistance)) *
      dry *
      smoothstep(0, 0.08, corridorFraction);
  }
  for (let i = 0; i < TERRACES.length; i++) {
    const site = TERRACES[i],
      offsetX = x - site.x,
      offsetZ = z - site.z;
    if (Math.abs(offsetX) >= site.outer || Math.abs(offsetZ) >= site.outer) continue;
    const distance = Math.hypot(offsetX, offsetZ);
    if (distance < site.outer)
      height += (site.y - height) * (1 - smoothstep(site.radius, site.outer, distance)) * dry;
  }
  return height;
}
// A curved crossing can run almost parallel to the river, so extend each end to dry, level road.
for (const crossing of CROSSINGS.filter((crossing) => crossing.type === "bridge")) {
  for (const side of [-1, 1]) {
    let extent = crossing.gap + 7;
    for (; extent < crossing.gap + 70; extent++) {
      const centre = crossingPoint(crossing, side * extent),
        roadHeight = landHeight(centre.x, centre.z);
      const joined = [-1, -0.5, 0, 0.5, 1].every((offset) => {
        const point = crossingPoint(crossing, side * extent, offset * crossing.halfWidth);
        return Math.abs(terrainHeight(point.x, point.z) - roadHeight) < 0.08;
      });
      if (joined) break;
    }
    crossing[side < 0 ? "deckStart" : "deckEnd"] = side * (extent + 2);
  }
}

export function crossingSections(crossing) {
  return crossing.type === "bridge"
    ? [[crossing.deckStart, crossing.deckEnd]]
    : [
        [-crossing.gap - crossing.rampLength, -crossing.gap],
        [crossing.gap, crossing.gap + crossing.rampLength],
      ];
}
function onDeck(crossing, along) {
  if (crossing.type === "bridge") return along >= crossing.deckStart && along <= crossing.deckEnd;
  const ramp = crossing.gap + crossing.rampLength;
  return (along >= -ramp && along <= -crossing.gap) || (along >= crossing.gap && along <= ramp);
}
// No point farther than this from a crossing can map onto its deck, even through a far road lookup.
const crossingReachSquared = CROSSINGS.map((crossing) => {
  const reach =
    crossing.type === "bridge"
      ? Math.max(-crossing.deckStart, crossing.deckEnd) + crossing.halfWidth + roadLookupReach
      : Math.hypot(crossing.gap + crossing.rampLength, crossing.halfWidth) + BOUNDS_MARGIN;
  return reach * reach;
});

export const RAILS = [];
for (const crossing of CROSSINGS.filter((crossing) => crossing.style === "rail")) {
  for (const side of [-1, 1]) {
    const across = side * (crossing.halfWidth - 0.1);
    let previous = crossingPoint(crossing, crossing.deckStart, across);
    for (let along = crossing.deckStart + 2; along < crossing.deckEnd + 2; along += 2) {
      const end = Math.min(along, crossing.deckEnd),
        point = crossingPoint(crossing, end, across);
      RAILS.push({
        ax: previous.x,
        az: previous.z,
        bx: point.x,
        bz: point.z,
        y: crossingDeckHeight(crossing, end - 1, across),
      });
      previous = point;
    }
  }
}

// Physics passes the highest reachable surface as the ceiling so a car under a bridge cannot snap onto it.
export function driveHeightAt(x, z, ceiling = Infinity) {
  const ground = terrainHeight(x, z);
  const segment = roadSegment,
    fraction = roadFraction;
  for (let i = 0; i < CROSSINGS.length; i++) {
    const crossing = CROSSINGS[i];
    if ((x - crossing.x) ** 2 + (z - crossing.z) ** 2 > crossingReachSquared[i]) continue;
    locateOnCrossing(crossing, x, z, segment, fraction);
    const along = crossingAlong;
    if (Math.abs(crossingAcross) > crossing.halfWidth || !onDeck(crossing, along)) continue;
    const deck = crossingDeckHeight(crossing, along, crossingAcross);
    if (deck <= ceiling && deck > ground) return deck;
  }
  return ground;
}

export const GRADIENT_STEP = 0.7;
export function terrainGradient(x, z, heightAt = terrainHeight) {
  return {
    x: (heightAt(x + GRADIENT_STEP, z) - heightAt(x - GRADIENT_STEP, z)) / (GRADIENT_STEP * 2),
    z: (heightAt(x, z + GRADIENT_STEP) - heightAt(x, z - GRADIENT_STEP)) / (GRADIENT_STEP * 2),
  };
}

export const MARKER_RADIUS = 8.5;
const SURFACE_CELL = 20,
  SURFACE_REACH = 6;
const surfaceGrid = createCellGrid(SURFACE_CELL);
for (const route of ROUTES)
  for (const [x, z] of route.samples) {
    const reach = route.width / 2 + SURFACE_REACH;
    surfaceGrid.add(x - reach, x + reach, z - reach, z + reach, [x, z, route.width / 2]);
  }
export function createRoadQuery(landmarks) {
  return function isRoad(x, z, padding = 0) {
    for (let i = 0; i < CAMPS.length; i++) {
      const camp = CAMPS[i];
      if (Math.hypot(x - camp.x, z - camp.z) < camp.radius + padding) return true;
    }
    for (let i = 0; i < landmarks.length; i++) {
      const marker = landmarks[i].marker;
      if (Math.hypot(x - marker[0], z - marker[1]) < MARKER_RADIUS + padding) return true;
    }
    const samples = surfaceGrid.at(x, z);
    if (!samples) return false;
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      if ((x - sample[0]) ** 2 + (z - sample[1]) ** 2 < (sample[2] + padding) ** 2) return true;
    }
    return false;
  };
}
function arrivalAt([x, z]) {
  return { x, z, heading: roadAt(x, z)?.heading ?? Math.PI };
}

export function createLandmarks(resume) {
  const landmarks = [];
  for (const job of resume.experience || []) {
    for (const project of job.projects || [job.project || { name: job.company }]) {
      const index = landmarks.length;
      const fallbackAngle = index * 2.4;
      const design = SIGHTS[project.name] || {
        id: `sight-${index}`,
        stage: index + 9,
        type: "town",
        label: "THE WORKSHOP",
        color: "#56b6c2",
        x: Math.cos(fallbackAngle) * 180,
        z: 345,
        marker: [Math.cos(fallbackAngle) * 180, 363],
      };
      const subsections = project.subsections || job.subsections || [];
      const stack = project.stack || job.stack || [];
      landmarks.push({
        ...design,
        index,
        name: project.name,
        company: job.company,
        role: project.role || job.role,
        period: job.period,
        subsections,
        description:
          project.description ||
          job.description ||
          subsections.flatMap((section) => section.items || [])[0] ||
          job.role,
        // Keep Go visible in the four-tag roadside preview as well as the full card.
        stack: [
          ...stack.filter((tech) => tech === "Go"),
          ...stack.filter((tech) => tech !== "Go"),
        ],
        url: project.url || job.companyUrl || null,
        radius: { tower: 5.5, hub: 11.5, showroom: 10 }[design.type] ?? 8,
      });
    }
  }
  return landmarks
    .sort((a, b) => b.stage - a.stage)
    .map((sight, index) => ({
      ...sight,
      index,
      elevation: terrainHeight(...sight.marker),
      arrival: arrivalAt(sight.marker),
      courseDistance: roadAt(...sight.marker)?.progress ?? 0,
    }));
}

export function loadVisits(storage, landmarks) {
  try {
    const saved = JSON.parse(storage.getItem("resume-rally-visits-v1") || "[]");
    const ids = new Set(landmarks.map((sight) => sight.id));
    return new Set(Array.isArray(saved) ? saved.filter((id) => ids.has(id)) : []);
  } catch {
    return new Set();
  }
}

export function saveVisits(storage, visits) {
  try {
    storage.setItem("resume-rally-visits-v1", JSON.stringify([...visits]));
  } catch {}
}
