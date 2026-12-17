import * as THREE from "../../../vendor/three/three.module.min.js";
import {
  WORLD,
  SPAWN,
  FINISH_LINE,
  CAMPS,
  SNOW_LINE,
  MEADOW_LINE,
  GRADIENT_STEP,
  MARKER_RADIUS,
  terrainHeight,
} from "../../world/world.js";
import { COTTAGE, CAMERA_FACING } from "../../world/secrets.js";

function groundLabel(scene, text, x, z, width) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.font = "600 118px 'Fira Code', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#1a1f2488";
  ctx.strokeText(text, 512, 100, 980);
  ctx.fillStyle = "#e7e2d0";
  ctx.fillText(text, 512, 100, 980);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * 192) / 1024),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  label.rotation.set(-Math.PI / 2, -CAMERA_FACING, 0, "YXZ");
  label.position.set(x, terrainHeight(x, z) + 0.09, z);
  scene.add(label);
}

const TEXTURE_WIDTH = 2560;
const MESH_COLUMNS = 528,
  MESH_ROWS = 592,
  TILES = 16;
const FIELD_STRIDE = MESH_COLUMNS + 1;
const SPACING_X = WORLD.width / MESH_COLUMNS,
  SPACING_Z = WORLD.depth / MESH_ROWS;
const WEST = -WORLD.width / 2,
  NORTH = -WORLD.depth / 2;
const PATCH = 6,
  PATCH_OVERLAP = 0.05;
const CONTOUR_INTERVAL = 16;
const HIGH_ROCK_LINE = 170,
  HIGH_CLIFF = 0.8,
  LOW_CLIFF = 1;
const RELIEF_COLORS = {
  snowCliff: "#727b7e",
  snow: "#9aa3a3",
  rockCliff: "#50595b",
  rock: "#3d484b",
  cliff: "#45504e",
  forest: "#303f39",
  meadow: "#2f4636",
};
const SPECKLES = 70000,
  SPECKLES_PER_SLICE = 2000;
const SLICE_MS = 10;

const nextTask = () =>
  globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve));

function createPacer() {
  let started = performance.now();
  return async () => {
    if (performance.now() - started < SLICE_MS) return;
    await nextTask();
    started = performance.now();
  };
}

async function sampleHeightField(pace) {
  const field = new Float32Array(FIELD_STRIDE * (MESH_ROWS + 1));
  for (let row = 0; row <= MESH_ROWS; row++) {
    const z = NORTH + row * SPACING_Z;
    for (let column = 0; column <= MESH_COLUMNS; column++)
      field[row * FIELD_STRIDE + column] = terrainHeight(WEST + column * SPACING_X, z);
    await pace();
  }
  return field;
}

function fieldHeight(field, x, z) {
  const column = Math.max(0, Math.min(MESH_COLUMNS, (x - WEST) / SPACING_X)),
    row = Math.max(0, Math.min(MESH_ROWS, (z - NORTH) / SPACING_Z));
  const west = Math.min(MESH_COLUMNS - 1, Math.floor(column)),
    north = Math.min(MESH_ROWS - 1, Math.floor(row));
  const east = column - west,
    south = row - north,
    index = north * FIELD_STRIDE + west;
  const northEdge = field[index] + (field[index + 1] - field[index]) * east,
    southEdge =
      field[index + FIELD_STRIDE] +
      (field[index + FIELD_STRIDE + 1] - field[index + FIELD_STRIDE]) * east;
  return northEdge + (southEdge - northEdge) * south;
}

function reliefColor(field, x, z) {
  const height = fieldHeight(field, x, z);
  const steepness = Math.hypot(
    fieldHeight(field, x + GRADIENT_STEP, z) - fieldHeight(field, x - GRADIENT_STEP, z),
    fieldHeight(field, x, z + GRADIENT_STEP) - fieldHeight(field, x, z - GRADIENT_STEP),
  ) / (GRADIENT_STEP * 2);
  if (height > SNOW_LINE)
    return steepness > HIGH_CLIFF ? RELIEF_COLORS.snowCliff : RELIEF_COLORS.snow;
  if (height > HIGH_ROCK_LINE)
    return steepness > HIGH_CLIFF ? RELIEF_COLORS.rockCliff : RELIEF_COLORS.rock;
  if (steepness > LOW_CLIFF) return RELIEF_COLORS.cliff;
  return height > MEADOW_LINE ? RELIEF_COLORS.forest : RELIEF_COLORS.meadow;
}

async function paintRelief(context, field, pace) {
  for (let z = NORTH; z < -NORTH; z += PATCH) {
    let runStart = WEST,
      runColor = reliefColor(field, WEST + PATCH / 2, z + PATCH / 2);
    for (let x = WEST + PATCH; x <= -WEST; x += PATCH) {
      const color = x < -WEST ? reliefColor(field, x + PATCH / 2, z + PATCH / 2) : null;
      if (color === runColor) continue;
      context.fillStyle = runColor;
      context.fillRect(runStart, z, x - runStart + PATCH_OVERLAP, PATCH + PATCH_OVERLAP);
      runStart = x;
      runColor = color;
    }
    await pace();
  }
  context.strokeStyle = "#48534e70";
  context.lineWidth = 0.1;
  context.beginPath();
  for (let x = WEST; x <= -WEST; x += PATCH) {
    context.moveTo(x, NORTH);
    context.lineTo(x, -NORTH);
  }
  for (let z = NORTH; z <= -NORTH; z += PATCH) {
    context.moveTo(WEST, z);
    context.lineTo(-WEST, z);
  }
  context.stroke();
}

const CORNER_X = [0, PATCH, PATCH, 0],
  CORNER_Z = [0, 0, PATCH, PATCH];
function traceContourCell(context, x, z, corners) {
  const lowest = Math.min(corners[0], corners[1], corners[2], corners[3]),
    highest = Math.max(corners[0], corners[1], corners[2], corners[3]);
  const first = Math.max(CONTOUR_INTERVAL, Math.ceil(lowest / CONTOUR_INTERVAL) * CONTOUR_INTERVAL);
  for (let level = first; level < highest; level += CONTOUR_INTERVAL) {
    let entering = true;
    for (let edge = 0; edge < 4; edge++) {
      const next = (edge + 1) % 4,
        from = corners[edge],
        to = corners[next];
      if (from <= level === to <= level) continue;
      const along = (level - from) / (to - from);
      const crossX = x + CORNER_X[edge] + (CORNER_X[next] - CORNER_X[edge]) * along,
        crossZ = z + CORNER_Z[edge] + (CORNER_Z[next] - CORNER_Z[edge]) * along;
      if (entering) context.moveTo(crossX, crossZ);
      else context.lineTo(crossX, crossZ);
      entering = !entering;
    }
  }
}

async function paintContours(context, field, pace) {
  const columns = Math.ceil(WORLD.width / PATCH),
    rows = Math.ceil(WORLD.depth / PATCH),
    corners = [0, 0, 0, 0];
  let above = new Float32Array(columns + 1),
    below = new Float32Array(columns + 1);
  const sampleRow = (target, row) => {
    for (let column = 0; column <= columns; column++)
      target[column] = fieldHeight(field, WEST + column * PATCH, NORTH + row * PATCH);
  };
  sampleRow(below, 0);
  context.strokeStyle = "#b6beab65";
  context.lineWidth = 0.2;
  for (let row = 0; row < rows; row++) {
    [above, below] = [below, above];
    sampleRow(below, row + 1);
    context.beginPath();
    for (let column = 0; column < columns; column++) {
      corners[0] = above[column];
      corners[1] = above[column + 1];
      corners[2] = below[column + 1];
      corners[3] = below[column];
      traceContourCell(context, WEST + column * PATCH, NORTH + row * PATCH, corners);
    }
    context.stroke();
    await pace();
  }
}

function paintSurveyMarks(context) {
  context.strokeStyle = "#73827960";
  context.lineWidth = 0.12;
  context.beginPath();
  for (let x = -390; x < 400; x += 30)
    for (let z = -450; z < 460; z += 30) {
      context.moveTo(x - 0.7, z);
      context.lineTo(x + 0.7, z);
      context.moveTo(x, z - 0.7);
      context.lineTo(x, z + 0.7);
    }
  context.stroke();
}

function paintCourse(context, routes, random) {
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const camp of CAMPS) {
    context.save();
    context.translate(camp.x, camp.z);
    context.rotate(camp.heading);
    context.fillStyle = "#454b42";
    context.beginPath();
    context.ellipse(
      0,
      camp.id === "start" ? 9 : -3,
      camp.id === "start" ? 31 : 38,
      camp.id === "start" ? 23 : 33,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.strokeStyle = "#a4a38a65";
    context.lineWidth = 0.18;
    context.stroke();
    context.restore();
  }
  if (COTTAGE) {
    context.beginPath();
    context.moveTo(...COTTAGE.path[0]);
    context.quadraticCurveTo(...COTTAGE.path[1], ...COTTAGE.path[2]);
    for (const [color, width] of [
      ["#4a463c66", 2.6],
      ["#6b615266", 1.4],
    ]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.stroke();
    }
    context.save();
    context.translate(COTTAGE.parking.x, COTTAGE.parking.z);
    context.rotate(COTTAGE.parking.heading);
    context.fillStyle = "#4a463c80";
    context.beginPath();
    context.ellipse(0, 0, 4.6, 3.4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#6b615266";
    context.beginPath();
    context.ellipse(0, 0, 3.6, 2.5, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  for (const route of routes) {
    context.beginPath();
    route.samples.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)));
    if (route.closed) context.closePath();
    for (const [color, width] of [
      ["#3e423d", route.width + 3],
      ["#5e5649", route.width],
      [route.tint, route.width - 1.1],
      ["#675c4b", route.width * 0.4],
    ]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.stroke();
    }
    context.strokeStyle = "#242a2440";
    context.lineWidth = 0.17;
    for (const offset of [-1.2, 1.2]) {
      context.beginPath();
      route.samples.forEach(([x, z], i) => {
        const next = route.samples[Math.min(i + 1, route.samples.length - 1)];
        const angle = Math.atan2(next[1] - z, next[0] - x);
        const px = x - Math.sin(angle) * offset,
          pz = z + Math.cos(angle) * offset;
        if (i === 0) context.moveTo(px, pz);
        else context.lineTo(px, pz);
      });
      context.stroke();
    }
    for (let i = 13; i < route.samples.length - 1; i += 23 + Math.floor(random() * 12)) {
      const [x, z] = route.samples[i],
        next = route.samples[i + 1];
      context.fillStyle = "#292b2540";
      context.beginPath();
      context.ellipse(
        x + random() - 0.5,
        z,
        1 + random() * 2,
        0.4 + random(),
        Math.atan2(next[1] - z, next[0] - x),
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  }
}

function paintSights(context, landmarks) {
  for (const sight of landmarks) {
    const [mx, mz] = sight.marker;
    context.fillStyle = "#505247";
    context.beginPath();
    context.arc(mx, mz, MARKER_RADIUS, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#343e40";
    context.fillRect(sight.x - 10, sight.z - 8, 20, 16);
    context.strokeStyle = "#89968765";
    context.lineWidth = 0.16;
    context.strokeRect(sight.x - 10, sight.z - 8, 20, 16);
  }
}

async function paintSpeckles(context, random, pace) {
  for (let i = 0; i < SPECKLES; i++) {
    context.fillStyle = random() > 0.5 ? "#d8c29613" : "#080d101a";
    context.fillRect(
      random() * WORLD.width + WEST,
      random() * WORLD.depth + NORTH,
      random() * 0.3 + 0.05,
      random() * 0.2 + 0.05,
    );
    if (i % SPECKLES_PER_SLICE === 0) await pace();
  }
}

function paintLines(context) {
  context.save();
  context.translate(SPAWN.x, SPAWN.z);
  context.rotate(SPAWN.heading);
  context.fillStyle = "#615a4c";
  context.beginPath();
  context.ellipse(0, 0, 13, 12, 0, 0, Math.PI * 2);
  context.fill();
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 12; col++) {
      context.fillStyle = (row + col) % 2 ? "#d9d3bd" : "#31363a";
      context.fillRect(-5.4 + col * 0.9, -7.5 + row * 0.9, 0.9, 0.9);
    }
  context.strokeStyle = "#20262660";
  context.lineWidth = 0.25;
  for (const radius of [4.1, 5.3]) {
    context.beginPath();
    context.ellipse(0, 0, radius, radius * 0.8, -0.4, 0, 5.4);
    context.stroke();
  }
  context.restore();

  context.save();
  context.translate(FINISH_LINE.x, FINISH_LINE.z);
  context.rotate(FINISH_LINE.heading);
  context.fillStyle = "#615a4c";
  context.beginPath();
  context.arc(0, 0, 15, 0, Math.PI * 2);
  context.fill();
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 20; col++) {
      context.fillStyle = (row + col) % 2 ? "#e7e2d0" : "#293338";
      context.fillRect(-9 + col * 0.9, -0.9 + row * 0.9, 0.9, 0.9);
    }
  context.restore();
}

async function paintGround(canvas, field, routes, landmarks, pace) {
  const context = canvas.getContext("2d");
  const scale = canvas.width / WORLD.width;
  let seed = 41;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  context.fillStyle = "#282e33";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(scale, scale);
  await paintRelief(context, field, pace);
  await paintContours(context, field, pace);
  paintSurveyMarks(context);
  paintCourse(context, routes, random);
  await pace();
  paintSights(context, landmarks);
  await paintSpeckles(context, random, pace);
  paintLines(context);
}

const TILE_COLUMNS = MESH_COLUMNS / TILES,
  TILE_ROWS = MESH_ROWS / TILES;
const TILE_STRIDE = TILE_COLUMNS + 1,
  TILE_VERTICES = TILE_STRIDE * (TILE_ROWS + 1);
const NORMAL_SCALE = 127;

function tileIndex() {
  const index = new Uint16Array(TILE_COLUMNS * TILE_ROWS * 6);
  let offset = 0;
  for (let row = 0; row < TILE_ROWS; row++)
    for (let column = 0; column < TILE_COLUMNS; column++) {
      const corner = row * TILE_STRIDE + column;
      const below = corner + TILE_STRIDE;
      index.set([corner, below, corner + 1, below, below + 1, corner + 1], offset);
      offset += 6;
    }
  return new THREE.BufferAttribute(index, 1);
}

function tileGeometry(field, tileColumn, tileRow, index) {
  const positions = new Float32Array(TILE_VERTICES * 3),
    uvs = new Float32Array(TILE_VERTICES * 2),
    normals = new Int8Array(TILE_VERTICES * 3);
  for (let row = 0; row <= TILE_ROWS; row++)
    for (let column = 0; column <= TILE_COLUMNS; column++) {
      const fieldColumn = tileColumn * TILE_COLUMNS + column,
        fieldRow = tileRow * TILE_ROWS + row,
        sample = fieldRow * FIELD_STRIDE + fieldColumn,
        vertex = row * TILE_STRIDE + column;
      positions[vertex * 3] = (column - TILE_COLUMNS / 2) * SPACING_X;
      positions[vertex * 3 + 1] = field[sample];
      positions[vertex * 3 + 2] = (row - TILE_ROWS / 2) * SPACING_Z;
      uvs[vertex * 2] = fieldColumn / MESH_COLUMNS;
      uvs[vertex * 2 + 1] = 1 - fieldRow / MESH_ROWS;
      const west = Math.max(fieldColumn - 1, 0),
        east = Math.min(fieldColumn + 1, MESH_COLUMNS),
        north = Math.max(fieldRow - 1, 0),
        south = Math.min(fieldRow + 1, MESH_ROWS);
      const slopeX =
          (field[fieldRow * FIELD_STRIDE + east] - field[fieldRow * FIELD_STRIDE + west]) /
          ((east - west) * SPACING_X),
        slopeZ =
          (field[south * FIELD_STRIDE + fieldColumn] - field[north * FIELD_STRIDE + fieldColumn]) /
          ((south - north) * SPACING_Z);
      const shrink = NORMAL_SCALE / Math.hypot(slopeX, 1, slopeZ);
      normals[vertex * 3] = Math.round(-slopeX * shrink);
      normals[vertex * 3 + 1] = Math.round(shrink);
      normals[vertex * 3 + 2] = Math.round(-slopeZ * shrink);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  // Flat shading ignores these; the shadow normal bias on the receiving ground still needs them.
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3, true));
  geometry.computeBoundingSphere();
  return geometry;
}

// Tiles let camera and shadow frusta cull terrain instead of drawing 625k triangles per pass.
function makeTiles(material) {
  const mountain = new THREE.Group();
  mountain.name = "terrain";
  const tileWidth = WORLD.width / TILES,
    tileDepth = WORLD.depth / TILES;
  for (let row = 0; row < TILES; row++)
    for (let column = 0; column < TILES; column++) {
      const tile = new THREE.Mesh(undefined, material);
      tile.position.set(WEST + (column + 0.5) * tileWidth, 0, NORTH + (row + 0.5) * tileDepth);
      tile.updateMatrix();
      tile.matrixAutoUpdate = false;
      tile.receiveShadow = true;
      tile.castShadow = true;
      mountain.add(tile);
    }
  return mountain;
}

async function fillGround(canvas, texture, mountain, routes, landmarks) {
  const pace = createPacer();
  const field = await sampleHeightField(pace);
  await paintGround(canvas, field, routes, landmarks, pace);
  texture.needsUpdate = true;
  const index = tileIndex();
  for (let i = 0; i < mountain.children.length; i++) {
    mountain.children[i].geometry = tileGeometry(field, i % TILES, Math.floor(i / TILES), index);
    await pace();
  }
}

export function makeGround(scene, routes, landmarks) {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_WIDTH;
  canvas.height = Math.round((TEXTURE_WIDTH * WORLD.depth) / WORLD.width);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const mountain = makeTiles(new THREE.MeshLambertMaterial({ map: texture, flatShading: true }));
  scene.add(mountain);
  const valley = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshLambertMaterial({ color: "#252c32" }),
  );
  valley.rotation.x = -Math.PI / 2;
  valley.position.y = -4;
  scene.add(valley);
  const grid = new THREE.GridHelper(2400, 400, "#404b4d", "#404b4d");
  grid.position.y = -3.95;
  grid.material.transparent = true;
  grid.material.opacity = 0.3;
  scene.add(grid);
  const down = { x: -Math.sin(CAMERA_FACING), z: Math.cos(CAMERA_FACING) };
  groundLabel(scene, "FINISH", FINISH_LINE.x + down.x * 6, FINISH_LINE.z + down.z * 6, 16);
  return fillGround(canvas, texture, mountain, routes, landmarks);
}
