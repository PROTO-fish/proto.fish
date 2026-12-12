// Small helpers shared by the decor and the characters: cached materials, meshes, faces.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const cache = new Map();

// The rim light of the characters: a soft fresnel glow on their edges, so they stand out from
// the decor. One set of uniforms for all: the world sets its colour (cool outside, warm inside).
export const RIM = { color: { value: new THREE.Color("#ffe2b8") }, strength: { value: 0.55 } };
export function addRim(m, k = 1) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRimColor = RIM.color;
    sh.uniforms.uRimStrength = RIM.strength;
    sh.uniforms.uRimK = { value: k };
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRimColor; uniform float uRimStrength, uRimK;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n  float rimF = 1.0 - saturate(dot(normal, normalize(vViewPosition)));\n  totalEmissiveRadiance += uRimColor * diffuseColor.rgb * pow(rimF, 2.6) * uRimStrength * uRimK;",
      );
  };
  m.customProgramCacheKey = () => `rim${k}`;
  return m;
}

// A soft, toy-like material (cached by its options). `rim: true` (or a number) adds the rim.
export function mat(color, opts = {}) {
  const key = JSON.stringify([color, opts]);
  if (!cache.has(key)) {
    const { emissive, emissiveIntensity, basic, rim, ...rest } = opts;
    const m = basic
      ? new THREE.MeshBasicMaterial({ color, ...rest })
      : new THREE.MeshStandardMaterial({
          color,
          roughness: 0.62,
          metalness: 0,
          ...(emissive != null ? { emissive, emissiveIntensity: emissiveIntensity ?? 1 } : {}),
          ...rest,
        });
    if (rim && !basic) addRim(m, rim === true ? 1 : rim);
    cache.set(key, m);
  }
  return cache.get(key);
}

export const gold = () => mat("#f2b83a", { metalness: 0.55, roughness: 0.32 });
export const white = () => mat("#fbf7f0");
export const black = () => mat("#1f1a1c", { roughness: 0.35 });

const geos = new Map();
function geo(key, make) {
  if (!geos.has(key)) geos.set(key, make());
  return geos.get(key);
}

export const G = {
  sphere: (seg = 18) => geo(`s${seg}`, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75))),
  box: () => geo("box", () => new THREE.BoxGeometry(1, 1, 1)),
  rbox: (r = 0.12, s = 3) => geo(`rb${r}:${s}`, () => roundedBox(1, 1, 1, r, s)),
  cyl: (seg = 18, top = 1) => geo(`c${seg}:${top}`, () => new THREE.CylinderGeometry(top, 1, 1, seg)),
  cone: (seg = 18) => geo(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg)),
  torus: (tube = 0.25, arc = Math.PI * 2, seg = 24) =>
    geo(`t${tube}:${arc.toFixed(3)}:${seg}`, () => new THREE.TorusGeometry(1, tube, 10, seg, arc)),
  capsule: (len = 1) => geo(`cap${len}`, () => new THREE.CapsuleGeometry(1, len, 6, 14)),
  plane: () => geo("plane", () => new THREE.PlaneGeometry(1, 1)),
  circle: (seg = 32) => geo(`ci${seg}`, () => new THREE.CircleGeometry(0.5, seg)),
};

// A box with rounded edges (unit size, radius relative to 1).
export function roundedBox(w, h, d, r, s = 3) {
  // Inner rounded rectangle, then a bevel of `r` rounds every edge.
  const iw = w - 2 * r, ih = h - 2 * r, c = Math.min(iw, ih) * 0.25;
  const x = -iw / 2 + c, y = -ih / 2 + c, W = iw - 2 * c, H = ih - 2 * c;
  const shape = new THREE.Shape();
  shape.moveTo(x, y - c);
  shape.lineTo(x + W, y - c);
  shape.absarc(x + W, y, c, -Math.PI / 2, 0);
  shape.lineTo(x + W + c, y + H);
  shape.absarc(x + W, y + H, c, 0, Math.PI / 2);
  shape.lineTo(x, y + H + c);
  shape.absarc(x, y + H, c, Math.PI / 2, Math.PI);
  shape.lineTo(x - c, y);
  shape.absarc(x, y, c, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: d - 2 * r,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: s,
    curveSegments: s * 2,
  });
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeVertexNormals();
  return g;
}

// mesh(geometry, material, { p: [x,y,z], s: number | [x,y,z], r: [x,y,z], shadow: bool })
export function mesh(geometry, material, o = {}) {
  const m = new THREE.Mesh(geometry, material);
  if (o.p) m.position.set(...o.p);
  if (o.s != null) Array.isArray(o.s) ? m.scale.set(...o.s) : m.scale.setScalar(o.s);
  if (o.r) m.rotation.set(...o.r);
  if (o.shadow !== false) m.castShadow = true;
  if (o.receive) m.receiveShadow = true;
  if (o.name) m.name = o.name;
  if (o.parent) o.parent.add(m);
  return m;
}

export function group(parent, o = {}) {
  const g = new THREE.Group();
  if (o.p) g.position.set(...o.p);
  if (o.r) g.rotation.set(...o.r);
  if (o.s != null) Array.isArray(o.s) ? g.scale.set(...o.s) : g.scale.setScalar(o.s);
  if (o.name) g.name = o.name;
  if (parent) parent.add(g);
  return g;
}

// A cartoon face on the +z side of a head of radius `r` centred on the group origin: two big
// eyes (white, a dark iris, two catch-lights), a smile, pink cheeks. Returns { eyes: [L, R],
// smile } for blinking. o: spread, eyeY, eyeSize, smile, smileY, mouth (colour), cheeks, open.
export function addFace(parent, r, o = {}) {
  const f = group(parent, { name: "face" });
  const spread = o.spread ?? 0.36;
  const eyeY = o.eyeY ?? 0.15;
  const eyeR = (o.eyeSize ?? 0.13) * r;
  const zOn = (x, y) => Math.sqrt(Math.max(0, 1 - x * x - y * y)) * r;
  const sclera = mat("#fffdf8", { roughness: 0.25 });
  const iris = mat(o.iris ?? "#2a1c18", { roughness: 0.2 });
  const shine = mat("#ffffff", { basic: true });
  const eyes = [-1, 1].map((side) => {
    const x = side * spread, y = eyeY;
    const e = group(f, { p: [x * r, y * r, zOn(x, y) * 0.94] });
    e.rotation.set(-Math.atan2(y * r, zOn(x, y)) * 0.5, Math.atan2(x * r, zOn(x, y)), 0, "YXZ");
    const ball = group(e);
    mesh(G.sphere(16), sclera, { s: [eyeR * 1.0, eyeR * 1.22, eyeR * 0.55], parent: ball, shadow: false });
    mesh(G.sphere(14), iris, { p: [side * -eyeR * 0.08, -eyeR * 0.08, eyeR * 0.32], s: [eyeR * 0.72, eyeR * 0.9, eyeR * 0.36], parent: ball, shadow: false });
    mesh(G.sphere(8), shine, { p: [eyeR * 0.22, eyeR * 0.3, eyeR * 0.64], s: eyeR * 0.24, parent: ball, shadow: false });
    mesh(G.sphere(6), shine, { p: [-eyeR * 0.22, -eyeR * 0.32, eyeR * 0.62], s: eyeR * 0.11, parent: ball, shadow: false });
    return ball;
  });
  const smileR = (o.smile ?? 0.3) * r;
  const sy = (o.smileY ?? -0.12) * r;
  const mouthM = o.mouth ? mat(o.mouth) : mat("#5a1f1c", { roughness: 0.5 });
  let smile;
  if (o.open) {
    // an open smile: a half disc, dark red, with a pink tongue
    smile = group(f, { p: [0, sy, zOn(0, sy / r) * 0.96] });
    smile.rotation.x = -Math.atan2(sy, zOn(0, sy / r));
    const half = new THREE.CircleGeometry(1, 20, Math.PI, Math.PI);
    mesh(half, mouthM, { s: [smileR, smileR * 0.8, 1], parent: smile, shadow: false });
    mesh(new THREE.CircleGeometry(1, 16, Math.PI, Math.PI), mat("#ff8a9a", { roughness: 0.6 }), { p: [0, -smileR * 0.42, 0.005], s: [smileR * 0.55, smileR * 0.36, 1], parent: smile, shadow: false });
  } else {
    smile = mesh(G.torus(0.26, Math.PI * 0.8, 16), mouthM, {
      p: [0, sy, zOn(0, sy / r) * 0.97],
      s: [smileR, smileR, smileR * 0.5],
      r: [0, 0, Math.PI + Math.PI * 0.1],
      parent: f,
      shadow: false,
    });
  }
  if (o.cheeks !== false) {
    const cheek = mat("#ff8fa0", { roughness: 0.9, transparent: true, opacity: 0.75 });
    for (const side of [-1, 1]) {
      const x = side * (spread + 0.16), y = eyeY - 0.27;
      mesh(G.sphere(10), cheek, {
        p: [x * r, y * r, zOn(x, y) * 0.95],
        s: [eyeR * 1.05, eyeR * 0.62, eyeR * 0.3],
        parent: f,
        shadow: false,
      });
    }
  }
  return { group: f, eyes, smile };
}

// A smooth body of revolution from a profile [[radius, y], ...] (bottom to top).
export function lathe(profile, seg = 24) {
  const pts = profile.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y));
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(profile.length * 6), seg);
  g.computeVertexNormals();
  return g;
}

// A soft dark blob on the ground under something (w by d).
let contactMat = null;
export function contactShadow(parent, w, d = w, opacity = 0.55, y = 0.03) {
  if (!contactMat) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(0,0,0,1)");
    r.addColorStop(0.5, "rgba(0,0,0,0.55)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    contactMat = new THREE.MeshBasicMaterial({ map: t, color: "#140a10", transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  const m = new THREE.Mesh(G.plane(), contactMat.clone());
  m.material.opacity = opacity;
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.position.y = y;
  m.renderOrder = 1;
  m.name = "contact";
  parent.add(m);
  return m;
}

// Blink driver: call blink.update(dt) each frame.
export function blinker(eyes) {
  let next = 1 + Math.random() * 3, t = 0;
  return {
    update(dt) {
      t += dt;
      const k = t > next ? Math.min(1, (t - next) / 0.16) : 0;
      const s = k > 0 ? Math.max(0.08, Math.abs(1 - 2 * k)) : 1;
      for (const e of eyes) e.scale.y = s;
      if (k >= 1) {
        t = 0;
        next = 1.5 + Math.random() * 4;
      }
    },
  };
}

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const rand = (a, b) => a + Math.random() * (b - a);

// Static decor in few draw calls: add(geometry, material, { p, s, r }, base?) collects transformed
// copies, flush(parent) merges them into one mesh per material.
export function batch() {
  const parts = new Map();
  const o = new THREE.Object3D();
  const m = new THREE.Matrix4();
  return {
    add(geometry, material, opt = {}, base = null) {
      o.position.set(...(opt.p ?? [0, 0, 0]));
      o.rotation.set(...(opt.r ?? [0, 0, 0]));
      if (opt.s == null) o.scale.set(1, 1, 1);
      else Array.isArray(opt.s) ? o.scale.set(...opt.s) : o.scale.setScalar(opt.s);
      o.updateMatrix();
      m.copy(o.matrix);
      if (base) m.premultiply(base);
      let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      g.applyMatrix4(m);
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(g);
      return this;
    },
    flush(parent, { shadow = false, receive = true } = {}) {
      const out = [];
      for (const [material, list] of parts) {
        const merged = mergeGeometries(list, false);
        list.forEach((g) => g.dispose());
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = shadow;
        mesh.receiveShadow = receive;
        parent.add(mesh);
        out.push(mesh);
      }
      parts.clear();
      return out;
    },
  };
}
