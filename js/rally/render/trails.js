import * as THREE from "../../vendor/three/three.module.min.js";
import { SPAWN, driveHeightAt, terrainGradient } from "../world/world.js";

const DUST_TEXTURE_SIZE = 32;
const DUST_CENTER = DUST_TEXTURE_SIZE / 2;

export function makeTrails(scene) {
  const capacity = 800;
  const geometry = new THREE.PlaneGeometry(0.24, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: "#20262a",
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  dummy.scale.set(0, 0, 0);
  dummy.updateMatrix();
  for (let i = 0; i < capacity; i++) mesh.setMatrixAt(i, dummy.matrix);
  scene.add(mesh);
  const dustCapacity = 100;
  const positions = new Float32Array(dustCapacity * 3);
  const colors = new Float32Array(dustCapacity * 3);
  const particles = Array.from({ length: dustCapacity }, () => ({ life: 0, vx: 0, vz: 0 }));
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
  );
  dustGeometry.setAttribute(
    "color",
    new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage),
  );
  const dustCanvas = document.createElement("canvas");
  dustCanvas.width = DUST_TEXTURE_SIZE;
  dustCanvas.height = DUST_TEXTURE_SIZE;
  const dustContext = dustCanvas.getContext("2d");
  const dustGradient = dustContext.createRadialGradient(DUST_CENTER, DUST_CENTER, 0, DUST_CENTER, DUST_CENTER, DUST_CENTER);
  dustGradient.addColorStop(0, "rgba(255,255,255,.35)");
  dustGradient.addColorStop(1, "rgba(255,255,255,0)");
  dustContext.fillStyle = dustGradient;
  dustContext.fillRect(0, 0, DUST_TEXTURE_SIZE, DUST_TEXTURE_SIZE);
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({
      size: 1.5,
      map: new THREE.CanvasTexture(dustCanvas),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      vertexColors: true,
    }),
  );
  dust.frustumCulled = false;
  scene.add(dust);
  let cursor = 0,
    dustCursor = 0,
    lastX = SPAWN.x,
    lastZ = SPAWN.z;
  return (car, dt, active) => {
    const distance = Math.hypot(car.x - lastX, car.z - lastZ);
    // The lower bound spaces tyre marks; the upper bound prevents trails across teleports.
    if (
      active &&
      car.grounded &&
      !car.inWater &&
      car.speed > 3 &&
      distance > 0.28 &&
      distance < 3
    ) {
      const sin = Math.sin(car.heading),
        cos = Math.cos(car.heading);
      if (car.drift || car.slip > 1.3) {
        for (const side of [-1, 1]) {
          const x = car.x - sin * 1.4 + cos * side,
            z = car.z + cos * 1.4 + sin * side;
          const direction = Math.atan2(car.vx, car.vz),
            slope = terrainGradient(x, z, driveHeightAt);
          dummy.position.set(x, driveHeightAt(x, z) + 0.13, z);
          dummy.rotation.set(
            Math.atan(-slope.x * Math.sin(direction) - slope.z * Math.cos(direction)),
            direction,
            Math.atan(slope.x * Math.cos(direction) - slope.z * Math.sin(direction)),
            "YXZ",
          );
          dummy.scale.set(1, 1, Math.min(distance + 0.2, 1.5));
          dummy.updateMatrix();
          mesh.setMatrixAt(cursor++ % capacity, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (car.speed > 6) {
        const i = dustCursor++ % dustCapacity;
        particles[i] = {
          life: 1,
          vx: -car.vx * 0.08 + (Math.random() - 0.5) * 2,
          vz: -car.vz * 0.08 + (Math.random() - 0.5) * 2,
        };
        positions[i * 3] = car.x - sin * 2;
        positions[i * 3 + 1] = car.y + 0.55;
        positions[i * 3 + 2] = car.z + cos * 2;
      }
      lastX = car.x;
      lastZ = car.z;
    } else if (distance >= 3 || !active) {
      lastX = car.x;
      lastZ = car.z;
    }
    if (
      active &&
      car.grounded &&
      !car.inWater &&
      car.wheelspin > 0 &&
      Math.random() < car.wheelspin * dt * 40
    ) {
      const sin = Math.sin(car.heading),
        cos = Math.cos(car.heading),
        side = Math.random() < 0.5 ? -1 : 1;
      const i = dustCursor++ % dustCapacity;
      particles[i] = {
        life: 1,
        vx: -sin * 4 + (Math.random() - 0.5) * 2,
        vz: cos * 4 + (Math.random() - 0.5) * 2,
      };
      positions[i * 3] = car.x - sin * 1.4 + cos * side;
      positions[i * 3 + 1] = car.y + 0.3;
      positions[i * 3 + 2] = car.z + cos * 1.4 + sin * side;
    }
    particles.forEach((particle, i) => {
      particle.life = Math.max(0, particle.life - dt * 0.7);
      positions[i * 3] += particle.vx * dt;
      positions[i * 3 + 1] += dt * 0.45;
      positions[i * 3 + 2] += particle.vz * dt;
      colors[i * 3] = 0.43 * particle.life;
      colors[i * 3 + 1] = 0.4 * particle.life;
      colors[i * 3 + 2] = 0.33 * particle.life;
    });
    dustGeometry.attributes.position.needsUpdate = true;
    dustGeometry.attributes.color.needsUpdate = true;
  };
}
