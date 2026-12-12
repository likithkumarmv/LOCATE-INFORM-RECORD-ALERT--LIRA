/** The land seen from the air at dusk: village plots, the family's plot, and threads of light out to each heir. */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Node } from "./family";
import { createNature, type Daytime, type Field } from "./nature";

/** Colours that stand clear of green fields: water, sunflower, poppy, cream. */
const tones = { ok: 0x2fc8ff, warn: 0xffc21a, bad: 0xff3d24, plain: 0xfff1cc };

/** Camera stops of the scroll story: azimuth, elevation, distance, look height, sideways shift (negative puts the land on the right). */
const stops = [
  { az: 0.15, el: 0.34, dist: 33, ty: 2.6, sx: -0.22 },
  { az: 0.75, el: 1.05, dist: 29, ty: 0.4, sx: 0.19 },
  { az: 1.65, el: 0.52, dist: 29, ty: 2.2, sx: -0.14 },
  { az: 2.55, el: 0.72, dist: 31, ty: 1.4, sx: 0.19 },
  { az: 3.3, el: 0.24, dist: 42, ty: 5.5, sx: 0 },
];

export interface Scene {
  setNodes: (nodes: Node[]) => void;
  setSelected: (id: string) => void;
  /** Colours the family's plot: shares of the parcel, each with its colour. */
  setParcel: (parts: { share: number; colour: number }[]) => void;
  setDaytime: (name: Daytime) => void;
  dispose: () => void;
}

/** A small seeded generator, so the village looks the same on every visit. */
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function canvasTexture(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement("canvas");
  sheet.width = width; sheet.height = height;
  draw(sheet.getContext("2d")!);
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const threadShader = {
  vertexShader: `attribute float aT; attribute float aSeed; varying float vT; varying float vSeed;
    void main() { vT = aT; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime, uSpeed, uGrow, uBroken, uAlpha; uniform vec3 uColor; varying float vT; varying float vSeed;
    void main() {
      if (vT > uGrow) discard;
      if (uBroken > 0.5 && fract(vT * 9.0) > 0.45) discard;
      float run = fract(vT * 1.4 - uTime * uSpeed + vSeed);
      float pulse = smoothstep(0.86, 1.0, run);
      float ends = smoothstep(0.0, 0.08, vT) * 0.8 + 0.2;
      gl_FragColor = vec4(uColor * (1.05 + pulse * 2.0), min(1.0, (0.62 + pulse * 0.38) * ends * uAlpha));
    }`,
};

export function createScene(host: HTMLElement, options: {
  /** Story position 0..4 while the page scrolls; without it the person turns the land by hand. */
  progress?: { current: number };
  /** Called every frame with each person's place on screen, so HTML labels can follow. */
  place: (id: string, x: number, y: number, visible: boolean) => void;
  daytime?: Daytime;
}): Scene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.prepend(renderer.domElement);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const random = seeded(11);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x2f3a34, 40, 100);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 220);

  const hemi = new THREE.HemisphereLight(0x9fc0d8, 0x2b2410, 2.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffab63, 2.6);
  sun.position.set(-20, 9, -14);
  scene.add(sun);
  const glow = new THREE.PointLight(0xff9a3d, 34, 24, 1.8);
  glow.position.set(0, 3.2, 0);
  scene.add(glow);

  // Ploughed furrows, shared by every plot.
  const furrows = canvasTexture(64, 64, pen => {
    pen.fillStyle = "#fff"; pen.fillRect(0, 0, 64, 64);
    pen.fillStyle = "#8a8a8a";
    for (let y = 2; y < 64; y += 8) pen.fillRect(0, y, 64, 3);
  });
  furrows.wrapS = furrows.wrapT = THREE.RepeatWrapping;
  furrows.repeat.set(2, 2);

  const soils = [0x4f8a3a, 0x6aa343, 0x3d7a46, 0xc9a227, 0x8a5a34, 0x6e4a2e, 0x9a8a46];
  const skins = soils.map(colour => new THREE.MeshStandardMaterial({ color: colour, map: furrows, roughness: 0.95 }));
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const bunds: number[] = [];
  const outline = (x: number, z: number, w: number, d: number, y: number, into: number[]) => {
    const corners = [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]] as const;
    corners.forEach((a, index) => { const b = corners[(index + 1) % 4]!; into.push(a[0], y, a[1], b[0], y, b[1]); });
  };
  const fields: Field[] = [];
  const split = (x: number, z: number, w: number, d: number) => {
    if (Math.max(w, d) > 7.5 || (Math.max(w, d) > 5 && random() > 0.55)) {
      const at = 0.35 + random() * 0.3;
      if (w > d) { split(x - w / 2 + w * at / 2, z, w * at, d); split(x + w / 2 - w * (1 - at) / 2, z, w * (1 - at), d); }
      else { split(x, z - d / 2 + d * at / 2, w, d * at); split(x, z + d / 2 - d * (1 - at) / 2, w, d * (1 - at)); }
      return;
    }
    if (Math.abs(x) < 3 + w / 2 && Math.abs(z) < 3 + d / 2) return;
    const height = 0.16 + random() * 0.34;
    const kind = Math.floor(random() * skins.length);
    const plot = new THREE.Mesh(unit, skins[kind]!);
    plot.scale.set(w - 0.28, height, d - 0.28);
    plot.position.set(x, height / 2, z);
    scene.add(plot);
    // Crops stand only on the green and mustard fields.
    fields.push({ mesh: plot, top: height, green: kind < 4 && Math.hypot(x, z) < 30 });
    outline(x, z, w - 0.28, d - 0.28, height + 0.01, bunds);
  };
  split(0, 0, 76, 76);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x24381f, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const lines = (points: number[], colour: number, opacity: number) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    const line = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity }));
    scene.add(line);
    return line;
  };
  lines(bunds, 0xe8e2a8, 0.2);

  // The family's own plot, with its survey line and boundary stones.
  const home = new THREE.Mesh(unit, new THREE.MeshStandardMaterial({ color: 0xb98a3a, map: furrows, roughness: 0.8, emissive: 0x4a3a08, emissiveIntensity: 0.3 }));
  home.scale.set(5.6, 0.7, 5.6);
  home.position.y = 0.35;
  scene.add(home);
  const survey: number[] = [];
  outline(0, 0, 5.75, 5.75, 0.73, survey);
  outline(0, 0, 6.5, 6.5, 0.2, survey);
  const boundary = lines(survey, 0xf4e285, 1);
  const stone = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 1.1 });
  for (const x of [-2.87, 2.87]) for (const z of [-2.87, 2.87]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 8), stone);
    post.position.set(x, 0.98, z);
    scene.add(post);
  }
  const house = new THREE.Group();
  const wall = new THREE.Mesh(unit, new THREE.MeshStandardMaterial({ color: 0xe8d9c0, roughness: 0.9 }));
  wall.scale.set(1.3, 0.75, 1);
  wall.position.y = 0.375;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.6, 4), new THREE.MeshStandardMaterial({ color: 0xa3432b, roughness: 0.8 }));
  roof.position.y = 1.05; roof.rotation.y = Math.PI / 4; roof.scale.z = 0.8;
  const door = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  door.scale.set(0.24, 0.4, 0.02);
  door.position.set(0, 0.2, 0.51);
  house.add(wall, roof, door);
  house.position.set(-1.1, 0.7, -1.1);
  scene.add(house);

  // Fireflies and dust in the evening air.
  const dust = new Float32Array(700 * 3);
  for (let index = 0; index < 700; index++) dust.set([(random() - 0.5) * 60, random() * 16, (random() - 0.5) * 60], index * 3);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0xe4ff9a, size: 0.11, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(motes);

  // People: a beacon where each one stands and a sheaf of threads from the land.
  interface Person { id: string; group: THREE.Group; gem: THREE.Mesh; halo: THREE.Mesh; top: THREE.Vector3; thread: THREE.ShaderMaterial; calling: boolean; base: number }
  let people: Person[] = [];
  let selected = "";
  const grown = new Map<string, number>();
  const release = (root: THREE.Object3D) => root.traverse(part => {
    const mesh = part as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material | undefined)?.dispose();
  });
  const clear = () => {
    for (const person of people) { scene.remove(person.group); release(person.group); }
    people = [];
  };
  const setNodes = (nodes: Node[]) => {
    clear();
    const tops = new Map<string, THREE.Vector3>();
    nodes.forEach((node, index) => {
      const angle = 0.55 + index * Math.PI * 2 / Math.max(nodes.length, 1);
      const reach = node.via ? 13 : nodes.length > 7 && index % 2 ? 12 : 9.2;
      const foot = new THREE.Vector3(Math.cos(angle) * reach, 0, Math.sin(angle) * reach);
      const top = foot.clone().setY(node.via ? 2.5 : 3.1);
      tops.set(node.token, top);
      const colour = new THREE.Color(tones[node.tone]);
      const group = new THREE.Group();
      const solid = () => new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(1.35) });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, top.y, 6), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.55 }));
      pillar.position.copy(foot).setY(top.y / 2);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.46), solid());
      gem.position.copy(top);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.028, 8, 48), solid());
      halo.position.copy(foot).setY(0.62);
      halo.rotation.x = Math.PI / 2;

      const from = (node.via && tops.get(node.via)) || new THREE.Vector3(0, 0.8, 0);
      const jitter = seeded(101 + index * 977); // same threads every time the picture is rebuilt
      const spread = node.via ? 0.2 : 4.4;
      const strands = 46, steps = 46;
      const points: number[] = [], along: number[] = [], seeds: number[] = [];
      for (let strand = 0; strand < strands; strand++) {
        const start = from.clone().add(new THREE.Vector3((jitter() - 0.5) * spread, 0, (jitter() - 0.5) * spread));
        const middle = start.clone().lerp(top, 0.5).add(new THREE.Vector3((jitter() - 0.5) * 2.6, 3.2 + jitter() * 2.8, (jitter() - 0.5) * 2.6));
        const path = new THREE.QuadraticBezierCurve3(start, middle, top).getPoints(steps);
        const seed = jitter();
        for (let step = 0; step < steps; step++) for (const at of [step, step + 1]) {
          const point = path[at]!;
          points.push(point.x, point.y, point.z); along.push(at / steps); seeds.push(seed);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      geometry.setAttribute("aT", new THREE.Float32BufferAttribute(along, 1));
      geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
      const thread = new THREE.ShaderMaterial({
        ...threadShader, transparent: true, depthWrite: false,
        uniforms: {
          uTime: { value: 0 }, uColor: { value: colour }, uGrow: { value: grown.get(node.id) ?? 0 },
          uSpeed: { value: node.calling ? 1.1 : node.tone === "ok" ? 0.32 : node.tone === "plain" ? 0.12 : 0.22 },
          uBroken: { value: node.tone === "bad" ? 1 : 0 }, uAlpha: { value: node.tone === "plain" ? 0.55 : 0.9 },
        },
      });
      group.add(pillar, gem, halo, new THREE.LineSegments(geometry, thread));
      scene.add(group);
      people.push({ id: node.id, group, gem, halo, top, thread, calling: Boolean(node.calling), base: node.tone === "plain" ? 0.55 : 0.9 });
    });
  };

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.78, 0.55, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const nature = createNature({ scene, renderer, hemi, sun, bloom, motes: motes.material as THREE.PointsMaterial, fields, random, first: options.daytime ?? "dusk", cloudy: Boolean(options.progress) });
  const ray = new THREE.Raycaster();
  const aim = (event: PointerEvent) => {
    const box = host.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX - box.left) / box.width * 2 - 1, -(event.clientY - box.top) / box.height * 2 + 1), camera);
    return ray;
  };

  let width = 1, height = 1;
  const resize = () => {
    width = host.clientWidth || 1; height = host.clientHeight || 1;
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    camera.aspect = width / height;
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  resize();

  // Pointer: a little parallax everywhere, and drag to turn the land.
  const pointer = { x: 0, y: 0 };
  const turn = { az: 0, el: 0, held: false, x: 0, y: 0 };
  const canvas = renderer.domElement;
  const move = (event: PointerEvent) => {
    const box = host.getBoundingClientRect();
    pointer.x = (event.clientX - box.left) / box.width - 0.5;
    pointer.y = (event.clientY - box.top) / box.height - 0.5;
    // Over the land itself (not over words or buttons), the field below answers.
    if (!turn.held) { canvas.style.cursor = event.target === canvas && nature.hover(aim(event)) ? "pointer" : ""; return; }
    turn.az -= (event.clientX - turn.x) * 0.006;
    turn.el = Math.max(-0.35, Math.min(0.75, turn.el + (event.clientY - turn.y) * 0.004));
    turn.x = event.clientX; turn.y = event.clientY;
  };
  const down = (event: PointerEvent) => { turn.held = true; turn.x = event.clientX; turn.y = event.clientY; nature.press(aim(event)); canvas.setPointerCapture(event.pointerId); };
  const up = () => { turn.held = false; };
  addEventListener("pointermove", move, { passive: true });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  let visible = true;
  const watcher = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; });
  watcher.observe(host);

  // Starts high and far: the first seconds are a flight down to the family's plot.
  const view = { az: -0.9, el: 1.25, dist: 80, ty: 0, sx: 0 };
  const keys = ["az", "el", "dist", "ty", "sx"] as const;
  const spot = new THREE.Vector3();
  let frame = 0, last = performance.now(), time = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible) return;
    if (!calm) time += delta;

    const goal = { az: 0.4, el: 0.6, dist: 31, ty: 1.2, sx: 0 };
    if (options.progress) {
      const at = Math.max(0, Math.min(stops.length - 1.001, options.progress.current));
      const index = Math.floor(at), part = at - index, smooth = part * part * (3 - 2 * part);
      for (const key of keys) goal[key] = stops[index]![key] + (stops[index + 1]![key] - stops[index]![key]) * smooth;
    } else if (!calm && !turn.held) turn.az += delta * 0.07;
    goal.az += turn.az * (options.progress ? 0.35 : 1) + (calm ? 0 : pointer.x * 0.16);
    goal.el = Math.max(0.12, Math.min(1.4, goal.el + turn.el + (calm ? 0 : pointer.y * 0.07)));
    const follow = calm ? 1 : 1 - Math.exp(-delta * 2.6);
    for (const key of keys) view[key] += (goal[key] - view[key]) * follow;

    const narrow = camera.aspect < 1.05;
    const dist = view.dist * (narrow ? Math.min(options.progress ? 2.05 : 1.65, 1.05 / camera.aspect) : 1);
    // The haze keeps its distance from the camera, so a phone (which stands further back) is not lost in it.
    const haze = scene.fog as THREE.Fog;
    haze.near = dist + 7; haze.far = dist + 68;
    camera.position.set(Math.sin(view.az) * Math.cos(view.el) * dist, view.ty + Math.sin(view.el) * dist, Math.cos(view.az) * Math.cos(view.el) * dist);
    camera.lookAt(0, view.ty, 0);
    // Slide the picture sideways (or up on phones) so the words have their own side.
    camera.setViewOffset(width, height, narrow || !options.progress ? 0 : view.sx * width, narrow && options.progress ? height * 0.17 : 0, width, height);
    camera.updateMatrixWorld();

    for (const [index, person] of people.entries()) {
      const grow = Math.min(1, (grown.get(person.id) ?? 0) + delta * (calm ? 100 : 0.75));
      grown.set(person.id, grow);
      person.thread.uniforms.uGrow!.value = grow;
      person.thread.uniforms.uTime!.value = time;
      person.gem.rotation.y = time * 1.3 + index;
      person.gem.position.y = person.top.y + Math.sin(time * 1.6 + index) * 0.14;
      const chosen = person.id === selected;
      person.gem.scale.setScalar(chosen ? 1.7 : 1);
      const bright = !selected ? person.base : chosen ? 1.5 : person.base * 0.4;
      person.thread.uniforms.uAlpha!.value += (bright - person.thread.uniforms.uAlpha!.value) * follow;
      person.halo.scale.setScalar(person.calling ? 1 + ((time * 1.4 + index * 0.3) % 1) * 1.4 : chosen ? 1.5 : 1);
      spot.copy(person.gem.position).setY(person.gem.position.y + 0.9).project(camera);
      options.place(person.id, (spot.x + 1) / 2 * width, (1 - spot.y) / 2 * height, spot.z < 1);
    }
    boundary.material.opacity = 0.75 + Math.sin(time * 2) * 0.25;
    motes.rotation.y = time * 0.02;
    motes.position.y = Math.sin(time * 0.4) * 0.4;
    nature.frame(time, delta, calm);
    composer.render();
  };
  frame = requestAnimationFrame(draw);

  const bands = new THREE.Group();
  scene.add(bands);
  const setParcel = (parts: { share: number; colour: number }[]) => {
    for (const band of [...bands.children] as THREE.Mesh[]) { (band.material as THREE.Material).dispose(); bands.remove(band); }
    let from = -2.8;
    for (const part of parts) {
      const width = 5.6 * part.share;
      const band = new THREE.Mesh(unit, new THREE.MeshStandardMaterial({ color: part.colour, emissive: part.colour, emissiveIntensity: 0.55, transparent: true, opacity: 0.9 }));
      band.scale.set(Math.max(0.05, width - 0.08), 0.12, 5.5);
      band.position.set(from + width / 2, 0.76, 0);
      bands.add(band);
      from += width;
    }
    house.visible = !parts.length;
  };

  return {
    setNodes,
    setParcel,
    setSelected: id => { selected = id; },
    setDaytime: name => nature.set(name),
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect(); watcher.disconnect();
      removeEventListener("pointermove", move);
      clear();
      nature.dispose();
      release(scene);
      furrows.dispose(); bloom.dispose(); composer.dispose();
      renderer.dispose(); renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
