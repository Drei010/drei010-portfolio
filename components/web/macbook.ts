import {
  CanvasTexture, Mesh, MeshBasicMaterial, PerspectiveCamera, PMREMGenerator,
  ReinhardToneMapping, Scene, SRGBColorSpace, Texture, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { Project } from "@/lib/types";
import { renderSize, smallScreen } from "./showcase-rendering";

type Preview = {
  src?: string;
  progress: number;
  requested?: boolean;
  texture?: Texture;
};

async function loadThumbnail(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();

  // Rasterize SVGs at display resolution and keep wide screenshots uncropped.
  const surface = document.createElement("canvas");
  surface.width = smallScreen() ? 960 : 1280;
  surface.height = surface.width * 5 / 8;
  const ctx = surface.getContext("2d")!;
  ctx.fillStyle = "#101114";
  ctx.fillRect(0, 0, surface.width, surface.height);
  const scale = Math.min(surface.width / image.naturalWidth, surface.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, (surface.width - width) / 2, (surface.height - height) / 2, width, height);

  const texture = new CanvasTexture(surface);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  return texture;
}

export async function createMacBook(canvas: HTMLCanvasElement, projects: Project[], signal: AbortSignal) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [model, textures] = await Promise.all([
    loader.loadAsync("/models/macbook-air-m4.glb"),
    Promise.all(projects.map(({ thumbnail }) => loadThumbnail(thumbnail))),
  ]);
  signal.throwIfAborted();

  const hinge = model.scene.getObjectByName("Hinge");
  const screen = model.scene.getObjectByName("Display")?.getObjectByProperty("isMesh", true);
  if (!hinge || !(screen instanceof Mesh) || !(screen.material instanceof MeshBasicMaterial)) {
    throw new Error("Missing MacBook hinge or display");
  }
  const display = screen.material;
  display.toneMapped = false;
  const wallpaper = display.map;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = ReinhardToneMapping;
  const scene = new Scene();
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const lighting = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose();
  scene.environment = lighting.texture;
  scene.environmentRotation.y = 0.8;
  scene.add(model.scene);
  textures.forEach((texture) => renderer.initTexture(texture));

  // Match the Blender orbit's 56 mm lens, target and radius, in metres.
  const camera = new PerspectiveCamera(35.64, 1, 0.1, 2);
  const pose = { orbit: 0, lid: 0, project: 0, reduced: false };
  const previews: Preview[] = projects.map(({ scrollPreview }) => ({ src: scrollPreview, progress: 0 }));

  // Keep the cover on screen until a taller-than-display capture has loaded.
  function loadPreview(preview: Preview) {
    if (!preview.src || preview.requested) return;
    preview.requested = true;
    const image = new Image();
    image.onload = () => {
      const visible = image.naturalWidth * 5 / 8 / image.naturalHeight;
      if (signal.aborted || visible >= 1) return;
      const texture = new Texture(image);
      texture.colorSpace = SRGBColorSpace;
      texture.flipY = false;
      texture.repeat.y = visible;
      texture.needsUpdate = true;
      preview.texture = texture;
      draw();
    };
    image.src = preview.src;
  }

  let lastOrbit = -1;
  let lastLid = -1;
  const draw = () => {
    const { orbit, lid, project, reduced } = pose;
    const preview = previews[project];
    const cover = textures[project];
    const visible = lid > 0;
    if (visible && !reduced) loadPreview(preview);
    // Avoid swapping a visible cover for a late capture while the lid is moving.
    const keepCover = lid < 1 && display.map === cover;
    const page = visible && !reduced && !keepCover ? preview.texture : undefined;
    const map = visible ? page ?? cover : wallpaper;
    const offset = page ? preview.progress * (1 - page.repeat.y) : 0;
    if (orbit === lastOrbit && lid === lastLid && display.map === map && (!page || page.offset.y === offset)) return;
    if (page) page.offset.y = offset;
    lastOrbit = orbit;
    lastLid = lid;
    display.map = map;
    // The exported lid leans back by 0.0095 radians in its upright pose.
    hinge.rotation.x = (Math.PI / 2 - 0.0095) * (1 - lid);
    const angle = (Math.PI + 0.5) * (1 - orbit);
    camera.position.set(Math.sin(angle) * 0.7634, 0.226, Math.cos(angle) * 0.7634 - 0.038);
    camera.lookAt(0, 0.053 + 0.05 * orbit, -0.038);
    renderer.render(scene, camera);
    canvas.dataset.orbit = String(orbit);
    canvas.dataset.lid = String(lid);
    canvas.dataset.thumbnailVisible = String(map !== wallpaper);
    canvas.dataset.previewProgress = page ? String(preview.progress) : "";
  };

  function resize() {
    const size = renderSize(canvas.getBoundingClientRect().width, 1440, 1.5);
    if (!size || (canvas.width === size && canvas.height === size)) return;
    renderer.setSize(size, size, false);
    lastOrbit = -1;
    draw();
  }

  function dispose() {
    model.scene.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose();
        node.material.dispose();
      }
    });
    wallpaper?.dispose();
    textures.forEach((texture) => texture.dispose());
    previews.forEach(({ texture }) => texture?.dispose());
    lighting.dispose();
    renderer.dispose();
  }

  return { pose, previews, draw, resize, dispose };
}
