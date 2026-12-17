const BOXES = [
  [0, 0.86, 0, 2.05, 0.92, 4.05],
  [0, 1.66, 0.25, 1.78, 0.68, 1.9],
  [-0.98, 0.34, -1.5, 0.3, 0.68, 0.8],
  [0.98, 0.34, -1.5, 0.3, 0.68, 0.8],
  [-0.98, 0.34, 1.5, 0.3, 0.68, 0.8],
  [0.98, 0.34, 1.5, 0.3, 0.68, 0.8],
];
const GHOST_COLOR = "#e7e2d0";
const TOP_SHADE = 1;
const SIDE_SHADE = 0.62;
const END_SHADE = 0.8;
const RENDER_ORDER = 3;

function shadeFor(normalX, normalY) {
  if (normalY > 0.5) return TOP_SHADE;
  return Math.abs(normalX) > 0.5 ? SIDE_SHADE : END_SHADE;
}

function buildGeometry(THREE) {
  const positions = [],
    colors = [];
  const tint = new THREE.Color(GHOST_COLOR);
  for (const [x, y, z, width, height, depth] of BOXES) {
    const box = new THREE.BoxGeometry(width, height, depth).translate(x, y, z).toNonIndexed();
    const position = box.getAttribute("position"),
      normal = box.getAttribute("normal");
    for (let i = 0; i < position.count; i++) {
      const shade = shadeFor(normal.getX(i), normal.getY(i));
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    box.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createGhostCar(THREE) {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(buildGeometry(THREE), material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = RENDER_ORDER;
  mesh.rotation.order = "YXZ";
  mesh.visible = false;
  return mesh;
}
