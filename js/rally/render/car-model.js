import * as THREE from "../../vendor/three/three.module.min.js";
import { PALETTE } from "./palette.js";

const LAMPS = [
  { on: "#fff1c3", off: "#5f5c50" },
  { on: "#e87566", off: "#4a2a26" },
  { on: "#fff0bd", off: "#5f5c50" },
];
const HEADLIGHT = { intensity: 30, distance: 24, angle: 0.47, penumbra: 0.75, decay: 1.1 };

export function makeCar(scene) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const materials = new Map();
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  const material = (color, glow = false) => {
    const key = `${color}:${glow}`;
    if (!materials.has(key))
      materials.set(
        key,
        glow
          ? new THREE.MeshBasicMaterial({ color })
          : new THREE.MeshLambertMaterial({ color }),
      );
    return materials.get(key);
  };
  const box = (color, x, y, z, w, h, d, parent = body, glow = false) => {
    const mesh = new THREE.Mesh(boxGeometry, material(color, glow));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  };
  box("#20262c", 0, 0.55, 0, 2, 0.35, 4.05);
  box(PALETTE.cream, 0, 0.98, 0, 2.05, 0.68, 4.05);
  for (const x of [-1, 1])
    for (const z of [-1.5, 1.5]) box(PALETTE.cream, x, 0.9, z, 0.42, 0.55, 1.14);
  box("#b7bbae", 0, 1.27, -1.23, 1.97, 0.1, 1.6);
  const windshield = box("#304f5e", 0, 1.54, -0.56, 1.74, 0.67, 0.12);
  windshield.rotation.x = -0.55;
  const rearGlass = box("#304b57", 0, 1.54, 1.05, 1.74, 0.65, 0.12);
  rearGlass.rotation.x = 0.45;
  box("#34535f", 0, 1.55, 0.26, 1.77, 0.6, 1.33);
  box(PALETTE.cream, 0, 1.93, 0.22, 1.82, 0.15, 1.36);
  for (const x of [-0.91, 0.91]) {
    box(PALETTE.cream, x, 1.58, 0.35, 0.075, 0.65, 0.09);
    box("#e9e2ca", x, 1.09, 0.22, 0.07, 0.58, 1.05);
    box("#333d44", x * 1.23, 1.4, -0.42, 0.27, 0.18, 0.34);
  }
  for (const [x, color, width] of [
    [-0.59, "#d56755", 0.22],
    [-0.3, "#c89960", 0.16],
    [-0.08, "#4c5557", 0.11],
  ]) {
    box(color, x, 1.334, -1.25, width, 0.015, 1.54);
    box(color, x, 2.014, 0.22, width, 0.012, 1.36);
    box(color, x, 1.334, 1.67, width, 0.015, 0.66);
  }
  for (const x of [-0.7, 0.7]) box("#333c42", x, 1.5, 1.73, 0.12, 0.6, 0.16);
  box(PALETTE.cream, 0, 1.83, 1.82, 2.4, 0.15, 0.5);
  box("#d87760", 0, 1.84, 2.06, 2.4, 0.15, 0.05);
  box("#313a40", 0, 0.68, -2.09, 2.27, 0.28, 0.25);
  box("#242c30", 0, 1.05, -2.05, 1.1, 0.3, 0.04);
  const lamps = new Set();
  const lampColors = LAMPS.map(({ on, off }) => ({
    material: material(on, true),
    on: new THREE.Color(on),
    off: new THREE.Color(off),
  }));
  const lamp = (mesh) => {
    lamps.add(mesh);
    return mesh;
  };
  for (const x of [-0.83, 0.83]) {
    lamp(box(LAMPS[0].on, x, 1.06, -2.08, 0.4, 0.23, 0.06, body, true));
    lamp(box(LAMPS[1].on, x, 1.08, 2.05, 0.44, 0.2, 0.05, body, true));
  }
  const spotGeometry = new THREE.CylinderGeometry(0.16, 0.18, 0.12, 8);
  for (const x of [-0.56, -0.19, 0.19, 0.56]) {
    const spot = new THREE.Mesh(spotGeometry, material(LAMPS[2].on, true));
    spot.rotation.x = Math.PI / 2;
    spot.position.set(x, 0.83, -2.24);
    body.add(lamp(spot));
  }
  const numberCanvas = document.createElement("canvas");
  numberCanvas.width = 64;
  numberCanvas.height = 64;
  const numberContext = numberCanvas.getContext("2d");
  numberContext.fillStyle = "#e2dfcd";
  numberContext.fillRect(0, 0, 64, 64);
  numberContext.fillStyle = "#303840";
  numberContext.font = "bold 42px monospace";
  numberContext.textAlign = "center";
  numberContext.fillText("04", 32, 48);
  const number = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.8),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(numberCanvas) }),
  );
  number.rotation.x = -Math.PI / 2;
  number.position.set(0.46, 2.016, 0.2);
  body.add(number);
  const wheels = [];
  for (const x of [-1.12, 1.12])
    for (const z of [-1.43, 1.44]) {
      const steering = new THREE.Group();
      steering.position.set(x, 0.57, z);
      group.add(steering);
      const wheel = new THREE.Group();
      steering.add(wheel);
      const tyre = new THREE.Mesh(
        new THREE.CylinderGeometry(0.51, 0.51, 0.38, 10),
        material("#1b2025"),
      );
      tyre.rotation.z = Math.PI / 2;
      wheel.add(tyre);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.31, 0.31, 0.4, 8),
        material("#c4c6b9"),
      );
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      wheels.push({ wheel, steering, front: z < 0 });
      box("#282e2f", x, 0.55, z + 0.6, 0.4, 0.55, 0.08, group);
    }
  const beamCanvas = document.createElement("canvas");
  beamCanvas.width = 128;
  beamCanvas.height = 256;
  const beamContext = beamCanvas.getContext("2d");
  const gradient = beamContext.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, "rgba(255,236,177,0)");
  gradient.addColorStop(0.5, "rgba(255,236,177,.055)");
  gradient.addColorStop(1, "rgba(255,244,204,.2)");
  beamContext.fillStyle = gradient;
  beamContext.beginPath();
  beamContext.moveTo(0, 0);
  beamContext.lineTo(128, 0);
  beamContext.lineTo(69, 256);
  beamContext.lineTo(59, 256);
  beamContext.closePath();
  beamContext.fill();
  const beamMaterial = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(beamCanvas),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beams = [];
  for (const x of [-0.8, 0.8]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 15), beamMaterial);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(x, 0.07, -9.8);
    group.add(beam);
    beams.push(beam);
  }
  const headlight = {
    light: new THREE.SpotLight(
      "#ffedb5",
      HEADLIGHT.intensity,
      HEADLIGHT.distance,
      HEADLIGHT.angle,
      HEADLIGHT.penumbra,
      HEADLIGHT.decay,
    ),
    intensity: HEADLIGHT.intensity,
    position: new THREE.Vector3(0, 1.2, -2),
    target: new THREE.Vector3(0, 0, -13),
  };
  // Outside the hideable car group: hiding a light would recompile every lit shader.
  scene.add(headlight.light, headlight.light.target);
  const panels = new THREE.MeshLambertMaterial();
  for (const parent of [body, group]) {
    const parts = parent.children.filter(
      (child) => child.isMesh && child.geometry === boxGeometry && !lamps.has(child),
    );
    const mesh = new THREE.InstancedMesh(boxGeometry, panels, parts.length);
    parts.forEach((part, index) => {
      part.updateMatrix();
      mesh.setMatrixAt(index, part.matrix);
      mesh.setColorAt(index, part.material.color);
      parent.remove(part);
    });
    mesh.matrixAutoUpdate = false;
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
  scene.add(group);
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const shadowContext = shadowCanvas.getContext("2d"),
    shade = shadowContext.createRadialGradient(32, 32, 6, 32, 32, 31);
  shade.addColorStop(0, "#000000b0");
  shade.addColorStop(1, "#00000000");
  shadowContext.fillStyle = shade;
  shadowContext.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 6),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const setLamps = (on) => {
    for (const lampColor of lampColors) lampColor.material.color.copy(on ? lampColor.on : lampColor.off);
  };
  return { group, body, wheels, beams, headlight, setLamps, shadow };
}
