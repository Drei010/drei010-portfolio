import {
  CanvasTexture, CircleGeometry, Group, InstancedMesh, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, PointLight, Scene, SRGBColorSpace, TextureLoader, WebGLRenderer,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildKeyboard } from "./keyboard";
import { buildMouse } from "./mouse";

function surface(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Centimetres, with the desk surface at y = 0 and the monitor facing +Z.
function buildDesktop() {
  const body = new Group();
  const metal = (color: number, roughness = 0.42, metalness = 0.65) =>
    new MeshStandardMaterial({ color, roughness, metalness });
  const silver = metal(0xc2c9d1);
  const graphite = metal(0x343842);
  const black = metal(0x101219, 0.35, 0.25);
  const orange = new MeshBasicMaterial({ color: 0xff7329, toneMapped: false });
  const led = new MeshBasicMaterial({ color: 0xc0ecff, toneMapped: false });
  function box(x: number, y: number, z: number, w: number, h: number, depth: number, r: number, material: Material) {
    const mesh = new Mesh(new RoundedBoxGeometry(w, h, depth, 3, r), material);
    mesh.position.set(x, y, z);
    body.add(mesh);
    return mesh;
  }

  const shade = surface(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "#0009");
    gradient.addColorStop(0.54, "#0003");
    gradient.addColorStop(1, "#0000");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
  const shadow = new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
  function contact(x: number, z: number, w: number, depth: number) {
    const plane = new Mesh(new PlaneGeometry(w, depth), shadow);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, 0, z);
    body.add(plane);
  }

  // Machined stand, inset panel and a fine silver lip around the glass.
  contact(-9, 0, 39, 29);
  box(-9, 0.45, -1, 23, 0.9, 17, 0.44, silver);
  box(-9, 9, -4.6, 6.7, 17, 2.4, 0.6, silver).rotation.x = 0.1;
  box(-9, 27.7, -1.8, 45, 26, 3.2, 1.5, graphite);
  box(-9, 28.1, 0, 61.6, 35.9, 1.6, 0.75, silver);
  box(-9, 28.1, 0.62, 61.35, 35.65, 0.61, 0.3, black);
  box(-9, 10.7, 0.93, 60.9, 0.62, 0.1, 0.05, graphite);
  box(19.45, 10.68, 1, 0.58, 0.12, 0.08, 0.04, led);
  const display = new MeshBasicMaterial({ toneMapped: false });
  const screen = new Mesh(new PlaneGeometry(60, 33.75), display);
  screen.position.set(-9, 28.45, 0.95);
  body.add(screen);

  // Perforated front panel and recessed I/O on the tower.
  contact(32, -6, 27, 48);
  box(32, 0.6, -7, 13, 1.2, 26, 0.5, black);
  box(32, 19.1, -7, 16, 36.8, 30, 1, graphite);
  box(32, 19.1, 8, 15.75, 36.4, 0.7, 0.35, black);
  const grille = surface(320, 760, (ctx) => {
    ctx.fillStyle = "#383d45";
    ctx.fillRect(0, 0, 320, 760);
    ctx.fillStyle = "#080a10";
    for (let y = 5; y < 760; y += 10) {
      for (let x = 5; x < 320; x += 10) {
        ctx.beginPath();
        ctx.arc(x, y, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  const vents = new Mesh(new PlaneGeometry(13.8, 30.3), new MeshBasicMaterial({ map: grille }));
  vents.position.set(32, 17.35, 8.37);
  body.add(vents);
  box(32, 34.75, 8.19, 15.2, 3.6, 0.47, 0.22, graphite);
  for (const [radius, material] of [[0.92, silver], [0.76, black], [0.35, led]] as const) {
    const button = new Mesh(new CircleGeometry(radius, 32), material);
    button.position.set(37, 34.8, 8.55 - radius * 0.1);
    body.add(button);
  }
  for (const x of [27, 30]) {
    box(x, 34.8, 8.45, 2.1, 0.88, 0.08, 0.04, black);
    box(x, 34.94, 8.5, 1.55, 0.19, 0.05, 0.025, silver);
  }
  box(32, 2, 8.39, 4, 0.15, 0.08, 0.04, orange);
  box(39.92, 19, -6.6, 0.24, 34.2, 26.2, 0.12, graphite);

  const { keyboard, ink, glow } = buildKeyboard();
  body.add(keyboard);
  contact(-10, 20, 48, 21);
  contact(15, 19.5, 13, 16);
  body.add(buildMouse());

  return { body, display, grille, shade, ink, glow };
}

export async function createDesktop(canvas: HTMLCanvasElement, images: string[], signal: AbortSignal) {
  const loader = new TextureLoader();
  const textures = await Promise.all(images.map((url) => loader.loadAsync(url)));
  signal.throwIfAborted();
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  const { body, display, grille, shade, ink, glow } = buildDesktop();
  const scene = new Scene();
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose();
  scene.environment = environment.texture;
  scene.environmentRotation.y = -0.7;
  const key = new PointLight(0xfff1de, 12000);
  key.position.set(-35, 85, 75);
  scene.add(body, key);
  for (const texture of textures) {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    renderer.initTexture(texture);
  }

  const camera = new PerspectiveCamera(26, 1.45, 5, 250);
  let last = -1;
  function draw(position: number) {
    const width = Math.min(1728, Math.round(canvas.clientWidth * Math.max(1.75, devicePixelRatio)));
    if (!width || (last === position && width === canvas.width)) return;
    if (width !== canvas.width) renderer.setSize(width, Math.round(width / camera.aspect), false);
    last = position;
    const turn = MathUtils.smootherstep(position, 0, 1);
    const slide = MathUtils.smootherstep(position, 1, 2);
    const angle = 0.36 - 0.27 * turn - 0.22 * slide;
    const distance = 132 + 3 * turn + 8 * Math.sin(Math.PI * slide);
    camera.position.set(Math.sin(angle) * distance, 91 - 49 * turn, Math.cos(angle) * distance + 3);
    camera.lookAt(4 - 3 * turn, 21 - 2 * turn, 6 - 3 * turn);
    display.map = textures[Math.max(0, Math.round(position) - 1)];
    renderer.render(scene, camera);
  }

  function dispose() {
    const materials = new Set<Material>();
    body.traverse((part) => {
      if (part instanceof InstancedMesh) part.dispose();
      if (part instanceof Mesh) {
        part.geometry.dispose();
        materials.add(part.material);
      }
    });
    materials.forEach((material) => material.dispose());
    for (const texture of [...textures, grille, shade, ink, glow]) texture.dispose();
    environment.dispose();
    renderer.dispose();
  }
  return { draw, dispose };
}
