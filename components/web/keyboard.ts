import {
  CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { smallScreen } from "./showcase-rendering";

// Widths and gaps in key units. Each row starts at the left edge of the case.
const layout: (string | number | [string, number])[][] = [
  ["Esc", 0.95, "F1", "F2", "F3", "F4", 0.45, "F5", "F6", "F7", "F8", 0.45, "F9", "F10", "F11", "F12"],
  ["`~", "1!", "2@", "3#", "4$", "5%", "6^", "7&", "8*", "9(", "0)", "-_", "=+", ["← Back", 2], 0.25, "Delete"],
  [["Tab", 1.5], ..."QWERTYUIOP", "[{", "]}", [String.raw`\|`, 1.5], 0.25, "PgUp"],
  [["CapsLock", 1.75], ..."ASDFGHJKL", ";:", "'\"", ["Enter ↵", 2.25], 0.25, "PgDn"],
  [["⇧ Shift", 2.25], ..."ZXCVBNM", ",<", ".>", "/?", ["⇧ Shift", 1.75], 0.25, "↑", "End"],
  [["Ctrl", 1.25], ["Win", 1.25], ["Alt", 1.25], ["────", 6.25], ["Fn", 1.25], ["Ctrl", 1.25], 0.75, "←", "↓", "→"],
];

const colors = [0x262a37, 0xb13635, 0x8d3631, 0x612b27, 0x42282a, 0x222229];
const lights = ["#ffc654", "#fb5863", "#ff367b", "#d451ff", "#6785ff", "#3879ff", "#ce46fc", "#ff518c", "#ff9254"];

function keyColors(label: string, top: boolean, row: number, x: number) {
  if (label === "Esc") return { cap: 0xffb932, ink: "#231811" };
  if (top) return { cap: colors[0], ink: "#ffdf9e" };
  return { cap: colors[row], ink: lights[Math.round((x + 16) / 4)] };
}

function keyLegend(index: number, label: string, width: number, top: boolean, x: number, z: number) {
  const col = index % 16;
  const line = Math.floor(index / 16);
  const face = new PlaneGeometry(Math.min(width * 0.78, label.length > 3 ? 3.1 : 1.6), 0.78);
  const uv = face.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (col + uv.getX(i)) / 16, 1 - (line + 1 - uv.getY(i)) / 8);
  }
  face.rotateX(top ? -Math.PI / 2 : -0.158);
  face.translate(x, top ? 2.01 : 1.55, top ? z : z + 0.846);
  return face;
}

export function buildKeyboard() {
  const keyboard = new Group();
  const casing = new MeshStandardMaterial({ color: 0x202329, roughness: 0.46, metalness: 0.38 });
  const rim = new MeshStandardMaterial({ color: 0xcfc5b7, roughness: 0.32, metalness: 0.76 });
  const shell = new Mesh(new RoundedBoxGeometry(34, 1.52, 13.8, 4, 0.38), casing);
  const lip = new Mesh(new RoundedBoxGeometry(33.85, 0.16, 13.65, 2, 0.08), rim);
  lip.position.y = 0.51;
  keyboard.add(shell, lip);

  const cap = new RoundedBoxGeometry(1, 1.18, 1.87, smallScreen() ? 1 : 3, 0.115);
  const vertices = cap.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const scale = 1 - 0.17 * (vertices.getY(i) + 0.59);
    vertices.setX(i, vertices.getX(i) * scale);
    vertices.setZ(i, vertices.getZ(i) * scale);
  }
  cap.computeVertexNormals();
  const keys = new InstancedMesh(cap, new MeshStandardMaterial({ roughness: 0.72 }), layout.flat().length);
  const matrix = new Matrix4();

  // One atlas for the top function labels and all the illuminated front legends.
  const atlas = document.createElement("canvas");
  atlas.width = 2048;
  atlas.height = 512;
  const text = atlas.getContext("2d")!;
  text.textAlign = "center";
  text.textBaseline = "middle";
  const legends: PlaneGeometry[] = [];
  text.font = "bold 42px Arial";
  let index = 0;
  layout.forEach((row, r) => {
    let offset = 0;
    for (const item of row) {
      if (typeof item === "number") { offset += item; continue; }
      const [label, units] = typeof item === "string" ? [item, 1] : item;
      const x = (offset + units / 2 - 8.125) * 2;
      const z = r === 0 ? -5.46 : 2 * r - 4.8;
      const width = units * 2 - 0.12;
      const top = r === 0 || (r < 5 && offset >= 15.25);
      keys.setMatrixAt(index, matrix.makeScale(width, 1, 1).setPosition(x, 1.4, z));
      const color = keyColors(label, top, r, x);
      keys.setColorAt(index, new Color(color.cap));
      text.fillStyle = color.ink;
      text.fillText(label, index % 16 * 128 + 64, Math.floor(index / 16) * 64 + 32, 120);
      legends.push(keyLegend(index, label, width, top, x, z));
      offset += units;
      index++;
    }
  });
  keys.count = index;
  const ink = new CanvasTexture(atlas);
  ink.colorSpace = SRGBColorSpace;
  const labels = new Mesh(mergeGeometries(legends), new MeshBasicMaterial({
    map: ink, toneMapped: false, transparent: true, depthWrite: false,
  }));
  keyboard.add(keys, labels);

  const strip = document.createElement("canvas");
  strip.width = 512;
  strip.height = 192;
  const ctx = strip.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 512, 40);
  lights.forEach((color, i) => gradient.addColorStop(i / (lights.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.globalAlpha = 0.66;
  ctx.fillRect(0, 37, 512, 155);
  for (const start of [61, 202, 343]) ctx.fillRect(start, 0, 125, 30);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 6;
  ctx.shadowColor = "#ffb9e6";
  for (const y of [29, 65, 96, 127, 158]) {
    if (y === 29) {
      for (const start of [61, 202, 343]) ctx.fillRect(start, y, 125, 1);
    } else ctx.fillRect(0, y, 475, 1);
  }
  ctx.shadowBlur = 0;
  ctx.clearRect(394, 161, 24, 31);
  ctx.clearRect(444, 131, 9, 30);
  ctx.clearRect(475, 37, 10, 124);
  ctx.fillStyle = "#bdefff";
  ctx.fillRect(42, 5, 3, 23);
  const glow = new CanvasTexture(strip);
  glow.colorSpace = SRGBColorSpace;
  const backlight = new Mesh(new PlaneGeometry(32.25, 12.45), new MeshBasicMaterial({
    map: glow, toneMapped: false, transparent: true,
  }));
  backlight.rotation.x = -Math.PI / 2;
  backlight.position.y = 0.81;
  keyboard.add(backlight);
  for (const [radius, height, material] of [[1.06, 1.26, rim], [0.87, 1.29, casing]] as const) {
    const dial = new Mesh(new CylinderGeometry(radius, radius, height, 48), material);
    dial.position.set(15, 1.4, -5.42);
    keyboard.add(dial);
  }
  keyboard.rotation.x = 0.095;
  keyboard.position.set(-10, 1.43, 20);
  return { keyboard, ink, glow };
}
