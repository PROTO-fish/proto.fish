// A real Christmas hat: a soft cone that rises and flops over to one side, a thick fur band at the
// base and a fluffy pompom at the tip. Shared by the elves, Santa and Micro Duck.
//
// christmasHat(parent, { color, fur, r, h, bend, material, p, rot, name })
//   → { group, tip, pom }: `tip` holds the upper half of the cone and the pompom and pivots where
//   the two halves meet, so a character can make it sway (a small rotation about z).

import * as THREE from "three";
import { mat, mesh, group } from "./mats.js";

const cache = new Map();
const SPLIT = 0.45; // where the cone is cut in two: the tip sways above it

// The middle line of the hat: up, then over to +x and a little down at the tip.
function spine(r, h, bend) {
  return new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, h * 0.55, 0),
    new THREE.Vector3(h * bend * 0.25, h * 1.02, 0),
    new THREE.Vector3(h * bend, h * (1 - bend * 0.42), 0),
  );
}

// The radius along the cone: full at the band, a soft belly, down to nothing at the pompom.
const radius = (r, t) => r * Math.pow(1 - t, 0.85) * (1 + 0.1 * Math.sin(Math.PI * t));

// The cone from t0 to t1 of the spine, in the frame of the spine's point at t0.
function coneGeometry(r, h, bend, t0, t1) {
  const key = `${r}:${h}:${bend}:${t0}:${t1}`;
  if (cache.has(key)) return cache.get(key);
  const curve = spine(r, h, bend);
  const rings = 16, around = 20;
  const origin = curve.getPointAt(t0);
  const pos = [], nor = [], idx = [];
  const side = new THREE.Vector3(0, 0, 1); // the spine lies in the xy plane: z is a fixed side
  for (let i = 0; i <= rings; i++) {
    const t = t0 + ((t1 - t0) * i) / rings;
    const c = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const n = new THREE.Vector3().crossVectors(side, tan).normalize(); // in the plane, across the spine
    const rr = radius(r, t);
    const slope = (radius(r, Math.max(0, t - 0.01)) - radius(r, Math.min(1, t + 0.01))) / (0.02 * curve.getLength());
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const dir = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      const p = c.clone().addScaledVector(dir, rr).sub(origin);
      pos.push(p.x, p.y, p.z);
      const nn = dir.clone().addScaledVector(tan, slope).normalize();
      nor.push(nn.x, nn.y, nn.z);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j, b = a + around + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1); // counter-clockwise from outside: the cloth faces out
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  cache.set(key, g);
  return g;
}

// Something fluffy: a shape whose surface is pushed in and out a little, as fur or wool.
function fluff(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + amount * (Math.sin(v.x * 23 + seed) * Math.sin(v.y * 19 + seed * 2) * Math.sin(v.z * 17 + seed * 3));
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

const furBand = () => {
  if (!cache.has("band")) cache.set("band", fluff(new THREE.TorusGeometry(1, 0.3, 12, 36), 0.06, 1));
  return cache.get("band");
};
const pompom = () => {
  if (!cache.has("pom")) cache.set("pom", fluff(new THREE.IcosahedronGeometry(1, 3), 0.09, 4));
  return cache.get("pom");
};

export function christmasHat(parent, o = {}) {
  const r = o.r ?? 0.5, h = o.h ?? 1.1, bend = o.bend ?? 0.6;
  const make = o.material ?? ((c, x = {}) => mat(c, { roughness: 0.75, ...x }));
  const cloth = make(o.color ?? "#d22f38", { roughness: 0.8 });
  const furM = make(o.fur ?? "#fbf7f0", { roughness: 0.95 });
  const g = group(parent, { p: o.p, r: o.rot, name: o.name });
  mesh(coneGeometry(r, h, bend, 0, SPLIT), cloth, { parent: g });
  const curve = spine(r, h, bend);
  const tip = group(g, { p: curve.getPointAt(SPLIT).toArray() });
  mesh(coneGeometry(r, h, bend, SPLIT, 1), cloth, { parent: tip });
  // the fur band, a little wider than the hat, and the pompom on the tip
  mesh(furBand(), furM, { p: [0, r * 0.06, 0], s: [r * 1.04, r * 1.04, r * 1.04], r: [Math.PI / 2, 0, 0], parent: g });
  const end = curve.getPointAt(1).sub(curve.getPointAt(SPLIT));
  const pom = mesh(pompom(), furM, { p: end.toArray(), s: r * 0.34, parent: tip });
  return { group: g, tip, pom };
}
