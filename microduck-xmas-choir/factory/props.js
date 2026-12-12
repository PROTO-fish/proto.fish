// The decor: the snowy outside, shelves, bags, the Hub, the machine room, baubles,
// the toys, the presents, the sleigh and the houses. Low-poly, rounded, smiling.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mat, mesh, group, G, gold, white, black, addFace, rand, roundedBox, contactShadow, batch, lathe, addRim } from "./mats.js";
import {
  woodTexture, snowTexture, labelTexture, hubTexture, grilleTexture,
  baubleTexture, badgeTexture, glowTexture, stripesTexture, paperTexture, signTexture, planksTexture,
} from "./textures.js";
import { sealGeometry } from "./seals.js";
import { BOX } from "./world.js";

const DOOR = { hw: 3.6, rise: 5.6 }; // half width, height where the arch starts (arch radius = hw)

function normalizeUV(geo, x0, x1, y0, y1) {
  const uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - x0) / (x1 - x0), (p.getY(i) - y0) / (y1 - y0));
  uv.needsUpdate = true;
}

function frontWallShape() {
  const s = new THREE.Shape();
  s.moveTo(-BOX.hw, 0);
  s.lineTo(-DOOR.hw, 0);
  s.lineTo(-DOOR.hw, DOOR.rise);
  s.absarc(0, DOOR.rise, DOOR.hw, Math.PI, 0, true);
  s.lineTo(DOOR.hw, 0);
  s.lineTo(BOX.hw, 0);
  s.lineTo(BOX.hw, BOX.h);
  s.lineTo(-BOX.hw, BOX.h);
  s.closePath();
  return s;
}

// A painted wooden sign hanging on two chains (or standing on a wall when `top` is null): the
// scene's name, readable from far. w is its width in units; the height follows the text board.
export function hangingSign(parent, text, { p = [0, 0, 0], w = 4.2, h = w / 4, top = null, r = [0, 0, 0], bg, fg } = {}) {
  const g = group(parent, { p, r });
  const wood = mat("#5a3826", { roughness: 0.75 });
  mesh(roundedBox(w + 0.24, h + 0.24, 0.18, 0.08), wood, { p: [0, 0, -0.1], parent: g });
  const face = new THREE.Mesh(G.plane(), new THREE.MeshStandardMaterial({ map: signTexture(text, { w: 768, h: Math.round((768 * h) / w), bg, fg }), roughness: 0.65, emissive: "#ffffff", emissiveMap: signTexture(text, { w: 768, h: Math.round((768 * h) / w), bg, fg }), emissiveIntensity: 0.12 }));
  face.scale.set(w, h, 1);
  face.position.z = 0.0;
  g.add(face);
  if (top != null) {
    const iron = mat("#2b2522", { metalness: 0.4, roughness: 0.5 });
    for (const s of [-1, 1]) {
      const len = top - p[1] - h / 2;
      mesh(G.cyl(4), iron, { p: [s * w * 0.36, h / 2 + len / 2, -0.1], s: [0.03, len, 0.03], parent: g, shadow: false });
      mesh(G.torus(0.3, Math.PI * 2, 8), iron, { p: [s * w * 0.36, h / 2 + 0.05, -0.1], s: 0.09, parent: g, shadow: false });
    }
  }
  return g;
}

export function glowSprite(color, size, opacity = 0.8) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  s.scale.setScalar(size);
  return s;
}

// A flat badge (white disc + seal of the pick) facing +z.
export function badge(pick, size, parent, p = [0, 0, 0], r) {
  const m = new THREE.Mesh(G.circle(40), new THREE.MeshStandardMaterial({ map: badgeTexture(pick), roughness: 0.5, transparent: true, alphaTest: 0.3 }));
  m.scale.setScalar(size);
  m.position.set(...p);
  if (r) m.rotation.set(...r);
  if (parent) parent.add(m);
  return m;
}

// An embossed 3D seal in the colour of the pick.
export function seal3d(pick, size, parent, p = [0, 0, 0], depth = 0.12) {
  const m = mesh(sealGeometry(pick.seal, 1, depth), mat(pick.color, { roughness: 0.4 }), { s: size, p, parent });
  return m;
}

export function bow(color, size = 1, parent, p = [0, 0, 0]) {
  const b = group(parent, { p, s: size });
  const m = mat(color, { roughness: 0.42, rim: 0.6 });
  // two puffy loops, a knot, two tails with a notch
  for (const s of [-1, 1]) {
    mesh(G.sphere(16), m, { p: [s * 0.3, 0.14, 0], s: [0.34, 0.22, 0.17], r: [0, s * 0.25, s * 0.42], parent: b });
    mesh(G.sphere(10), mat(new THREE.Color(color).multiplyScalar(0.6).getStyle(), { roughness: 0.6 }), { p: [s * 0.42, 0.2, 0.1], s: [0.12, 0.08, 0.06], r: [0, 0, s * 0.42], parent: b, shadow: false });
    const tail = group(b, { p: [s * 0.1, -0.02, 0.04], r: [0.15, 0, s * 0.45] });
    mesh(roundedBox(0.16, 0.42, 0.05, 0.02), m, { p: [0, -0.21, 0], parent: tail });
  }
  mesh(G.sphere(12), m, { p: [0, 0.1, 0.02], s: [0.13, 0.12, 0.12], parent: b });
  return b;
}

// Ribbons crossing a box of size (w, h, d) centred on the origin, plus a bow on top.
export function ribbonBox(parent, w, h, d, color = "#e5343a", bowSize = 1) {
  const m = mat(color, { roughness: 0.45 });
  const t = 0.1 * Math.min(w, d);
  mesh(G.box(), m, { s: [w + 0.04, h + 0.04, t], parent });
  mesh(G.box(), m, { s: [t, h + 0.04, d + 0.04], parent });
  return bow(color, bowSize, parent, [0, h / 2 + 0.12 * bowSize, 0]);
}

export function candyCane(h = 2) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, h * 0.75, 0),
    new THREE.Vector3(0.1 * h, h * 0.95, 0),
    new THREE.Vector3(0.3 * h, h * 0.98, 0),
    new THREE.Vector3(0.4 * h, h * 0.8, 0),
  ]);
  const tex = stripesTexture("#e5343a", "#fffaf0", 10).clone();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.rotation = 0.6;
  tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, h * 0.07, 10), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
  m.castShadow = true;
  g.add(m);
  return g;
}

// ---- outside ---------------------------------------------------------------------------
export function firGeometry() {
  const parts = [];
  const add = (geo, color, y) => {
    geo.translate(0, y, 0);
    const c = new THREE.Color(color);
    const n = geo.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    parts.push(geo.index ? geo.toNonIndexed() : geo);
  };
  // a tier: a soft cone with a scalloped, drooping hem
  const tier = (r, h, wave, phase) => {
    const pts = [[0.001, h], [r * 0.3, h * 0.7], [r * 0.68, h * 0.3], [r, 0.02], [r * 0.9, -0.08], [r * 0.4, 0.12], [0.001, 0.2]].map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(pts, 14);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      const a = Math.atan2(z, x);
      const rr = Math.hypot(x, z) / r;
      if (rr > 0.5) p.setY(i, y - Math.max(0, Math.sin(a * 7 + phase)) * wave * rr);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const snowCap = (r, h, phase) => {
    const pts = [[0.001, h + 0.06], [r * 0.32, h * 0.7 + 0.06], [r * 0.5, h * 0.48], [r * 0.46, h * 0.42], [0.001, h * 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(pts, 14);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      const a = Math.atan2(z, x);
      if (y < h * 0.55) p.setY(i, y - Math.max(0, Math.sin(a * 5 + phase)) * h * 0.12);
    }
    geo.computeVertexNormals();
    return geo;
  };
  add(new THREE.CylinderGeometry(0.22, 0.32, 1.3, 8), "#5a3a24", 0.65);
  const layers = [
    [2.3, 2.6, 1.9, "#1d5a3e"],
    [1.85, 2.3, 3.3, "#20634a"],
    [1.35, 2.0, 4.6, "#236c4e"],
    [0.85, 1.7, 5.8, "#277553"],
  ];
  layers.forEach(([r, h, y, c], i) => {
    add(tier(r, h, 0.28, i * 1.7), c, y);
    add(snowCap(r, h, i * 2.3), "#f2f6ff", y);
  });
  const g = mergeGeometries(parts);
  return g;
}

export function buildForest(scene, spots) {
  const geo = firGeometry();
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), spots.length);
  const d = new THREE.Object3D();
  spots.forEach(([x, z, s], i) => {
    d.position.set(x, 0, z);
    d.rotation.y = Math.random() * 6;
    d.scale.setScalar(s);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  });
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

export function buildGround(scene) {
  const geo = new THREE.PlaneGeometry(700, 700, 70, 70);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const nearBox = Math.abs(x) < 30 && z > -60 && z < 60;
    const nearFlight = Math.abs(x) < 30 && z < -60 && z > -260;
    if (!nearBox && !nearFlight) p.setY(i, Math.sin(x * 0.07) * Math.cos(z * 0.06) * 2.2 + Math.random() * 0.6 - 0.4);
  }
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: snowTexture(), color: "#eef4ff", roughness: 0.95 }));
  ground.receiveShadow = true;
  scene.add(ground);
  return ground;
}

export function buildMounds(scene, spots) {
  const m = new THREE.InstancedMesh(G.sphere(14), mat("#f4f8ff", { roughness: 0.95 }), spots.length);
  const d = new THREE.Object3D();
  spots.forEach(([x, z, s], i) => {
    d.position.set(x, -s * 0.35, z);
    d.scale.set(s * 1.6, s, s * 1.3);
    d.rotation.y = Math.random() * 3;
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  });
  m.receiveShadow = true;
  m.castShadow = true;
  scene.add(m);
  return m;
}

// A street lantern: an iron post on a stepped base, a four-sided lantern with warm glass and a
// snowy cap, a red bow and a sprig of holly on the post.
export function buildLampPost(parent, p) {
  const g = group(parent, { p });
  const iron = mat("#22302a", { metalness: 0.5, roughness: 0.45 });
  const B = batch();
  B.add(lathe([[0, 0], [0.42, 0], [0.42, 0.18], [0.3, 0.3], [0.26, 0.7], [0.16, 0.85], [0.11, 1.0], [0, 1.0]], 16), iron, {});
  B.add(G.cyl(10), iron, { p: [0, 2.4, 0], s: [0.11, 3.0, 0.11] });
  B.add(lathe([[0, 0], [0.2, 0], [0.24, 0.1], [0.14, 0.22], [0, 0.22]], 12), iron, { p: [0, 3.85, 0] });
  // the lantern: a frame of four posts, a base and a pyramid roof
  B.add(roundedBox(0.72, 0.1, 0.72, 0.03), iron, { p: [0, 4.1, 0] });
  for (const x of [-0.32, 0.32]) for (const z of [-0.32, 0.32]) B.add(G.box(), iron, { p: [x, 4.55, z], s: [0.06, 0.9, 0.06] });
  B.add(G.cone(4), iron, { p: [0, 5.22, 0], s: [0.62, 0.45, 0.62], r: [0, Math.PI / 4, 0] });
  B.add(G.sphere(8), iron, { p: [0, 5.5, 0], s: 0.07 });
  B.flush(g, { shadow: true });
  const glass = mat("#ffe7b0", { emissive: "#ffb24a", emissiveIntensity: 2.4, roughness: 0.3 });
  mesh(G.box(), glass, { p: [0, 4.55, 0], s: [0.58, 0.8, 0.58], parent: g, shadow: false });
  mesh(G.cone(4), mat("#f4f8ff", { roughness: 0.9 }), { p: [0, 5.28, 0], s: [0.56, 0.3, 0.56], r: [0, Math.PI / 4, 0], parent: g, shadow: false });
  const glow = glowSprite("#ffb050", 2.8, 0.55);
  glow.position.set(0, 4.55, 0);
  g.add(glow);
  bow("#c42a33", 0.5, g, [0, 3.3, 0.14]);
  for (const s of [-1, 1]) mesh(G.sphere(8), mat("#2a6a42", { roughness: 0.7 }), { p: [s * 0.16, 3.18, 0.12], s: [0.16, 0.06, 0.08], r: [0, 0, s * 0.5], parent: g, shadow: false });
  return g;
}

export function buildSnowman(parent, p, scarfColor = "#e5343a") {
  const g = group(parent, { p });
  contactShadow(g, 3.4, 3.2, 0.35);
  const snow = mat("#f4f7ff", { roughness: 0.85, rim: 0.5 });
  mesh(G.sphere(24), snow, { p: [0, 1.0, 0], s: [1.3, 1.15, 1.25], parent: g, receive: true });
  mesh(G.sphere(24), snow, { p: [0, 2.55, 0], s: [0.92, 0.85, 0.9], parent: g, receive: true });
  const head = group(g, { p: [0, 3.75, 0] });
  mesh(G.sphere(24), snow, { s: 0.66, parent: head });
  const coal = mat("#1d1a22", { roughness: 0.4 });
  for (const s of [-1, 1]) {
    mesh(G.sphere(10), coal, { p: [s * 0.22, 0.14, 0.6], s: [0.085, 0.1, 0.06], parent: head });
    mesh(G.sphere(6), mat("#ffffff", { basic: true }), { p: [s * 0.22 + 0.03, 0.18, 0.66], s: 0.025, parent: head, shadow: false });
    mesh(G.sphere(8), mat("#ff9fb0", { roughness: 0.9, transparent: true, opacity: 0.7 }), { p: [s * 0.4, -0.06, 0.5], s: [0.1, 0.06, 0.04], parent: head, shadow: false });
  }
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + (i / 4) * 1.0;
    mesh(G.sphere(6), coal, { p: [Math.sin(a) * 0.28, -0.24 - Math.cos(a * 1.3) * 0.08 + 0.08, 0.6], s: 0.04, parent: head });
  }
  mesh(G.cone(10), mat("#ff8a1e", { roughness: 0.5 }), { p: [0, 0.0, 0.84], s: [0.09, 0.5, 0.09], r: [Math.PI / 2 - 0.1, 0, 0], parent: head });
  const hat = group(head, { p: [0, 0.5, 0], r: [-0.1, 0, 0.15] });
  mesh(G.cyl(20), mat("#2a2834", { roughness: 0.5 }), { p: [0, 0.32, 0], s: [0.44, 0.6, 0.44], parent: hat });
  mesh(G.cyl(20), mat("#2a2834", { roughness: 0.5 }), { s: [0.7, 0.06, 0.7], parent: hat });
  mesh(G.cyl(20), mat(scarfColor, { roughness: 0.6 }), { p: [0, 0.12, 0], s: [0.45, 0.14, 0.45], parent: hat });
  const scarf = mat(scarfColor, { roughness: 0.85, rim: 0.6 });
  mesh(G.torus(0.34, Math.PI * 2, 24), scarf, { p: [0, 3.2, 0], s: [0.72, 0.72, 0.78], r: [Math.PI / 2, 0, 0], parent: g });
  mesh(roundedBox(0.32, 0.9, 0.12, 0.05), scarf, { p: [0.36, 2.78, 0.66], r: [0.15, 0, 0.2], parent: g });
  for (const y of [2.3, 2.65, 3.0 - 0.05]) mesh(G.sphere(8), coal, { p: [0, y - 0.05, 0.86 + (y - 2.6) * -0.1], s: 0.08, parent: g });
  // twig arms
  const twig = mat("#5a3a22", { roughness: 0.9 });
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([[s * 0.8, 2.6, 0], [s * 1.4, 3.0, 0.1], [s * 1.8, 3.5, 0.15]].map((v) => new THREE.Vector3(...v)));
    mesh(new THREE.TubeGeometry(c, 8, 0.05, 5), twig, { parent: g });
    const b = new THREE.CatmullRomCurve3([c.getPoint(0.6), c.getPoint(0.6).add(new THREE.Vector3(s * 0.1, 0.35, 0.05))]);
    mesh(new THREE.TubeGeometry(b, 3, 0.035, 5), twig, { parent: g });
  }
  g.userData.head = head;
  g.userData.hat = hat;
  return g;
}

// ---- inside decor ----------------------------------------------------------------------------
// Shelves of boxes labelled like models: dark wood, kraft boxes with cream labels, a few muted
// presents. The background of a workshop, so it stays calm next to the coloured picks.
export function buildShelves(parent, labels, o = {}) {
  const g = group(parent, { p: o.p ?? [0, 0, 0], r: o.r });
  const wood = mat("#5e3a24", { roughness: 0.8 });
  const W = o.w ?? 7, rows = o.rows ?? 3, H = 2.1, D = 1.3;
  const B = batch();
  for (const x of [-W / 2, W / 2]) B.add(roundedBox(0.28, rows * H + 0.4, D, 0.06), wood, { p: [x, (rows * H + 0.4) / 2, 0] });
  B.add(G.box(), mat("#3b2418", { roughness: 0.9 }), { p: [0, (rows * H) / 2, -D / 2 + 0.05], s: [W, rows * H + 0.3, 0.1] });
  const kraft = ["#b98a5a", "#a87a4c", "#c49a6a"].map((c) => mat(c, { roughness: 0.85 }));
  const presents = ["#9e3a3a", "#3e6b52", "#b8913e", "#4a5f8a"].map((c) => mat(c, { roughness: 0.6 }));
  const ribbon = mat("#e9d6a8", { roughness: 0.5 });
  let k = o.offset ?? 0;
  let seed = 3 + k;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < rows; row++) {
    B.add(roundedBox(W, 0.18, D, 0.06), wood, { p: [0, row * H + 0.1, 0] });
    let x = -W / 2 + 0.32;
    while (x < W / 2 - 1.1) {
      const bw = 1.05 + r() * 0.55, bh = 1.05 + r() * 0.6;
      if (x + bw > W / 2 - 0.2) break;
      const y = row * H + 0.2 + bh / 2;
      if (k % 3 === 2) {
        const m = presents[k % presents.length];
        B.add(roundedBox(bw, bh, 1.0, 0.05), m, { p: [x + bw / 2, y, 0] });
        B.add(G.box(), ribbon, { p: [x + bw / 2, y, 0], s: [0.12, bh + 0.02, 1.02] });
        B.add(G.box(), ribbon, { p: [x + bw / 2, y, 0], s: [bw + 0.02, 0.12, 1.02] });
      } else {
        B.add(roundedBox(bw, bh, 1.0, 0.04), kraft[k % 3], { p: [x + bw / 2, y, 0] });
        const text = labels[k % labels.length];
        const lab = new THREE.Mesh(G.plane(), new THREE.MeshStandardMaterial({ map: labelTexture(text, { w: 256, h: 96, size: 0.46, bg: "#f6ecd6", border: "#8a5a2b", fg: "#4a2a14" }), roughness: 0.8 }));
        lab.scale.set(bw * 0.82, bw * 0.3, 1);
        lab.position.set(x + bw / 2, y + bh * 0.12, 0.51);
        g.add(lab);
      }
      k++;
      x += bw + 0.14;
    }
  }
  B.add(roundedBox(W + 0.3, 0.22, D + 0.1, 0.06), wood, { p: [0, rows * H + 0.2, 0] });
  B.flush(g, { shadow: true, receive: true });
  if (o.title) hangingSign(g, o.title, { p: [0, rows * H + 0.95, 0.05], w: Math.min(3.6, W * 0.55), h: 0.8 });
  return g;
}

// A pile of letter sacks, with a label.
export function buildSackPile(parent, label, p, r = 0) {
  const g = group(parent, { p, r: [0, r, 0] });
  const burlap = mat("#b8915e", { roughness: 0.95 });
  const rope = mat("#7a5532", { roughness: 0.9 });
  const spots = [[-1.3, 0, 0, 1], [1.2, 0, 0.2, 1.05], [0, 0, -0.9, 0.95], [0, 1.55, -0.2, 0.85]];
  const SACK_PROFILE = [[0.05, 0], [0.8, 0.12], [1.02, 0.7], [0.92, 1.35], [0.5, 1.8], [0.32, 1.95], [0.42, 2.2], [0.3, 2.3]];
  const sackGeo = lathe(SACK_PROFILE, 18);
  let frontSack = null;
  for (const [x, y, z, s] of spots) {
    const sack = group(g, { p: [x, y, z], s, r: [0, x, (x % 2) * 0.1] });
    frontSack ??= sack;
    mesh(sackGeo, burlap, { parent: sack, receive: true });
    mesh(G.torus(0.3, Math.PI * 2, 14), rope, { p: [0, 1.92, 0], s: [0.36, 0.36, 0.36], r: [Math.PI / 2, 0, 0], parent: sack });
    for (let i = 0; i < 3; i++) {
      const env = mesh(G.box(), mat("#f6ecd6"), { p: [(i - 1) * 0.12, 2.25 + i * 0.04, (i % 2) * 0.06], s: [0.5, 0.36, 0.03], r: [0.2 * (i - 1), (i - 1) * 0.6, 0.3 * (i - 1)], parent: sack });
      env.castShadow = false;
    }
  }
  contactShadow(g, 5.5, 3.5, 0.45);
  // The label is moulded onto the front sack's cloth: a band of cone that follows the lathe profile
  // (a hair outside it), parented to that sack so it leans and sits with it.
  const front = frontSack;
  // the sack is a smoothed lathe: take the radius from the same smoothed curve
  const curve = new THREE.SplineCurve(SACK_PROFILE.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y))).getPoints(SACK_PROFILE.length * 6);
  const radiusAt = (y) => {
    for (let i = 1; i < curve.length; i++) {
      const a = curve[i - 1], b = curve[i];
      if (y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y) && a.y !== b.y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
    }
    return 1;
  };
  const y0 = 1.0, y1 = 1.5, arc = 1.4;
  const band = new THREE.CylinderGeometry(radiusAt(y1) + 0.04, radiusAt(y0) + 0.04, y1 - y0, 24, 1, true, -arc / radiusAt((y0 + y1) / 2) / 2, arc / radiusAt((y0 + y1) / 2));
  const lab = new THREE.Mesh(band, new THREE.MeshStandardMaterial({ map: labelTexture(label, { w: 512, h: 160, bg: "#f6ecd6", border: "#8a5a2b", fg: "#4a2a14" }), roughness: 0.8, side: THREE.DoubleSide }));
  lab.position.y = (y0 + y1) / 2;
  lab.rotation.y = -front.rotation.y;
  front.add(lab);
  return g;
}

export function buildHubBoard(parent, title, subtitle, picks, p, r = 0) {
  const g = group(parent, { p, r: [0, r, 0] });
  const frame = mat("#5e3a24", { roughness: 0.75 });
  mesh(roundedBox(6.8, 4.4, 0.25, 0.1), frame, { p: [0, 0, -0.14], parent: g });
  const board = new THREE.Mesh(G.plane(), new THREE.MeshStandardMaterial({ map: hubTexture(title, subtitle, picks), roughness: 0.85 }));
  board.scale.set(6.4, 4, 1);
  g.add(board);
  // fairy lights along the top
  const cols = ["#ff5a5a", "#ffc93a", "#4ade80"];
  for (let i = 0; i < 11; i++) {
    const x = -3.2 + i * 0.64;
    const c = cols[i % 3];
    mesh(G.sphere(8), mat(c, { emissive: c, emissiveIntensity: 2.4 }), { p: [x, 2.3 - Math.sin((i / 10) * Math.PI) * 0.3, 0.1], s: [0.1, 0.13, 0.1], parent: g, shadow: false });
  }
  return g;
}

// ---- the machine room: GPUs and the small golden machine, gift-wrapped --------------------------
function fan(parent, p, r) {
  const f = group(parent, { p });
  mesh(G.cyl(20), mat("#2b2f36"), { s: [r, 0.06, r], r: [Math.PI / 2, 0, 0], parent: f, shadow: false });
  const blades = group(f, { p: [0, 0, 0.05] });
  for (let i = 0; i < 7; i++) {
    const b = mesh(G.box(), mat("#5a6270"), { s: [r * 0.85, r * 0.26, 0.02], parent: blades, shadow: false });
    b.geometry = G.box();
    b.position.set(Math.cos((i / 7) * Math.PI * 2) * r * 0.42, Math.sin((i / 7) * Math.PI * 2) * r * 0.42, 0);
    b.rotation.set(0.4, 0, (i / 7) * Math.PI * 2);
  }
  mesh(G.cyl(12), mat("#8a93a3"), { p: [0, 0, 0.08], s: [r * 0.25, 0.05, r * 0.25], r: [Math.PI / 2, 0, 0], parent: f, shadow: false });
  // tinsel around the fan
  mesh(G.torus(0.12, Math.PI * 2, 28), mat("#ffd84a", { metalness: 0.7, roughness: 0.25, emissive: "#a07010", emissiveIntensity: 0.3 }), { p: [0, 0, 0.1], s: r * 1.02, parent: f, shadow: false });
  return blades;
}

// A happy face on a flat front (eyes with a shine, rosy cheeks, a big smile), `size` ≈ face width.
export function flatFace(parent, p, size = 1) {
  const f = group(parent, { p, s: size });
  for (const side of [-1, 1]) {
    const e = group(f, { p: [side * 0.26, 0.12, 0] });
    mesh(G.sphere(12), mat("#1d1d2b"), { s: [0.1, 0.13, 0.05], parent: e, shadow: false });
    mesh(G.sphere(8), mat("#ffffff", { basic: true }), { p: [0.035, 0.05, 0.04], s: 0.035, parent: e, shadow: false });
    mesh(G.sphere(10), mat("#ff8f8f", { roughness: 0.8 }), { p: [side * 0.42, -0.06, 0], s: [0.1, 0.06, 0.02], parent: f, shadow: false });
  }
  mesh(G.torus(0.22, Math.PI, 16), mat("#1d1d2b"), { p: [0, -0.02, 0], s: [0.2, 0.17, 0.06], r: [0, 0, Math.PI], parent: f, shadow: false });
  return f;
}

export function buildGpu(parent, p, r = 0) {
  const g = group(parent, { p, r: [0, r, 0] });
  mesh(roundedBox(3.2, 1.1, 0.6, 0.1), mat("#2e3238", { metalness: 0.45, roughness: 0.35 }), { parent: g });
  mesh(roundedBox(3.0, 0.08, 0.08, 0.03), mat("#8af0a8", { emissive: "#3fe080", emissiveIntensity: 2.2 }), { p: [0, 0.56, 0.2], parent: g, shadow: false });
  const blades = [-0.8, 0.8].map((x) => fan(g, [x, 0, 0.31], 0.45));
  // red ribbons and a bow
  const red = mat("#d42a35", { roughness: 0.45 });
  mesh(G.box(), red, { p: [-1.32, 0, 0], s: [0.18, 1.16, 0.66], parent: g });
  mesh(G.box(), red, { p: [0, -0.42, 0], s: [3.26, 0.16, 0.66], parent: g });
  bow("#d42a35", 0.85, g, [-1.32, 0.62, 0.1]);
  // a friendly face between the fans, and green tinsel along the top
  const plate = mesh(G.rbox(0.2), mat("#fff3d6", { roughness: 0.6 }), { p: [0, 0.18, 0.34], s: [0.62, 0.5, 0.05], parent: g, shadow: false });
  void plate;
  flatFace(g, [0, 0.18, 0.37], 0.62);
  mesh(G.torus(0.2, Math.PI * 2, 10), mat("#3fd06a", { metalness: 0.5, roughness: 0.3, emissive: "#0f6a30", emissiveIntensity: 0.4 }), { p: [0, 0.62, 0.25], s: [1.55, 0.12, 0.12], r: [0, Math.PI / 2, 0], parent: g, shadow: false });
  return { group: g, blades };
}

export function buildSpark(parent, p, r = 0) {
  const g = group(parent, { p, r: [0, r, 0] });
  const goldBody = new THREE.MeshStandardMaterial({ color: "#f0c04a", metalness: 0.85, roughness: 0.25, emissive: "#6a4a10", emissiveIntensity: 0.35 });
  mesh(roundedBox(1.5, 0.55, 1.5, 0.12), goldBody, { parent: g });
  const front = new THREE.Mesh(G.plane(), new THREE.MeshStandardMaterial({ map: grilleTexture(), metalness: 0.6, roughness: 0.35 }));
  front.scale.set(1.36, 0.42, 1);
  front.position.set(0, 0, 0.76);
  g.add(front);
  const led = mesh(G.sphere(8), mat("#7dffb0", { emissive: "#3fe080", emissiveIntensity: 2 }), { p: [0.55, -0.12, 0.78], s: 0.045, parent: g, shadow: false });
  ribbonBox(g, 1.5, 0.55, 1.5, "#e5343a", 0.8);
  flatFace(g, [-0.36, 0.02, 0.79], 0.5);
  // two small bows on the front corners, like a present
  bow("#e5343a", 0.35, g, [0.62, 0.3, 0.72]);
  bow("#2fa35a", 0.3, g, [-0.66, 0.3, 0.72]);
  return { group: g, led };
}

// ---- baubles and garlands ----------------------------------------------------------------------
export function buildBaubles(parent, spots, top = 20) {
  // spots: [x, y, z, colorIndex, size]
  const colors = ["#e5343a", "#2fa35a", "#ffc21e"];
  const out = [];
  colors.forEach((c, ci) => {
    const list = spots.filter((s) => s[3] === ci);
    if (!list.length) return;
    const m = new THREE.InstancedMesh(G.sphere(16), new THREE.MeshStandardMaterial({ map: baubleTexture(c), roughness: 0.25, metalness: 0.15 }), list.length);
    const caps = new THREE.InstancedMesh(G.cyl(10), gold(), list.length);
    const strings = new THREE.InstancedMesh(G.cyl(4), mat("#e8d7b0"), list.length);
    const d = new THREE.Object3D();
    list.forEach(([x, y, z, , s, yaw], i) => {
      d.position.set(x, y, z);
      d.rotation.set(0, yaw ?? 0, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      d.position.set(x, y + s * 1.02, z);
      d.scale.set(s * 0.3, s * 0.25, s * 0.3);
      d.updateMatrix();
      caps.setMatrixAt(i, d.matrix);
      const len = Math.max(0.2, top - (y + s));
      d.position.set(x, y + s + len / 2, z);
      d.scale.set(0.03, len, 0.03);
      d.updateMatrix();
      strings.setMatrixAt(i, d.matrix);
    });
    m.castShadow = true;
    parent.add(m, caps, strings);
    out.push(m);
  });
  return out;
}

export function buildGarland(parent, a, b, sag = 1.2, lights = 14) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const mid = A.clone().lerp(B, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.22, 7), mat("#1f7a43", { roughness: 0.9, flatShading: true }));
  parent.add(tube);
  const bulbs = new THREE.InstancedMesh(G.sphere(8), new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.3, roughness: 0.3 }), lights);
  const d = new THREE.Object3D();
  const cols = ["#ff5050", "#ffd21e", "#5ae08a", "#7ab8ff"];
  for (let i = 0; i < lights; i++) {
    const p = curve.getPoint((i + 0.5) / lights);
    d.position.set(p.x, p.y - 0.25, p.z);
    d.scale.setScalar(0.13);
    d.updateMatrix();
    bulbs.setMatrixAt(i, d.matrix);
    bulbs.setColorAt(i, new THREE.Color(cols[i % cols.length]));
  }
  parent.add(bulbs);
  return { tube, bulbs };
}

// ---- toys (the machine's output) ----------------------------------------------------------------
export function buildToy(id) {
  const g = new THREE.Group();
  g.name = `toy:${id}`;
  const red = mat("#e5343a"), green = mat("#2fa35a"), yellow = mat("#ffd21e"), dark = mat("#3a3a40");
  const wheel = (p) => mesh(G.cyl(14), yellow, { p, s: [0.18, 0.1, 0.18], r: [0, 0, Math.PI / 2], parent: g });
  const teddy = () => {
    const brown = mat("#c8884c"), dk = mat("#a86a35"), muzzle = mat("#f1d3a8");
    mesh(G.sphere(16), brown, { p: [0, 0.32, 0], s: [0.3, 0.32, 0.26], parent: g });
    const head = group(g, { p: [0, 0.78, 0.02] });
    mesh(G.sphere(16), brown, { s: 0.25, parent: head });
    for (const s of [-1, 1]) mesh(G.sphere(10), dk, { p: [s * 0.19, 0.18, 0], s: 0.09, parent: head });
    mesh(G.sphere(10), muzzle, { p: [0, -0.06, 0.2], s: [0.11, 0.08, 0.07], parent: head });
    mesh(G.sphere(6), black(), { p: [0, -0.03, 0.27], s: 0.03, parent: head });
    addFace(head, 0.25, { eyeY: 0.22, spread: 0.33, smileY: -0.38, smile: 0.18, cheeks: false });
    for (const s of [-1, 1]) {
      mesh(G.sphere(10), brown, { p: [s * 0.28, 0.42, 0.05], s: [0.09, 0.15, 0.09], r: [0, 0, s * 0.6], parent: g });
      mesh(G.sphere(10), brown, { p: [s * 0.15, 0.06, 0.12], s: [0.1, 0.08, 0.14], parent: g });
    }
    mesh(G.torus(0.3, Math.PI * 2, 14), red, { p: [0, 0.58, 0], s: [0.17, 0.17, 0.2], r: [Math.PI / 2, 0, 0], parent: g });
    return head;
  };
  switch (id) {
    case "train":
      mesh(G.rbox(0.1), red, { p: [-0.1, 0.3, 0], s: [0.8, 0.3, 0.45], parent: g });
      mesh(G.rbox(0.1), green, { p: [0.25, 0.58, 0], s: [0.35, 0.5, 0.45], parent: g });
      mesh(G.cyl(12), dark, { p: [-0.35, 0.6, 0], s: [0.08, 0.3, 0.08], parent: g });
      for (const x of [-0.35, 0, 0.3]) for (const z of [-0.25, 0.25]) wheel([x, 0.15, z]);
      break;
    case "teddy":
      teddy();
      break;
    case "teddy_with_propeller": {
      const head = teddy();
      mesh(G.cyl(8), dark, { p: [0, 0.3, 0], s: [0.02, 0.12, 0.02], parent: head });
      const prop = group(head, { p: [0, 0.37, 0], name: "propeller" });
      mesh(G.box(), red, { p: [0.2, 0, 0], s: [0.4, 0.02, 0.08], parent: prop });
      mesh(G.box(), yellow, { p: [-0.2, 0, 0], s: [0.4, 0.02, 0.08], parent: prop });
      g.userData.spin = prop;
      break;
    }
    case "robot": {
      const grey = mat("#8fa8bd", { metalness: 0.3, roughness: 0.4 });
      mesh(G.rbox(0.1), grey, { p: [0, 0.38, 0], s: [0.5, 0.5, 0.36], parent: g });
      const head = group(g, { p: [0, 0.82, 0] });
      mesh(G.rbox(0.1), mat("#b4c8d8", { metalness: 0.2, roughness: 0.4 }), { s: [0.42, 0.34, 0.34], parent: head });
      for (const s of [-1, 1]) mesh(G.sphere(10), mat("#ffd21e", { emissive: "#ffb000", emissiveIntensity: 0.8 }), { p: [s * 0.1, 0.03, 0.17], s: 0.055, parent: head });
      mesh(G.torus(0.25, Math.PI, 12), black(), { p: [0, -0.07, 0.17], s: 0.07, r: [0, 0, Math.PI], parent: head });
      mesh(G.cyl(8), dark, { p: [0, 0.24, 0], s: [0.02, 0.15, 0.02], parent: head });
      mesh(G.sphere(8), red, { p: [0, 0.33, 0], s: 0.05, parent: head });
      mesh(G.box(), red, { p: [0, 0.4, 0.19], s: [0.2, 0.12, 0.02], parent: g });
      for (const s of [-1, 1]) {
        mesh(G.capsule(0.6), grey, { p: [s * 0.32, 0.4, 0], s: 0.06, r: [0, 0, s * 0.3], parent: g });
        mesh(G.cyl(10), dark, { p: [s * 0.12, 0.06, 0], s: [0.08, 0.14, 0.08], parent: g });
      }
      break;
    }
    case "rocket": {
      const body = mat("#f4f1ea");
      mesh(G.cyl(16), body, { p: [0, 0.45, 0], s: [0.18, 0.6, 0.18], parent: g });
      mesh(G.cone(16), red, { p: [0, 0.9, 0], s: [0.18, 0.32, 0.18], parent: g });
      mesh(G.sphere(12), mat("#5ab4e5", { roughness: 0.2 }), { p: [0, 0.55, 0.16], s: [0.07, 0.07, 0.04], parent: g });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        mesh(G.box(), red, { p: [Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2], s: [0.16, 0.24, 0.03], r: [0, -a, 0], parent: g });
      }
      mesh(G.cone(12), mat("#ffb21e", { emissive: "#ff7a00", emissiveIntensity: 0.8 }), { p: [0, 0.08, 0], s: [0.12, 0.2, 0.12], r: [Math.PI, 0, 0], parent: g, shadow: false });
      break;
    }
    case "drum":
      mesh(G.cyl(20), red, { p: [0, 0.3, 0], s: [0.38, 0.42, 0.38], parent: g });
      mesh(G.cyl(20), mat("#fff3dc"), { p: [0, 0.52, 0], s: [0.37, 0.03, 0.37], parent: g });
      for (const y of [0.1, 0.5]) mesh(G.torus(0.12, Math.PI * 2, 24), yellow, { p: [0, y, 0], s: 0.38, r: [Math.PI / 2, 0, 0], parent: g });
      for (const s of [-1, 1]) {
        mesh(G.cyl(6), mat("#c8884c"), { p: [s * 0.15, 0.66, 0.05], s: [0.02, 0.4, 0.02], r: [0.3, 0, s * 0.9], parent: g });
        mesh(G.sphere(8), mat("#fff3dc"), { p: [s * 0.32, 0.78, 0.1], s: 0.045, parent: g });
      }
      break;
    case "kite": {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.5);
      sh.lineTo(0.32, 0.1);
      sh.lineTo(0, -0.4);
      sh.lineTo(-0.32, 0.1);
      sh.closePath();
      mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }), green, { p: [0, 0.75, 0], parent: g });
      mesh(G.box(), yellow, { p: [0, 0.8, 0.045], s: [0.03, 0.9, 0.01], parent: g });
      mesh(G.box(), yellow, { p: [0, 0.85, 0.045], s: [0.64, 0.03, 0.01], parent: g });
      for (let i = 0; i < 4; i++) mesh(G.sphere(8), i % 2 ? red : yellow, { p: [Math.sin(i) * 0.08, 0.28 - i * 0.1, 0.02], s: 0.045, parent: g });
      break;
    }
    case "car":
      mesh(G.rbox(0.12), red, { p: [0, 0.26, 0], s: [0.9, 0.26, 0.48], parent: g });
      mesh(G.rbox(0.12), red, { p: [-0.05, 0.46, 0], s: [0.46, 0.24, 0.44], parent: g });
      mesh(G.box(), mat("#bfe4ff", { roughness: 0.15 }), { p: [0.15, 0.46, 0], s: [0.06, 0.16, 0.38], parent: g });
      for (const x of [-0.28, 0.28]) for (const z of [-0.25, 0.25]) mesh(G.cyl(14), dark, { p: [x, 0.13, z], s: [0.13, 0.08, 0.13], r: [Math.PI / 2, 0, 0], parent: g });
      break;
    case "doll": {
      mesh(G.cone(16), red, { p: [0, 0.3, 0], s: [0.3, 0.6, 0.3], parent: g });
      const head = group(g, { p: [0, 0.76, 0] });
      mesh(G.sphere(14), mat("#f6d3b0"), { s: 0.18, parent: head });
      mesh(G.sphere(14, 0.5), yellow, { p: [0, 0.04, -0.02], s: [0.2, 0.18, 0.2], parent: head });
      addFace(head, 0.18, { eyeY: 0.0, smileY: -0.35 });
      mesh(G.sphere(8), yellow, { p: [-0.18, -0.05, -0.02], s: [0.06, 0.12, 0.06], parent: head });
      mesh(G.sphere(8), yellow, { p: [0.18, -0.05, -0.02], s: [0.06, 0.12, 0.06], parent: head });
      break;
    }
    case "giant_rubber_duck": {
      mesh(G.sphere(18), yellow, { p: [0, 0.34, 0], s: [0.44, 0.34, 0.36], parent: g });
      const head = group(g, { p: [0.22, 0.78, 0] });
      mesh(G.sphere(16), yellow, { s: 0.24, parent: head });
      mesh(G.sphere(12), mat("#ff8a1e"), { p: [0.22, -0.03, 0], s: [0.14, 0.05, 0.12], parent: head });
      for (const s of [-1, 1]) mesh(G.sphere(8), black(), { p: [0.13, 0.08, s * 0.14], s: 0.035, parent: head });
      mesh(G.sphere(10), yellow, { p: [-0.4, 0.5, 0], s: [0.12, 0.08, 0.1], r: [0, 0, 0.6], parent: g });
      g.scale.setScalar(1.5);
      break;
    }
    case "sock_with_wheels":
      mesh(G.capsule(1.2), green, { p: [-0.12, 0.6, 0], s: 0.17, parent: g });
      mesh(G.capsule(1), green, { p: [0.08, 0.27, 0], s: 0.17, r: [0, 0, Math.PI / 2], parent: g });
      mesh(G.cyl(14), mat("#fff3dc"), { p: [-0.12, 0.98, 0], s: [0.18, 0.12, 0.18], parent: g });
      for (const x of [-0.12, 0.3]) for (const z of [-0.18, 0.18]) mesh(G.cyl(12), dark, { p: [x, 0.1, z], s: [0.1, 0.06, 0.1], r: [Math.PI / 2, 0, 0], parent: g });
      break;
    case "square_ball":
      mesh(G.rbox(0.18), red, { p: [0, 0.35, 0], s: 0.6, parent: g });
      mesh(G.box(), mat("#fff3dc"), { p: [0, 0.35, 0], s: [0.62, 0.08, 0.62], parent: g });
      mesh(G.box(), mat("#fff3dc"), { p: [0, 0.35, 0], s: [0.08, 0.62, 0.62], parent: g });
      break;
    default:
      mesh(G.rbox(0.1), red, { p: [0, 0.3, 0], s: 0.6, parent: g });
      ribbonBox(group(g, { p: [0, 0.3, 0] }), 0.6, 0.6, 0.6, "#ffd21e", 0.5);
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

// ---- presents -----------------------------------------------------------------------------------
const PRESENT_COLORS = ["#5ab4e5", "#ff8fc8", "#9b6be0", "#f39a3c", "#3fc1b0"];
export function buildPresent(size, i = 0, dotsTex) {
  const s = [0.62, 0.86, 1.1][Math.max(0, Math.min(2, size - 1))];
  const color = PRESENT_COLORS[i % PRESENT_COLORS.length];
  const g = new THREE.Group();
  const side = mat(color, { roughness: 0.55 });
  const front = dotsTex ? new THREE.MeshStandardMaterial({ map: dotsTex(size, color), roughness: 0.55 }) : side;
  mesh(G.box(), [side, side, side, side, front, front], { s, parent: g });
  ribbonBox(g, s, s, s, "#fff3c4", s * 0.8);
  g.userData.size = s;
  return g;
}

export function buildWrappedBox(pick, s = 0.6) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ map: paperTexture(pick), roughness: 0.5 });
  mesh(G.box(), m, { s, parent: g });
  ribbonBox(g, s, s, s, "#fff3c4", s * 0.7);
  return g;
}

// ---- the sleigh -----------------------------------------------------------------------------------
// The sleigh: lacquered red body with a swan curl at the front, gold trim and scrolls, a padded
// green bench, curled gold runners, two lanterns. Front is -z (the reindeer), back is +z (the
// balance level). The flags stand at the back corners; presents go on the floor (slots).
export function buildSleigh(picks) {
  const root = new THREE.Group();
  root.name = "sleigh";
  const tilt = group(root, { name: "tilt" });
  const lacquer = new THREE.MeshPhysicalMaterial({ color: "#b81c2a", roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18 });
  addRim(lacquer, 0.5);
  const goldM = mat("#e9b44c", { metalness: 0.85, roughness: 0.26 });
  const velvet = mat("#2a5c44", { roughness: 0.9 });
  const V = (z, y) => new THREE.Vector2(z, y);
  // the side panels: one profile (z, y), extruded in x
  const shape = new THREE.Shape();
  shape.moveTo(2.35, 0.8);
  shape.lineTo(2.45, 2.0);
  shape.quadraticCurveTo(2.5, 2.4, 2.12, 2.32);
  shape.quadraticCurveTo(0.6, 1.95, -1.0, 2.12);
  shape.quadraticCurveTo(-2.4, 2.3, -2.8, 3.1);
  shape.quadraticCurveTo(-3.0, 3.62, -3.45, 3.38);
  shape.quadraticCurveTo(-3.68, 3.08, -3.28, 2.94);
  shape.quadraticCurveTo(-3.1, 1.7, -2.6, 0.8);
  shape.lineTo(2.35, 0.8);
  const side = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 16 });
  side.rotateY(-Math.PI / 2);
  for (const sx of [-1, 1]) {
    const g = side.clone();
    g.translate(sx > 0 ? 1.62 : -1.42, 0, 0);
    mesh(g, lacquer, { parent: tilt, receive: true });
    // gold trim along the top edge and the curl
    const edge = [V(2.12, 2.36), V(1.0, 2.06), V(-1.0, 2.18), V(-2.3, 2.5), V(-2.82, 3.16), V(-3.1, 3.52), V(-3.45, 3.44), V(-3.62, 3.12), V(-3.3, 2.98)];
    const curve = new THREE.CatmullRomCurve3(edge.map((v) => new THREE.Vector3(sx * 1.66, v.y, v.x)));
    mesh(new THREE.TubeGeometry(curve, 64, 0.06, 8), goldM, { parent: tilt });
    // a gold scroll and a holly sprig on the flank
    const flank = group(tilt, { p: [sx * 1.68, 1.45, -0.6], r: [0, sx * Math.PI / 2, 0] });
    mesh(G.torus(0.12, Math.PI * 1.5, 24), goldM, { s: 0.42, parent: flank });
    mesh(G.torus(0.14, Math.PI * 1.5, 18), goldM, { p: [0.62, 0.12, 0], s: 0.22, r: [0, 0, Math.PI], parent: flank });
    mesh(G.torus(0.14, Math.PI * 1.5, 18), goldM, { p: [-0.62, 0.12, 0], s: 0.22, r: [0, 0, Math.PI / 2], parent: flank });
    for (const a of [-0.6, 0.6]) mesh(G.sphere(10), mat("#2a6a42", { roughness: 0.6 }), { p: [Math.sin(a) * 0.22 + 1.5, 0.3, 0.05], s: [0.22, 0.09, 0.05], r: [0, 0, a], parent: flank, shadow: false });
    for (const [x, y] of [[1.45, 0.36], [1.55, 0.3], [1.5, 0.24]]) mesh(G.sphere(8), mat("#d42a35", { roughness: 0.4 }), { p: [x, y, 0.09], s: 0.06, parent: flank, shadow: false });
    // runner: a gold tube curled at both ends, on three struts
    const run = new THREE.CatmullRomCurve3([
      [1.3, 2.78, 0.62], [1.3, 3.05, 0.42], [1.3, 2.95, 0.18], [1.3, 2.4, 0.1], [1.3, 0, 0.1], [1.3, -2.8, 0.1],
      [1.3, -3.55, 0.35], [1.3, -3.85, 0.95], [1.3, -3.7, 1.5], [1.3, -3.3, 1.55], [1.3, -3.2, 1.22], [1.3, -3.42, 1.1],
    ].map(([x, z, y]) => new THREE.Vector3(sx * x, y, z)));
    mesh(new THREE.TubeGeometry(run, 96, 0.1, 10), goldM, { parent: tilt });
    for (const z of [-2.0, 0.0, 1.9]) {
      mesh(G.cyl(10), goldM, { p: [sx * 1.38, 0.45, z], s: [0.065, 0.72, 0.065], r: [0, 0, sx * 0.12], parent: tilt });
      mesh(G.sphere(10), goldM, { p: [sx * 1.43, 0.82, z], s: 0.11, parent: tilt, shadow: false });
    }
  }
  // the hull, the back and the front dash
  mesh(roundedBox(3.1, 0.42, 5.0, 0.14), lacquer, { p: [0, 1.0, -0.2], parent: tilt, receive: true });
  mesh(roundedBox(3.1, 1.0, 0.22, 0.08), lacquer, { p: [0, 1.72, 2.28], parent: tilt });
  mesh(G.cyl(10), goldM, { p: [0, 2.24, 2.3], s: [0.07, 3.2, 0.07], r: [0, 0, Math.PI / 2], parent: tilt });
  mesh(roundedBox(3.1, 1.5, 0.24, 0.1), lacquer, { p: [0, 2.05, -2.85], r: [-0.18, 0, 0], parent: tilt });
  mesh(G.cyl(10), goldM, { p: [0, 2.82, -2.98], s: [0.07, 3.2, 0.07], r: [0, 0, Math.PI / 2], parent: tilt });
  mesh(G.box(), mat("#7a4a2c", { roughness: 0.7 }), { p: [0, 1.55, -0.2], s: [2.95, 0.04, 4.9], parent: tilt, receive: true, shadow: false });
  // the padded bench: seat, backrest, gold buttons
  mesh(roundedBox(2.8, 0.36, 0.95, 0.16), velvet, { p: [0, 1.78, -2.1], parent: tilt, receive: true });
  mesh(roundedBox(2.8, 0.95, 0.3, 0.14), velvet, { p: [0, 2.3, -1.48], r: [0.16, 0, 0], parent: tilt, receive: true });
  for (const x of [-0.9, 0, 0.9]) mesh(G.sphere(8), goldM, { p: [x, 2.35, -1.66], s: 0.06, parent: tilt, shadow: false });
  mesh(G.cyl(10), goldM, { p: [0, 2.8, -1.4], s: [0.06, 2.9, 0.06], r: [0, 0, Math.PI / 2], parent: tilt, shadow: false });
  // two lanterns hanging from the front curls
  const glass = mat("#ffe7b0", { emissive: "#ffb24a", emissiveIntensity: 2.6, roughness: 0.3 });
  const iron = mat("#2b2522", { metalness: 0.5, roughness: 0.45 });
  for (const sx of [-1, 1]) {
    const l = group(tilt, { p: [sx * 1.72, 2.62, -3.3] });
    mesh(G.cyl(6), goldM, { p: [0, 0.4, 0], s: [0.02, 0.4, 0.02], parent: l, shadow: false });
    mesh(roundedBox(0.3, 0.06, 0.3, 0.02), iron, { p: [0, 0.18, 0], parent: l, shadow: false });
    mesh(G.box(), glass, { s: [0.22, 0.32, 0.22], parent: l, shadow: false });
    mesh(roundedBox(0.3, 0.06, 0.3, 0.02), iron, { p: [0, -0.18, 0], parent: l, shadow: false });
    mesh(G.cone(4), iron, { p: [0, 0.3, 0], s: [0.22, 0.18, 0.22], r: [0, Math.PI / 4, 0], parent: l, shadow: false });
    const glow = glowSprite("#ffb050", 1.3, 0.5);
    l.add(glow);
  }
  tilt.traverse((m) => {
    if (m.isMesh && m.castShadow !== false && !m.material.emissiveIntensity) m.castShadow = true;
  });
  // flags: left = the first pick (red), right = the last (yellow)
  const flags = [];
  [["left", picks[0]], ["right", picks[picks.length - 1]]].forEach(([side, pick]) => {
    if (!pick) return;
    const s = side === "left" ? -1 : 1;
    const f = group(tilt, { p: [s * 1.62, 2.3, 2.3], name: `flag:${side}` });
    mesh(G.cyl(8), goldM, { p: [0, 1.0, 0], s: [0.06, 2.0, 0.06], parent: f });
    mesh(G.sphere(10), goldM, { p: [0, 2.05, 0], s: 0.1, parent: f, shadow: false });
    const cloth = group(f, { p: [0, 1.6, 0] });
    mesh(G.circle(32), mat(pick.color, { side: THREE.DoubleSide }), { s: 1.35, parent: cloth, p: [0, 0, 0.02] });
    mesh(G.torus(0.04, Math.PI * 2, 40), goldM, { s: 0.68, p: [0, 0, 0.03], parent: cloth, shadow: false });
    badge(pick, 0.95, cloth, [0, 0, 0.06]);
    f.userData.pick = pick.id;
    flags.push(f);
  });
  // the balance level: a smiling bubble at the back
  const level = group(tilt, { p: [0, 1.75, 2.44] });
  mesh(roundedBox(1.4, 0.5, 0.1, 0.05), goldM, { p: [0, 0, -0.03], parent: level });
  mesh(roundedBox(1.3, 0.42, 0.12, 0.05), mat("#fff6e0"), { parent: level });
  const bubble = mesh(G.sphere(12), mat("#7fe08e", { emissive: "#2fa35a", emissiveIntensity: 0.5 }), { p: [0, 0, 0.08], s: [0.16, 0.16, 0.06], parent: level, shadow: false });
  // load slots
  const slots = { left: [], right: [] };
  for (const [side, s] of [["left", -1], ["right", 1]])
    for (const z of [1.35, 0.25])
      for (const x of [0.5, 1.1]) slots[side].push({ x: s * x, z, h: 1.6, items: [] });
  return { group: root, tilt, flags, slots, bubble, level };
}

// A reindeer: a round brown body with a cream chest, slim legs with dark hooves, a big head with
// big eyes and a soft muzzle, velvet ears, branching antlers, a scarf.
export function buildReindeer(o = {}) {
  const g = new THREE.Group();
  const T = (c, x = {}) => mat(c, { rim: true, roughness: 0.62, ...x });
  const brown = T(o.color ?? "#9a5f37"), light = T("#efdcbc"), dark = T("#4a2c1a", { roughness: 0.4 });
  const body = group(g, { p: [0, 1.3, 0], name: "body" });
  mesh(G.capsule(0.9), brown, { s: [0.56, 0.6, 0.56], r: [Math.PI / 2, 0, 0], parent: body });
  mesh(G.sphere(16), light, { p: [0, -0.06, 0.5], s: [0.42, 0.44, 0.36], parent: body });
  mesh(G.sphere(12), light, { p: [0, 0.22, -0.78], s: [0.16, 0.2, 0.12], parent: body });
  const legs = [];
  for (const x of [-0.27, 0.27])
    for (const z of [-0.5, 0.5]) {
      const leg = group(g, { p: [x, 1.08, z] });
      mesh(G.sphere(12), brown, { p: [0, -0.05, 0], s: [0.17, 0.24, 0.2], parent: leg });
      mesh(G.cyl(10, 0.75), brown, { p: [0, -0.5, 0], s: [0.11, 0.84, 0.11], parent: leg });
      mesh(G.cyl(10, 0.85), dark, { p: [0, -0.98, 0], s: [0.1, 0.16, 0.1], parent: leg });
      legs.push(leg);
    }
  const neck = group(g, { p: [0, 1.62, 0.62] });
  mesh(G.cyl(12, 0.8), brown, { p: [0, 0.28, 0.06], s: [0.24, 0.62, 0.24], r: [0.3, 0, 0], parent: neck });
  const head = group(neck, { p: [0, 0.74, 0.2], name: "head" });
  mesh(G.sphere(20), brown, { s: [0.4, 0.38, 0.4], parent: head });
  mesh(G.sphere(16), light, { p: [0, -0.15, 0.3], s: [0.25, 0.19, 0.22], parent: head });
  mesh(G.sphere(12), o.nose ?? dark, { p: [0, -0.06, 0.52], s: [0.1, 0.085, 0.08], parent: head });
  const face = addFace(head, 0.4, { eyeY: 0.22, spread: 0.4, eyeSize: 0.18, smileY: -0.5, smile: 0.15, cheeks: true });
  face.group.position.z = 0.02;
  const antlerM = T("#e2c08a", { roughness: 0.7 });
  for (const s of [-1, 1]) {
    mesh(G.sphere(10), brown, { p: [s * 0.4, 0.14, -0.08], s: [0.2, 0.08, 0.1], r: [0, s * 0.3, s * 0.55], parent: head });
    mesh(G.sphere(8), T("#f2b8a8"), { p: [s * 0.43, 0.15, -0.04], s: [0.13, 0.05, 0.05], r: [0, s * 0.3, s * 0.55], parent: head });
    const antler = group(head, { p: [s * 0.18, 0.3, -0.08], r: [-0.1, 0, -s * 0.3] });
    const main = new THREE.CatmullRomCurve3([[0, 0, 0], [s * 0.05, 0.3, -0.02], [s * 0.16, 0.56, -0.06], [s * 0.32, 0.7, -0.05]].map((v) => new THREE.Vector3(...v)));
    mesh(new THREE.TubeGeometry(main, 10, 0.045, 6), antlerM, { parent: antler });
    for (const [t, dx, dy] of [[0.4, -0.16, 0.22], [0.7, 0.04, 0.26]]) {
      const p = main.getPoint(t);
      const b = new THREE.CatmullRomCurve3([p, p.clone().add(new THREE.Vector3(s * dx * 0.5, dy * 0.6, 0)), p.clone().add(new THREE.Vector3(s * dx, dy, 0.02))]);
      mesh(new THREE.TubeGeometry(b, 6, 0.035, 6), antlerM, { parent: antler });
      mesh(G.sphere(6), antlerM, { p: b.getPoint(1).toArray(), s: 0.04, parent: antler });
    }
    mesh(G.sphere(6), antlerM, { p: main.getPoint(1).toArray(), s: 0.05, parent: antler });
  }
  const scarf = T(o.scarf ?? "#e5343a", { roughness: 0.85 });
  mesh(G.torus(0.42, Math.PI * 2, 20), scarf, { p: [0, 0.12, 0.08], s: [0.28, 0.28, 0.3], r: [Math.PI / 2 - 0.3, 0, 0], parent: neck });
  mesh(roundedBox(0.12, 0.36, 0.06, 0.03), scarf, { p: [0.16, -0.08, 0.3], r: [0.3, 0, 0.3], parent: neck });
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return { group: g, head, neck, legs, body, eyes: face.eyes };
}

// The cottages, the flight's and the village's, are in houses.js (#130).
export { buildHouse, buildDecoHouse } from "./houses.js";
let smokeMat = null;
function smokeMaterial() {
  if (!smokeMat) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d");
    const r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,0.9)");
    r.addColorStop(0.5, "rgba(255,255,255,0.45)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = r;
    x.fillRect(0, 0, 64, 64);
    smokeMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: "#d2dbef", transparent: true, opacity: 0.5, depthWrite: false });
  }
  return smokeMat;
}
// A few puffs of smoke above (x, top, z) of `parent`; animate them with `smokeStep`.
export function chimneySmoke(parent, x, top, z, n = 6, size = 1) {
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(smokeMaterial().clone());
    s.position.set(x, top, z);
    parent.add(s);
    puffs.push({ s, t: i / n, x, top, z, size });
  }
  return puffs;
}
export function smokeStep(puffs, dt) {
  for (const p of puffs) {
    p.t = (p.t + dt * 0.28) % 1;
    const t = p.t;
    p.s.position.set(p.x + t * 0.6, p.top + t * 4.2 * p.size, p.z + t * 1.6);
    p.s.scale.setScalar((0.6 + t * 2.4) * p.size);
    p.s.material.opacity = 0.55 * (1 - t) * Math.min(1, t * 6);
  }
}
