/** The living countryside around the family's plot: sky that follows the hour, river, hills, trees, crops, birds, and fields that answer the pointer. */
import * as THREE from "three";

export type Daytime = "dawn" | "day" | "dusk" | "night";

interface Mood { sky: string[]; fog: number; sky2: number; ground: number; light: number; sun: number; strength: number; at: [number, number, number]; bloom: number; exposure: number; motes: number }
const stopsAt = [0, 0.34, 0.5, 0.58, 0.66, 1];
const moods: Record<Daytime, Mood> = {
  dawn: { sky: ["#1d3a4f", "#5d8a92", "#f2b98a", "#f8d9a0", "#4d6b4a", "#0f1d14"], fog: 0x5c6f66, sky2: 0xcfe3e8, ground: 0x2a3a1c, light: 2.3, sun: 0xffc9a0, strength: 2.4, at: [-24, 7, -18], bloom: 0.55, exposure: 1.0, motes: 0.35 },
  day: { sky: ["#2f7fc4", "#7cbbe6", "#bfe2f2", "#e8f4e4", "#6a9457", "#22381f"], fog: 0x9fc3bf, sky2: 0xe6f4ff, ground: 0x4a5a2a, light: 3.0, sun: 0xfff1d0, strength: 3.0, at: [10, 30, 6], bloom: 0.22, exposure: 0.92, motes: 0.15 },
  dusk: { sky: ["#0b1a2a", "#1d3a50", "#a4586a", "#f0a056", "#33422a", "#08130d"], fog: 0x2f3a34, sky2: 0x9fc0d8, ground: 0x2b2410, light: 2.1, sun: 0xff9a5a, strength: 2.7, at: [-22, 8, -10], bloom: 0.7, exposure: 1.05, motes: 0.85 },
  night: { sky: ["#01040a", "#06111f", "#0e2233", "#1c3440", "#0c1c16", "#030805"], fog: 0x0a1a18, sky2: 0x5c86b8, ground: 0x0c140c, light: 1.5, sun: 0x9fc4ff, strength: 1.1, at: [18, 20, -16], bloom: 0.95, exposure: 1.1, motes: 1 },
};

export interface Field { mesh: THREE.Mesh; top: number; green: boolean }

export function createNature(parts: {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; bloom: { strength: number };
  motes: THREE.PointsMaterial; fields: Field[]; random: () => number; first: Daytime; cloudy: boolean;
}) {
  const { scene, renderer, hemi, sun, bloom, motes, fields, random } = parts;
  const dummy = new THREE.Object3D();
  const textures: THREE.Texture[] = [];
  const painted = (width: number, height: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    return { pen: canvas.getContext("2d")!, texture };
  };

  // ---------- sky ----------
  const sky = painted(8, 512);
  scene.background = sky.texture;
  const now = moods[parts.first];
  const colours = now.sky.map(value => new THREE.Color(value));
  const fog = scene.fog as THREE.Fog;
  let goal = now, settling = 0;
  const paintSky = () => {
    const gradient = sky.pen.createLinearGradient(0, 0, 0, 512);
    colours.forEach((colour, index) => gradient.addColorStop(stopsAt[index]!, "#" + colour.getHexString()));
    sky.pen.fillStyle = gradient; sky.pen.fillRect(0, 0, 8, 512);
    sky.texture.needsUpdate = true;
  };

  // The sun by day, the moon by night.
  const orb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 16), new THREE.MeshBasicMaterial({ fog: false }));
  scene.add(orb);

  // ---------- hills on the horizon ----------
  const hillSkins = [0x2f5d3a, 0x3f6f43, 0x27503a].map(colour => new THREE.MeshStandardMaterial({ color: colour, roughness: 1, flatShading: true }));
  for (let index = 0; index < 26; index++) {
    const angle = index / 26 * Math.PI * 2 + random() * 0.2, reach = 52 + random() * 16, tall = 4 + random() * 8;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(7 + random() * 7, tall, 7 + Math.floor(random() * 4)), hillSkins[index % 3]!);
    hill.position.set(Math.cos(angle) * reach, tall / 2 - 0.4, Math.sin(angle) * reach);
    hill.rotation.y = random() * 6;
    scene.add(hill);
  }

  // ---------- a river through the village ----------
  const course = new THREE.CatmullRomCurve3([[-38, -6], [-24, -13], [-10, -9], [2, -15], [15, -12], [24, -20], [38, -17]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const banks = (half: number, y: number) => {
    const points: number[] = [], uv: number[] = [], index: number[] = [];
    const steps = 140;
    for (let step = 0; step <= steps; step++) {
      const at = step / steps, centre = course.getPoint(at), way = course.getTangent(at);
      const side = new THREE.Vector3(-way.z, 0, way.x).normalize().multiplyScalar(half * (1 + Math.sin(at * 23) * 0.18));
      for (const sign of [1, -1]) { points.push(centre.x + side.x * sign, y, centre.z + side.z * sign); uv.push(at * 30, sign > 0 ? 1 : 0); }
      if (step) { const a = step * 2 - 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  scene.add(new THREE.Mesh(banks(1.9, 0.54), new THREE.MeshStandardMaterial({ color: 0x8a7248, roughness: 1, side: THREE.DoubleSide })));
  const water = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uLight: { value: new THREE.Color() } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uTime; uniform vec3 uLight; varying vec2 vUv;
      void main() {
        float a = sin(vUv.x * 6.0 - uTime * 2.2 + sin(vUv.y * 9.0)); float b = sin(vUv.x * 13.0 - uTime * 3.4 + vUv.y * 14.0);
        float glint = pow(max(0.0, a * b), 6.0);
        float edge = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
        vec3 deep = mix(vec3(0.10, 0.30, 0.33), vec3(0.05, 0.22, 0.30), edge);
        gl_FragColor = vec4(mix(deep, uLight, 0.28 + 0.08 * a) + uLight * glint * 1.3, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(banks(1.45, 0.57), water));
  const nearRiver = (x: number, z: number) => { for (let at = 0; at <= 1; at += 0.02) { const p = course.getPoint(at); if (Math.hypot(p.x - x, p.z - z) < 2.6) return true; } return false; };

  // ---------- trees: leafy crowns and a few flowering ones ----------
  const trees = 190;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.12, 1, 5), new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 1 }), trees);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), trees);
  const leaves = [0x3f7d3a, 0x5a9a45, 0x2f6b3c, 0x7bae4a, 0x4d8f5b, 0x3f7d3a, 0xe0803f];
  const stand: { x: number; z: number; tall: number; wide: number }[] = [];
  for (let index = 0; index < trees; index++) {
    let x = 0, z = 0;
    do { const angle = random() * Math.PI * 2, reach = 12 + random() * 27; x = Math.cos(angle) * reach; z = Math.sin(angle) * reach; } while (nearRiver(x, z));
    const tall = 0.8 + random() * 1.3, wide = 0.7 + random() * 0.8;
    stand.push({ x, z, tall, wide });
    dummy.position.set(x, tall / 2, z); dummy.scale.set(1, tall, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunks.setMatrixAt(index, dummy.matrix);
    crowns.setColorAt(index, new THREE.Color(leaves[Math.floor(random() * leaves.length)]!));
  }
  scene.add(trunks, crowns);
  const sway = (time: number) => {
    for (let index = 0; index < trees; index++) {
      const t = stand[index]!, lean = Math.sin(time * 1.3 + t.x * 0.4 + t.z * 0.3) * 0.09;
      dummy.position.set(t.x + lean, t.tall + 0.28 * t.wide, t.z); dummy.scale.set(t.wide, t.wide * 1.1, t.wide); dummy.rotation.set(lean * 0.6, index, lean); dummy.updateMatrix();
      crowns.setMatrixAt(index, dummy.matrix);
    }
    crowns.instanceMatrix.needsUpdate = true;
  };

  // ---------- crops standing on the green and golden fields ----------
  const sown = fields.filter(field => field.green);
  const tufts = 2600;
  const crop = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.34, 4), new THREE.MeshStandardMaterial({ roughness: 1 }), tufts);
  const wind = { value: 0 };
  (crop.material as THREE.MeshStandardMaterial).onBeforeCompile = shader => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = "uniform float uWind;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n  transformed.x += (position.y + 0.17) * sin(uWind * 2.1 + instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.45) * 0.55;");
  };
  const green = [0x8cc84b, 0xa8d45a, 0x6fb24a, 0xe2c14e];
  for (let index = 0; index < tufts && sown.length; index++) {
    const field = sown[index % sown.length]!;
    const { position, scale } = field.mesh;
    const rows = Math.floor(random() * 6) / 6 + 0.08;
    dummy.position.set(position.x + (random() - 0.5) * scale.x * 0.9, field.top + 0.16, position.z + (rows - 0.5) * scale.z);
    dummy.scale.setScalar(0.7 + random() * 0.6); dummy.rotation.set(0, random() * 6, 0); dummy.updateMatrix();
    crop.setMatrixAt(index, dummy.matrix);
    crop.setColorAt(index, new THREE.Color(green[(index % sown.length) % green.length]!));
  }
  scene.add(crop);

  // ---------- clouds ----------
  const puff = painted(128, 64);
  for (const [x, y, r] of [[40, 40, 24], [66, 30, 28], [92, 42, 22], [64, 44, 30]] as const) {
    const soft = puff.pen.createRadialGradient(x, y, 0, x, y, r);
    soft.addColorStop(0, "rgba(255,255,255,.75)"); soft.addColorStop(1, "rgba(255,255,255,0)");
    puff.pen.fillStyle = soft; puff.pen.beginPath(); puff.pen.arc(x, y, r, 0, Math.PI * 2); puff.pen.fill();
  }
  puff.texture.needsUpdate = true;
  const clouds = Array.from({ length: 12 }, () => {
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff.texture, transparent: true, depthWrite: false, opacity: 0.32 }));
    cloud.position.set((random() - 0.5) * 110, 30 + random() * 10, (random() - 0.5) * 110);
    cloud.scale.set(14 + random() * 12, 6 + random() * 4, 1);
    cloud.visible = parts.cloudy;
    scene.add(cloud);
    return cloud;
  });

  // ---------- a flock of birds ----------
  const wing = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.45, 0, 0.12), new THREE.Vector3(0, 0, -0.1), new THREE.Vector3(0.45, 0, 0.12)]);
  const feather = new THREE.LineBasicMaterial({ color: 0x14231a, transparent: true, opacity: 0.85 });
  const birds = Array.from({ length: 16 }, (_, index) => {
    const bird = new THREE.Line(wing, feather);
    scene.add(bird);
    return { bird, lag: index * 0.14, lift: random() * 2, out: (random() - 0.5) * 4, phase: random() * 6 };
  });

  // ---------- fields answer the pointer ----------
  const shine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), new THREE.MeshBasicMaterial({ color: 0xd9f59a, transparent: true, opacity: 0.35, depthWrite: false }));
  shine.visible = false;
  scene.add(shine);
  let under: Field | undefined, startle = 0;
  const rings: { mesh: THREE.Mesh; age: number }[] = [];
  const ringShape = new THREE.TorusGeometry(1, 0.05, 6, 48);
  const meshes = fields.map(field => field.mesh);
  const hit = (ray: THREE.Raycaster) => ray.intersectObjects(meshes, false)[0];

  const apply = (mix: number) => {
    colours.forEach((colour, index) => colour.lerp(new THREE.Color(goal.sky[index]!), mix));
    fog.color.lerp(new THREE.Color(goal.fog), mix);
    hemi.color.lerp(new THREE.Color(goal.sky2), mix); hemi.groundColor.lerp(new THREE.Color(goal.ground), mix);
    hemi.intensity += (goal.light - hemi.intensity) * mix;
    sun.color.lerp(new THREE.Color(goal.sun), mix); sun.intensity += (goal.strength - sun.intensity) * mix;
    sun.position.lerp(new THREE.Vector3(...goal.at), mix);
    bloom.strength += (goal.bloom - bloom.strength) * mix;
    renderer.toneMappingExposure += (goal.exposure - renderer.toneMappingExposure) * mix;
    motes.opacity += (goal.motes - motes.opacity) * mix;
    orb.position.copy(sun.position).normalize().multiplyScalar(78);
    orb.position.y = Math.max(6, orb.position.y * 0.55);
    (orb.material as THREE.MeshBasicMaterial).color.lerp(new THREE.Color(goal.sun), mix);
    (water.uniforms.uLight!.value as THREE.Color).copy(colours[2]!);
    paintSky();
  };
  apply(1);

  return {
    set(name: Daytime) { goal = moods[name]; settling = 2.5; },
    frame(time: number, delta: number, calm: boolean) {
      if (settling > 0) { settling -= delta; apply(calm || settling <= 0 ? 1 : 1 - Math.exp(-delta * 2.2)); }
      water.uniforms.uTime!.value = time;
      wind.value = time;
      sway(time);
      for (const cloud of clouds) { cloud.position.x += calm ? 0 : delta * 0.6; if (cloud.position.x > 60) cloud.position.x = -60; }
      startle = Math.max(0, startle - delta * 0.5);
      for (const { bird, lag, lift, out, phase } of birds) {
        const angle = time * 0.16 - lag + startle * 0.4, reach = 19 + out + startle * 7;
        bird.position.set(Math.cos(angle) * reach, 8 + lift + startle * 4 + Math.sin(time * 1.1 + phase) * 0.5, Math.sin(angle) * reach);
        bird.rotation.y = -angle;
        bird.rotation.z = Math.sin(time * (7 + startle * 8) + phase) * 0.35;
      }
      if (under) (shine.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(time * 4) * 0.1;
      for (const field of fields) field.mesh.position.y += ((field === under ? field.top / 2 + 0.3 : field.top / 2) - field.mesh.position.y) * Math.min(1, delta * 10);
      if (under) shine.position.set(under.mesh.position.x, under.mesh.position.y + under.mesh.scale.y / 2 + 0.4, under.mesh.position.z);
      for (let index = rings.length - 1; index >= 0; index--) {
        const ring = rings[index]!;
        ring.age += delta;
        ring.mesh.scale.setScalar(Math.max(0.01, 0.4 + ring.age * 5));
        (ring.mesh.material as THREE.MeshBasicMaterial).opacity = ring.age < 0 ? 0 : Math.max(0, 1 - ring.age / 1.3);
        if (ring.age > 1.3) { scene.remove(ring.mesh); (ring.mesh.material as THREE.Material).dispose(); rings.splice(index, 1); }
      }
    },
    /** The field under the pointer rises and lights up. Returns true when there is one. */
    hover(ray: THREE.Raycaster) {
      const found = hit(ray);
      under = found ? fields.find(field => field.mesh === found.object) : undefined;
      shine.visible = Boolean(under);
      if (under) shine.scale.set(under.mesh.scale.x, 1, under.mesh.scale.z);
      return Boolean(under);
    },
    /** A press sends rings over the ground and puts the birds up. */
    press(ray: THREE.Raycaster) {
      const found = hit(ray);
      if (!found) return;
      startle = 1;
      for (const wait of [0, -0.18, -0.36]) {
        const mesh = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color: 0xe9f7b0, transparent: true, depthWrite: false }));
        mesh.rotation.x = Math.PI / 2;
        mesh.position.copy(found.point).y += 0.2;
        scene.add(mesh);
        rings.push({ mesh, age: wait });
      }
    },
    dispose() { for (const texture of textures) texture.dispose(); ringShape.dispose(); wing.dispose(); },
  };
}
