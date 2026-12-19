import * as THREE from "../../../vendor/three/three.module.min.js";
import { CAMPS, terrainHeight, roadAt } from "../../world/world.js";
import { buildSecretScenes } from "./secret-scenes.js";
import { LIGHT_PRESETS } from "../light-presets.js";

const CREAM = "#e7dfc5",
  DARK = "#28343a",
  TIMBER = "#9b8061";
const FESTOON_SAG = 1.2;
const FESTOON_LIGHT_STOPS = [0.3, 0.7];
const FESTOON_LIGHT_DROP = 0.6;

export function createAtmosphere(scene, batch, landmarks, lightPool) {
  const animated = [],
    obstacles = [],
    parkedCars = [];
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    puff: new THREE.IcosahedronGeometry(1, 0),
  };
  let elapsed = 0,
    lastReducedMotion;

  function frame(x, z, heading = 0, base = terrainHeight(x, z)) {
    const sin = Math.sin(heading),
      cos = Math.cos(heading);
    const point = (px, py, pz) =>
      new THREE.Vector3(
        x + px * cos - pz * sin,
        base + py,
        z + px * sin + pz * cos,
      );
    const add = (
      shape,
      color,
      px,
      py,
      pz,
      sx,
      sy,
      sz,
      rx = 0,
      ry = 0,
      rz = 0,
      kind = "solid",
    ) => {
      const position = point(px, py, pz);
      batch.absolute(
        shape,
        color,
        position.x,
        position.y,
        position.z,
        sx,
        sy,
        sz,
        rx,
        ry - heading,
        rz,
        kind,
      );
    };
    return { x, z, base, heading, point, add };
  }
  function at(camp, across, along, turn = 0) {
    return frame(
      camp.x + Math.cos(camp.heading) * across + Math.sin(camp.heading) * along,
      camp.z + Math.sin(camp.heading) * across - Math.cos(camp.heading) * along,
      camp.heading + turn,
      camp.elevation,
    );
  }
  function solid(site, radius, height) {
    const road = roadAt(site.x, site.z);
    if (road && road.distance < road.width / 2 + radius + 1) return;
    if (
      landmarks.some(
        (landmark) => Math.hypot(site.x - landmark.marker[0], site.z - landmark.marker[1]) < radius + 9,
      )
    )
      return;
    obstacles.push({ x: site.x, z: site.z, elevation: site.base, radius, height });
  }
  function sign(site, text, x, y, z, width = 5.5, accent = CREAM) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 112;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#253137";
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 6, 112);
    ctx.font = "600 40px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 58, 464);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
    sprite.position.copy(site.point(x, y, z));
    sprite.scale.set(width, (width * 112) / 512, 1);
    scene.add(sprite);
  }
  function planter(site, x, z, color = "#75866a") {
    site.add("box", "#636d68", x, 0.45, z, 1.6, 0.9, 1.4);
    site.add("rock", color, x, 1.3, z, 1, 1.1, 0.9);
    for (const dx of [-0.4, 0.25])
      site.add("rock", "#b9b592", x + dx, 1.9, z, 0.18, 0.16, 0.18);
  }
  function tyres(site, x, z, rows = 3) {
    for (let i = 0; i < rows; i++) {
      site.add("cylinder", "#20292e", x, 0.23 + i * 0.42, z, 0.62, 0.4, 0.62);
      site.add("cylinder", "#747d7a", x, 0.44 + i * 0.42, z, 0.3, 0.03, 0.3);
    }
  }
  function picnic(site) {
    site.add("box", TIMBER, 0, 1.2, 0, 3.8, 0.18, 1.6);
    for (const x of [-1.3, 1.3])
      site.add("box", "#63726e", x, 0.6, 0, 0.16, 1.15, 1.4);
    for (const z of [-1.4, 1.4]) {
      site.add("box", TIMBER, 0, 0.68, z, 3.8, 0.16, 0.65);
      for (const x of [-1.3, 1.3])
        site.add("box", "#63726e", x, 0.3, z, 0.16, 0.6, 0.55);
    }
    for (const x of [-0.8, 0.7])
      site.add("cylinder", CREAM, x, 1.4, 0.3, 0.14, 0.25, 0.14);
    site.add("box", "#c68867", 0, 1.32, -0.2, 0.7, 0.08, 0.5);
  }
  function flag(site, color, height = 5) {
    site.add("cylinder", "#a8b5a4", 0, height / 2, 0, 0.08, height, 0.08);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.1, 8, 1),
      new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }),
    );
    mesh.position.copy(site.point(1.2, height - 0.75, 0));
    mesh.rotation.y = -site.heading;
    scene.add(mesh);
    animated.push({
      object: mesh,
      tick(time) {
        const vertices = mesh.geometry.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
          const reach = (vertices.getX(i) + 1.2) / 2.4;
          vertices.setZ(
            i,
            Math.sin(time * 1.6 + reach * 4 + site.x) * reach * 0.24,
          );
        }
        vertices.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      },
    });
  }
  function steam(site, x, y, z) {
    const group = new THREE.Group();
    group.position.copy(site.point(x, y, z));
    const puffs = Array.from({ length: 6 }, () => {
      const puff = new THREE.Mesh(
        geometries.puff,
        new THREE.MeshBasicMaterial({
          color: "#c9d0bc",
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        }),
      );
      group.add(puff);
      return puff;
    });
    scene.add(group);
    animated.push({
      object: group,
      tick(time, still) {
        puffs.forEach((puff, i) => {
          const life = ((still ? 0 : time * 0.22) + i / 6) % 1;
          puff.position.set(life * 1.1, life * 4.5, Math.sin(life * 3) * 0.5);
          puff.scale.setScalar(0.25 + life * 0.65);
          puff.material.opacity = (1 - life) * 0.14;
        });
      },
    });
  }
  function rotor(site, x, y, z, color = "#9ab4aa", radius = 1.4) {
    const group = new THREE.Group();
    group.position.copy(site.point(x, y, z));
    const material = new THREE.MeshLambertMaterial({ color });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(geometries.box, material);
      blade.rotation.y = (i * Math.PI * 2) / 3;
      blade.position.set(
        (Math.sin(blade.rotation.y) * radius) / 2,
        0,
        (Math.cos(blade.rotation.y) * radius) / 2,
      );
      blade.scale.set(0.28, 0.12, radius);
      group.add(blade);
    }
    scene.add(group);
    animated.push({
      object: group,
      tick(time) {
        group.rotation.y = time * 0.8;
      },
    });
  }
  function beacon(site, x, y, z, color) {
    const material = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), material);
    mesh.position.copy(site.point(x, y, z));
    scene.add(mesh);
    const base = new THREE.Color(color);
    animated.push({
      object: mesh,
      tick(time) {
        material.color
          .copy(base)
          .multiplyScalar(0.72 + Math.sin(time * 1.5 + x) * 0.22);
      },
    });
  }
  function lights(from, to) {
    const samples = [];
    for (let i = 0; i <= 24; i++) {
      const progress = i / 24,
        sample = from.clone().lerp(to, progress);
      sample.y -= Math.sin(Math.PI * progress) * FESTOON_SAG;
      samples.push(sample);
      if (i % 2)
        batch.absolute(
          "dome",
          "#e5d5a0",
          sample.x,
          sample.y - 0.12,
          sample.z,
          0.16,
          0.25,
          0.16,
          Math.PI,
          0,
          0,
          "light",
        );
    }
    scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(samples),
        new THREE.LineBasicMaterial({ color: "#677469" }),
      ),
    );
    for (const sample of [from, to])
      batch.absolute("cylinder", "#7c8a80", sample.x, sample.y - 3.5, sample.z, 0.1, 7, 0.1);
    for (const progress of FESTOON_LIGHT_STOPS) {
      const position = from.clone().lerp(to, progress);
      position.y -= Math.sin(Math.PI * progress) * FESTOON_SAG + FESTOON_LIGHT_DROP;
      lightPool.register({ ...LIGHT_PRESETS.festoon, position });
    }
  }
  function stall(site, title, accent) {
    site.add("box", TIMBER, 0, 1.35, 0, 5.8, 2.6, 3.7);
    site.add("box", DARK, 0, 2.35, 1.9, 5, 1.8, 0.08);
    site.add("box", CREAM, 0, 1.45, 2.4, 6.1, 0.2, 1.1);
    for (const x of [-2.7, 2.7])
      site.add("box", "#a8b5a4", x, 2.5, 1.85, 0.14, 4.8, 0.14);
    for (let i = 0; i < 8; i++)
      site.add(
        "box",
        i % 2 ? CREAM : accent,
        (i - 3.5) * 0.82,
        4.2,
        0.8,
        0.84,
        0.18,
        5.3,
        0.08,
      );
    site.add("cylinder", "#73857f", -1.5, 3.4, -0.8, 0.3, 3.5, 0.3);
    for (const x of [-1.5, -0.8, 0.9, 1.5])
      site.add(
        "cylinder",
        x < 0 ? "#ddaa70" : CREAM,
        x,
        1.72,
        2.35,
        0.19,
        0.34,
        0.19,
      );
    site.add("box", "#708b87", 1.5, 1.9, 0.9, 1, 1.1, 0.8);
    sign(site, title, 0, 4.85, 1.5, 6.2, accent);
    lightPool.register({ ...LIGHT_PRESETS.stall, position: site.point(0, 3.4, 2.6) });
    steam(site, -1.5, 5.1, -0.8);
    solid(site, 3.4, 4.5);
  }
  function rallyCar(site, color, stripe, number, type = "coupe") {
    const length = type === "sedan" ? 5.7 : type === "hatch" ? 4.6 : 5.2;
    site.add("box", DARK, 0, 0.68, 0, 2.7, 0.6, length);
    site.add("box", color, 0, 1.15, 0, 2.8, 0.7, length);
    site.add("box", "#445d69", 0, 1.9, 0.3, 2.3, 1, type === "hatch" ? 2.7 : 2.4);
    site.add("box", color, 0, 2.44, 0.4, 2.4, 0.15, 2.05);
    for (const x of [-0.72, 0.72])
      site.add("box", stripe, x, 1.52, -length * 0.35, 0.38, 0.05, length * 0.28);
    site.add("box", stripe, 0, 2.54, 0.4, 0.5, 0.04, 2.05);
    for (const x of [-1.4, 1.4])
      for (const z of [-length * 0.31, length * 0.32]) {
        site.add(
          "cylinder",
          "#19242a",
          x,
          0.62,
          z,
          0.59,
          0.44,
          0.59,
          0,
          0,
          Math.PI / 2,
        );
        site.add(
          "cylinder",
          type === "sedan" ? "#c4a267" : "#bac1b0",
          x * 1.17,
          0.62,
          z,
          0.34,
          0.035,
          0.34,
          0,
          0,
          Math.PI / 2,
        );
        site.add("box", color, x * 0.88, 1.25, z, 0.6, 0.4, 1.35);
      }
    for (const x of [-0.9, 0.9]) {
      site.add(
        "box",
        CREAM,
        x,
        1.14,
        -length / 2 - 0.04,
        0.65,
        0.35,
        0.08,
        0,
        0,
        0,
        "light",
      );
      site.add(
        "box",
        "#bf6d59",
        x,
        1.14,
        length / 2 + 0.04,
        0.65,
        0.24,
        0.08,
        0,
        0,
        0,
        "light",
      );
      site.add("box", DARK, x, 1.9, length / 2 - 0.25, 0.13, 0.65, 0.2);
    }
    site.add(
      "box",
      type === "sedan" ? color : DARK,
      0,
      2.25,
      length / 2 - 0.25,
      3.1,
      0.14,
      0.55,
    );
    if (type === "sedan") site.add("box", DARK, 0, 1.68, -1.8, 0.95, 0.22, 0.65);
    else
      for (const x of [-0.55, 0, 0.55])
        site.add(
          "cylinder",
          "#e8d89b",
          x,
          1.15,
          -length / 2 - 0.17,
          0.24,
          0.16,
          0.24,
          Math.PI / 2,
          0,
          0,
          "light",
        );
    sign(site, number, 0, 2.55, 0.1, 0.75, stripe);
    solid(site, 2.6, 2.7);
    parkedCars.push({ x: site.x, z: site.z, type, number });
  }
  function service(site, accent) {
    for (const x of [-4.5, 4.5])
      for (const z of [-3.5, 3.5])
        site.add("box", "#adbbad", x, 2.5, z, 0.15, 5, 0.15);
    for (const side of [-1, 1])
      site.add(
        "box",
        side < 0 ? accent : CREAM,
        side * 2.35,
        5.25,
        0,
        4.9,
        0.16,
        8,
        0,
        0,
        side * -0.15,
      );
    site.add("box", "#697671", 0, 0.05, 0, 8.8, 0.1, 6.5);
    site.add("box", "#b77860", -3, 0.9, -2.5, 1.6, 1.8, 1);
    for (const y of [0.5, 0.9, 1.3])
      site.add("box", CREAM, -3, y, -1.95, 1.3, 0.07, 0.04);
    tyres(site, 3, -2);
    tyres(site, 3, 0);
    site.add("cylinder", "#bb8065", -3.3, 1, 1.3, 0.45, 1.8, 0.45);
    sign(site, "SERVICE", 0, 5.8, 3, 6, accent);
    rotor(site, 0, 5.6, 0, "#85958d", 0.7);
  }

  const start = CAMPS[0],
    finish = CAMPS[1];
  stall(at(start, 23, -17, Math.PI), "SUMMIT COFFEE", "#d5ab76");
  picnic(at(start, 23, -5, Math.PI / 2));
  service(at(start, -20, -21), "#778f99");
  rallyCar(at(start, -5, -24), "#e1ddc8", "#aa7064", "07");
  rallyCar(at(start, 3, -24), "#8ca187", "#e4d8b6", "12", "hatch");
  flag(at(start, -28, -9), "#d8b07b");
  flag(at(start, 15, -27), "#98c379");
  lights(at(start, -13, -16).point(0, 7, 0), at(start, 17, -19).point(0, 7, 0));

  stall(at(finish, -24, 0, -Math.PI / 2), "THE FINISH GRILL", "#c57b60");
  stall(at(finish, -24, 14, -Math.PI / 2), "COFFEE & WAFFLES", "#b9ad80");
  picnic(at(finish, -14, 8, Math.PI / 2));
  picnic(at(finish, -14, 20, Math.PI / 2));
  service(at(finish, 19, -24, Math.PI), "#859c90");
  const liveries = [
    ["#436f9f", "#d8bd75", "05", "sedan"],
    ["#e0dfce", "#72958a", "11", "coupe"],
    ["#ba705e", "#f0dbbc", "23", "hatch"],
    ["#bba37b", "#545f68", "46", "coupe"],
  ];
  liveries.forEach(([color, stripe, number, type], i) => {
    const site = at(finish, 24, -10 + i * 8, -Math.PI / 2);
    site.add("box", "#4c5853", 0, 0.025, 0, 4.8, 0.05, 7.7);
    for (const x of [-2.2, 2.2])
      site.add("box", "#bdbd9d", x, 0.065, 0, 0.11, 0.02, 7.3);
    site.add("box", "#bdbd9d", 0, 0.065, 3.6, 4.4, 0.02, 0.1);
    rallyCar(site, color, stripe, number, type);
  });
  sign(at(finish, 24, 25), "PARC FERMÉ", 0, 3.1, 0, 8, "#a8c5a0");
  for (const [x, z, color] of [
    [-33, -8, "#dd9477"],
    [-33, 24, "#cbb789"],
    [34, -12, "#85a8b9"],
    [34, 22, "#a1b993"],
  ])
    flag(at(finish, x, z), color, 6);
  lights(
    at(finish, -17, -10).point(0, 7, 0),
    at(finish, -17, 27).point(0, 7, 0),
  );
  lights(at(finish, 32, -17).point(0, 7, 0), at(finish, 32, 24).point(0, 7, 0));

  for (const sight of landmarks) {
    const site = frame(sight.x, sight.z),
      add = site.add;
    planter(site, -9.2, 7.2, sight.type === "salon" ? "#7f86b8" : "#728969");
    planter(site, 9.2, 7.2);
    const pennant = frame(sight.x + 9.3, sight.z - 6.5, 0, site.base);
    flag(pennant, sight.color, 4.2);
    if (sight.type === "bank") {
      for (const x of [-3.8, 3.8]) {
        add("box", "#586e70", x, 1.4, 7.2, 1.6, 2.5, 1);
        add("box", "#a1c69b", x, 1.85, 7.74, 1, 0.75, 0.05, 0, 0, 0, "light");
        beacon(site, x, 2.75, 7.2, sight.color);
      }
      sign(site, "EXCHANGE / 24H", 0, 4.6, 7, 5, sight.color);
      rotor(site, -3.7, 7.2, -2, "#8d9e94", 0.8);
    } else if (sight.type === "hub") {
      for (const x of [3, 5]) {
        for (const z of [6.6, 8])
          add("torus", "#89998f", x, 0.7, z, 0.6, 0.6, 0.6, 0, Math.PI / 2);
        add("box", "#a8bcac", x, 1.1, 7.3, 0.1, 0.1, 1.5);
        add("box", "#a8bcac", x, 1.2, 6.6, 0.1, 1.1, 0.1, 0.15);
        add("box", "#a8bcac", x, 1, 7.7, 0.1, 0.7, 0.1, -0.4);
        add("box", DARK, x, 1.5, 7.7, 0.4, 0.1, 0.45);
        add("box", DARK, x, 1.7, 6.6, 0.8, 0.1, 0.1);
      }
      for (const x of [-3.6, 0.4]) {
        add("cylinder", "#636d68", x, 0.55, 9.3, 0.09, 0.9, 0.09);
        add("cylinder", CREAM, x, 1.02, 9.3, 0.8, 0.08, 0.8);
        for (const dx of [-1.1, 1.1])
          add("box", "#6f7c78", x + dx, 0.6, 9.3, 0.55, 0.9, 0.55);
      }
      sign(site, "MEET / CONNECT", 0, 5.2, 4.8, 5.6, sight.color);
      for (const x of [-6, 6]) beacon(site, x, 2.4, 9.8, sight.color);
      rotor(site, 3.2, 14.9, -3, "#aab8b6", 0.9);
    } else if (sight.type === "accelerator") {
      add("box", TIMBER, -4, 0.4, 8.2, 6, 0.5, 3);
      add("box", DARK, -4, 2.1, 8, 4.2, 2.6, 0.2);
      sign(site, "DEMO NIGHT", -4, 3.9, 8.1, 4.3, sight.color);
      for (const x of [-6.6, -1.4]) beacon(site, x, 1.1, 9.3, sight.color);
      rotor(site, -3, 6.9, -2.5, "#b2c2ae", 0.8);
    } else if (sight.type === "tower") {
      for (const x of [-7, -3.5, 0]) {
        add("box", "#8a9b8e", x, 0.7, 7.8, 0.16, 1.4, 0.16);
        add("box", "#3b6378", x, 1.6, 7.8, 3, 0.14, 2.8, -0.32);
        for (const dx of [-0.8, 0, 0.8])
          add("box", "#91aab3", x + dx, 1.75, 7.8, 0.035, 0.035, 2.7, -0.32);
      }
      rotor(site, 0, 16.8, 0, "#dfe6e4", 1.7);
      beacon(site, 0, 18.9, 0, "#98c379");
      sign(site, "SIGNAL / ONLINE", 0, 3.5, 6.5, 4.6, sight.color);
    } else if (sight.type === "arcade") {
      for (let i = 0; i < 4; i++)
        beacon(site, (i - 1.5) * 2.6, 3.2, 5.1, i % 2 ? "#e5c07b" : "#98c379");
      add("box", "#788b90", 7.2, 1.8, 5.5, 1.8, 3.4, 1.6);
      add("box", "#c092a3", 7.2, 2.15, 6.34, 1.3, 1.9, 0.04, 0, 0, 0, "light");
      sign(site, "INSERT COIN", 0, 4.9, 7, 5, sight.color);
      rotor(site, -4.4, 6.8, -2.4, "#9b8ea3", 0.9);
    } else if (sight.type === "showroom") {
      sign(site, "AURUS / SALON", 0, 8.4, -6.6, 7, "#d9c07a");
      sign(site, "BY APPOINTMENT", 6.2, 1.9, 8.2, 3.6, "#d9c07a");
      for (const x of [-3.4, 3.4]) beacon(site, x, 2.3, 6.9, "#f1dc9a");
      for (const x of [-8, 8]) beacon(site, x, 7.4, 9.4, "#d9c07a");
      add("box", "#3b3f47", 6.2, 0.7, 8.2, 2.4, 1.2, 0.9);
    } else if (sight.type === "web3") {
      sign(site, "ADS / ON-CHAIN", 8.6, 7.6, -0.5, 4.6, sight.color);
      sign(site, "NODE 07 / SYNCED", -5.6, 3.3, 7.4, 4.2, sight.color);
      beacon(site, 0, 12.4, 0, "#f0d58a");
      for (const [x, z] of [
        [-8, -6],
        [-9.5, 3],
        [7, -7.5],
      ]) {
        add("cylinder", "#4b4360", x, 3, z, 0.11, 6, 0.11);
        add("box", "#3a2f4f", x, 5.6, z, 0.9, 0.6, 0.3);
        beacon(site, x, 6.3, z, sight.color);
      }
    } else if (sight.type === "salon") {
      const terrace = frame(sight.x + 3.2, sight.z + 8.7, 0, site.base);
      terrace.add("cylinder", "#aebba6", 0, 1.8, 0, 0.08, 3.6, 0.08);
      terrace.add("cone", "#e3e5ea", 0, 3.7, 0, 2.5, 0.8, 2.5, 0, Math.PI / 4);
      terrace.add("cylinder", "#e3e5ea", 0, 1.05, 0, 1.1, 0.14, 1.1);
      for (const x of [-1.7, 1.7])
        terrace.add("box", "#8a93b0", x, 0.55, 0, 0.75, 1.1, 0.75);
      sign(site, "THE BEAUTY LAB", 0, 4.9, 7.2, 5.3, sight.color);
      beacon(site, -5.8, 4.6, 4.9, "#a8a2e0");
    } else if (sight.type === "depot") {
      for (let i = 0; i < 3; i++) {
        add("box", TIMBER, 9.5, 0.12 + i * 0.8, -3, 2.6, 0.18, 2.6);
        add(
          "box",
          i % 2 ? "#7e9a98" : "#b8a183",
          9.5,
          0.55 + i * 0.8,
          -3,
          2.1,
          0.65,
          2.1,
        );
      }
      add("box", "#c4a16b", 8, 0.8, 5.5, 1.7, 1.4, 2.2);
      for (const x of [7.1, 8.9])
        for (const z of [4.9, 6.2])
          add("cylinder", DARK, x, 0.4, z, 0.4, 0.2, 0.4, 0, 0, Math.PI / 2);
      for (const x of [7.4, 8.6])
        add("box", "#778981", x, 1.8, 4.3, 0.13, 3.5, 0.13);
      for (const x of [7.4, 8.6])
        add("box", "#a5b5a9", x, 0.15, 3.6, 0.18, 0.18, 2);
      beacon(site, 8, 1.7, 5.5, "#e2b66e");
      sign(site, "DISPATCH / 24H", -2, 5.2, 8, 6, sight.color);
    }
  }

  buildSecretScenes({
    scene,
    batch,
    geometries,
    animated,
    frame,
    solid,
    sign,
    beacon,
    steam,
    rotor,
    lightPool,
    palette: { TIMBER, DARK },
  });

  return {
    obstacles,
    parkedCars,
    update(dt, reducedMotion, car) {
      if (!reducedMotion) elapsed += dt;
      const timeChanged =
        (dt > 0 && !reducedMotion) || reducedMotion !== lastReducedMotion;
      for (const animation of animated) {
        const position = animation.object.position;
        const wasActive = animation.active;
        const active = (car.x - position.x) ** 2 + (car.z - position.z) ** 2 < 165 ** 2;
        animation.active = active;
        animation.object.visible = active;
        if (active && (timeChanged || !wasActive))
          animation.tick?.(reducedMotion ? 0 : elapsed, reducedMotion);
      }
      lastReducedMotion = reducedMotion;
    },
  };
}
