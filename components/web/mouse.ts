import {
  CatmullRomCurve3, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3,
} from "three";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function buildMouse() {
  const mouse = new Group();
  const ivory = new MeshStandardMaterial({ color: 0xcac8c1, roughness: 0.58, envMapIntensity: 0.52, side: DoubleSide });
  const rubber = new MeshStandardMaterial({ color: 0x151416, roughness: 0.62, side: DoubleSide });
  const amber = new MeshStandardMaterial({ color: 0x925010, metalness: 0.48, roughness: 0.25 });

  // Cross sections from the buttons to the palm, in half-width, height and depth.
  const profile = new CatmullRomCurve3([
    [0, 1.27, -6], [2.1, 1.43, -5.8], [2.87, 1.67, -5.22], [3.06, 2.08, -4.1],
    [3.02, 2.68, -2.4], [2.95, 3.19, -0.8], [2.97, 3.55, 0.25], [3.05, 3.84, 1.56],
    [3.15, 3.76, 2.88], [3, 3.42, 4], [2.43, 2.78, 5.12], [1.45, 2.05, 5.78], [0, 1.1, 6.1],
  ].map(([width, height, z]) => new Vector3(width, height, z)));
  const section = new Vector3();
  function shell(angle: number, t: number, point: Vector3, lift = 0) {
    const { x: width, y: height, z } = profile.getPoint(t, section);
    const cosine = Math.cos(angle);
    const y = cosine < 0 ? 0.44 * (1 - (-cosine) ** 0.45) : 0.44 + 0.56 * cosine ** 0.64;
    const rounding = MathUtils.smootherstep(t, 0.88, 1);
    const rise = MathUtils.lerp(height * y, 0.84, rounding);
    const depth = MathUtils.lerp(z, 6.1 - 0.16 * width ** 2, rounding);
    point.set((width + lift) * Math.sin(angle), rise + lift * cosine + 0.04, depth);
  }
  const body = new ParametricGeometry((u, v, p) => shell(Math.PI * (1 - 2 * u), v, p), 72, 96);
  const colors = [];
  const positions = body.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    // Occlusion under the shell and along the thumb rest.
    const shade = 0.36 + 0.64 * MathUtils.smoothstep(positions.getY(i), 0, 2.65);
    colors.push(shade, shade, shade);
  }
  body.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const palm = ivory.clone();
  palm.vertexColors = true;
  mouse.add(new Mesh(body, palm));

  // Two independent click panels with a cutout around the scroll wheel.
  for (const side of [-1, 1]) {
    const panel = (lift: number, inset: number) => new ParametricGeometry((u, v, p) => {
      const t = 0.055 + v * (0.44 - inset);
      const width = profile.getPoint(t, section).x;
      const gap = 0.53 * (1 - MathUtils.smootherstep(t, 0.321, 0.343)) + inset * 8;
      const angle = Math.asin(Math.min(0.85, gap / width));
      const across = side < 0 ? u : 1 - u;
      shell(side * MathUtils.lerp(angle, 1.22 - inset * 4, across), t, p, lift);
    }, 28, 56);
    mouse.add(new Mesh(panel(0.026, 0), rubber), new Mesh(panel(0.051, 0.003), ivory));
  }

  const slot = new Mesh(new RoundedBoxGeometry(1.12, 0.38, 2.58, 4, 0.18), rubber);
  slot.position.set(0, 2.17, -3.41);
  slot.rotation.x = -0.34;
  mouse.add(slot);
  const tread = new CylinderGeometry(1.03, 1.03, 0.72, 192);
  const vertices = tread.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getZ(i);
    const ridge = 1 + 0.018 * Math.cos(48 * Math.atan2(x, z));
    vertices.setXYZ(i, x * ridge, vertices.getY(i), z * ridge);
  }
  tread.computeVertexNormals();
  for (const [geometry, material] of [
    [tread, rubber], [new CylinderGeometry(0.95, 0.95, 0.84, 56), amber],
    [new CylinderGeometry(0.86, 0.86, 0.85, 56), rubber],
  ] as const) {
    const wheel = new Mesh(geometry, material);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 1.78, -3.46);
    mouse.add(wheel);
  }

  for (const z of [-1.55, 0.43]) {
    const recess = new Mesh(new RoundedBoxGeometry(0.22, 0.61, 1.87, 3, 0.1), rubber);
    recess.position.set(-2.94, 1.57 + z * 0.12, z);
    recess.rotation.x = -0.12;
    const button = new Mesh(new RoundedBoxGeometry(0.34, 0.55, 1.79, 4, 0.16), amber);
    button.position.set(-2.96, 1.57 + z * 0.12, z);
    button.rotation.x = -0.12;
    mouse.add(recess, button);
  }
  mouse.position.set(15, 0, 19.5);
  mouse.rotation.y = 0.52;
  return mouse;
}
