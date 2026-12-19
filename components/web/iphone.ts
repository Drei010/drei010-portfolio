import {
  CircleGeometry, ExtrudeGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, PerspectiveCamera, PMREMGenerator, PointLight, Scene, Shape, ShapeGeometry,
  SphereGeometry, SRGBColorSpace, TextureLoader, WebGLRenderer, type Material,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

function roundedRectangle(width: number, height: number, r: number) {
  const x = width / 2 - r, y = height / 2 - r;
  const outline = new Shape();
  outline.absarc(x, y, r, 0, Math.PI / 2);
  outline.absarc(-x, y, r, Math.PI / 2, Math.PI);
  outline.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
  outline.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  outline.closePath();
  return outline;
}

// Dimensions in millimetres. The front glass faces +Z.
function buildPhone() {
  const body = new Group();
  const metal = (color: number, roughness: number, metalness: number) =>
    new MeshStandardMaterial({ color, roughness, metalness });
  const orange = metal(0xff6f24, 0.44, 0.66);
  const polished = metal(0xff8840, 0.29, 0.85);
  const glass = metal(0x121317, 0.25, 0.8);
  const rim = metal(0x3b3b41, 0.29, 0.78);
  function part(w: number, h: number, r: number, thickness: number, bevel: number,
                surface: Material, x: number, y: number, z: number) {
    const depth = thickness - 2 * bevel;
    const shape = roundedRectangle(w - bevel * 2, h - bevel * 2, r - bevel);
    const geometry = new ExtrudeGeometry(shape, {
      depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 10,
    });
    geometry.translate(0, 0, -depth / 2);
    const mesh = new Mesh(geometry, surface);
    mesh.position.set(x, y, z);
    body.add(mesh);
    return mesh;
  }

  part(78, 163.4, 14.1, 8.75, 1.15, orange, 0, 0, 0);
  part(76, 161.4, 13.3, 0.68, 0.3, glass, 0, 0, 4.12);
  part(69.2, 108, 10.2, 0.24, 0.11, metal(0xff7f44, 0.47, 0.35), 0, -23, -4.36);
  part(71, 43.6, 11.4, 4.2, 1.95, orange, 0, 56.1, -4.35);

  // The mark sits in the centre of the inset rear glass.
  const mark = new Shape();
  mark.moveTo(0, 4);
  mark.bezierCurveTo(-4, 6, -7, 4, -7, 0);
  mark.bezierCurveTo(-7, -4, -4, -9, -2, -8);
  mark.quadraticCurveTo(0, -7, 2, -8);
  mark.bezierCurveTo(4, -9, 6, -6, 7, -3.5);
  mark.bezierCurveTo(4, -2, 4, 1.5, 6.4, 3);
  mark.bezierCurveTo(4.5, 5.5, 2.6, 5.1, 0, 4);
  const leaf = new Shape();
  leaf.moveTo(0, 5);
  leaf.bezierCurveTo(0, 7, 1.6, 9, 3.8, 9);
  leaf.bezierCurveTo(3.8, 7, 2.3, 5, 0, 5);
  const logo = new Mesh(new ShapeGeometry([mark, leaf]), metal(0xd75c20, 0.2, 0.54));
  logo.rotation.y = Math.PI;
  logo.position.set(0, -23, -4.51);
  body.add(logo);

  const lens = metal(0x242948, 0.17, 0.77);
  const aperture = new MeshBasicMaterial({ color: 0x05060b });
  const glint = metal(0x495a8c, 0.22, 0.48);
  function disc(x: number, y: number, z: number, radius: number, material: Material) {
    const mesh = new Mesh(new CircleGeometry(radius, 48), material);
    mesh.rotation.y = Math.PI;
    mesh.position.set(x, y, z);
    body.add(mesh);
  }
  for (const [x, y] of [[23.6, 66.3], [23.6, 45.9], [5.8, 56.1]]) {
    part(19.3, 19.3, 9.65, 3.6, 0.72, orange, x, y, -7.48);
    part(18.3, 18.3, 9.15, 1, 0.3, polished, x, y, -9.06);
    part(17.5, 17.5, 8.75, 0.5, 0.16, rim, x, y, -9.49);
    disc(x, y, -9.8, 8.25, glass);
    disc(x, y, -9.84, 5.7, rim);
    disc(x, y, -9.88, 5.5, aperture);
    const optics = new Mesh(new SphereGeometry(1, 40, 24), lens);
    optics.scale.set(4.55, 4.55, 0.42);
    optics.position.set(x, y, -9.9);
    body.add(optics);
    disc(x, y, -10.28, 2.65, aperture);
    disc(x - 1.15, y + 1.25, -10.34, 0.67, glint);
    disc(x + 1.3, y - 1, -10.34, 0.35, glint);
  }
  disc(-24.5, 67.5, -6.5, 4.3, polished);
  disc(-24.5, 67.5, -6.55, 3.8, new MeshBasicMaterial({ color: 0xffefd4, toneMapped: false }));
  disc(-24.5, 67.5, -6.6, 2.9, new MeshBasicMaterial({ color: 0xffdfa6, toneMapped: false }));
  disc(-24.5, 56.5, -6.5, 0.94, rim);
  disc(-24.5, 45.6, -6.5, 4.75, rim);
  disc(-24.5, 45.6, -6.55, 4.35, glass);

  for (const [edge, y, length] of [[-1, 46, 8], [-1, 27, 13], [-1, 10, 13], [1, 20, 20], [1, -42, 17]]) {
    const button = part(3.4, length, 1.7, 1, 0.32, y < 0 ? rim : polished, edge * 39, y, 0);
    button.rotation.y = Math.PI / 2;
  }

  const height = 158.4;
  const width = height * 1320 / 2868;
  const display = new ShapeGeometry(roundedRectangle(width, height, 11.8), 18);
  const uv = display.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / height + 0.5);
  }
  const screen = new MeshBasicMaterial({ toneMapped: false });
  const panel = new Mesh(display, screen);
  panel.position.z = 4.5;
  body.add(panel);
  part(20.8, 5.9, 2.95, 0.22, 0.07, aperture, 0, 73.6, 4.67);
  return { body, screen };
}

export async function createIPhone(canvas: HTMLCanvasElement, images: string[], signal: AbortSignal) {
  const loader = new TextureLoader();
  const textures = await Promise.all(images.map((src) => loader.loadAsync(src)));
  signal.throwIfAborted();
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  const { body, screen } = buildPhone();
  const scene = new Scene();
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const light = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose();
  scene.environment = light.texture;
  scene.environmentRotation.y = -0.45;
  scene.environmentIntensity = 0.56;
  const softbox = new PointLight(0xfff9f3, 18500);
  softbox.position.set(90, 100, 110);
  scene.add(body, softbox);
  for (const texture of textures) {
    texture.colorSpace = SRGBColorSpace;
    renderer.initTexture(texture);
  }

  const camera = new PerspectiveCamera(29, 1, 20, 600);
  camera.position.z = 367;
  let last = -1;
  function draw(position: number) {
    const size = Math.min(1600, Math.round(canvas.clientHeight * Math.max(devicePixelRatio, 1.75)));
    if (!size || (last === position && size === canvas.height)) return;
    if (size !== canvas.height) renderer.setSize(size, size, false);
    last = position;
    // One scroll interval turns the phone. Following intervals advance the app.
    const turn = MathUtils.smootherstep(position, 0, 1);
    const page = Math.max(0, position - 1);
    // Never leave two screenshots superimposed when scrolling stops mid-transition.
    screen.map = textures[Math.round(page)];
    body.rotation.set(
      -0.13 * (1 - turn),
      -2.8 * (1 - turn) - 0.19 * Math.cos(page * Math.PI) * turn,
      0.15 * (1 - turn) + 0.018 * Math.sin(page * Math.PI), "ZXY"
    );
    body.position.y = -4 * Math.sin(turn * Math.PI);
    renderer.render(scene, camera);
  }

  function dispose() {
    body.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose();
        node.material.dispose();
      }
    });
    textures.forEach((texture) => texture.dispose());
    light.dispose();
    renderer.dispose();
  }
  return { draw, dispose };
}
