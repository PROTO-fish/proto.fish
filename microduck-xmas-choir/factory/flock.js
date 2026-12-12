// The other Micro Ducks of the finale: the answer to Micro Duck's letter (docs/specs/story.md,
// "The ending"). Ten ducks, each with its own paint, scarf, headgear, size, voice and one trait.
//
// Cost: the duck's GLB is loaded once more and baked into a template: per moving body, one mesh for
// the painted shell and one for the rest, their colours in the vertices (15 bodies, 55 primitives
// before). A duck of the flock is a clone of the template: it shares the geometries, has one
// material of its own (its paint) and one shared by all, casts no shadow (its blob on the ground is
// enough), and is animated by duck.js as Micro Duck is, with its own idle seed.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createDuck, isJaw } from "./duck.js";
import { loadDuck } from "./models.js";
import { mat, mesh, group, G, white, addRim } from "./mats.js";

/** The flock: who they are. `s`: size next to Micro Duck; `voice`: the pitch of the quack. */
export const FRIENDS = [
  { id: "shy", paint: "#b9a2ee", scarf: "#fff1a8", s: 0.66, wear: "muffs", voice: 1.3 },
  { id: "tiny", paint: "#ff9ec4", scarf: "#7fd4ff", s: 0.42, wear: "bow", voice: 1.9 },
  { id: "twinA", paint: "#ffd21e", scarf: "#2fa35a", s: 0.7, wear: "beanie", tint: "#2fa35a", voice: 1.12 },
  { id: "twinB", paint: "#ffd21e", scarf: "#3d7bff", s: 0.7, wear: "beanie", tint: "#3d7bff", voice: 1.18 },
  { id: "dancer", paint: "#ff6b5e", scarf: "#fbf7f0", s: 0.76, wear: "bobble", voice: 1.45 },
  { id: "woolly", paint: "#2fc4b6", scarf: "#ffb23e", s: 0.72, wear: "antlers", voice: 0.95 },
  { id: "fast", paint: "#ff8a2a", scarf: "#3d3a8c", s: 0.62, wear: "cap", tint: "#3d3a8c", voice: 1.6 },
  { id: "skater", paint: "#5db8ff", scarf: "#ff9ec4", s: 0.8, wear: "muffs", tint: "#ff9ec4", voice: 1.05, skates: true },
  { id: "clumsy", paint: "#5ec46a", scarf: "#ffd21e", s: 0.84, wear: "snow", voice: 0.85 },
  { id: "big", paint: "#5a62d8", scarf: "#ff8a2a", s: 0.96, wear: "nightcap", tint: "#8f96ff", voice: 0.62 },
];

// ---- the template: the model baked once ---------------------------------------------------------------
let template = null;
const loadTemplate = () => (template ??= loadDuck().then((m) => (m ? bake(m) : null)).catch(() => null));

// Same colours as Micro Duck (duck.js): the light greys of the printed shell are the paint, the
// other greys become warm charcoals, the coloured parts keep their colour. The beak (the lower
// shell of the head, duck.js) stays a mesh of its own, so that it can open when they sing.
function bake(model) {
  const hsl = {}, c = new THREE.Color();
  model.group.updateMatrixWorld(true);
  const bodies = [];
  model.group.traverse((o) => {
    if (!o.isMesh) bodies.push(o);
  });
  for (const body of bodies) {
    const parts = { paint: [], rest: [], jaw: [] };
    const head = body.userData?.joint === "head_roll" ? new THREE.Box3().setFromObject(body) : null;
    for (const child of body.children) {
      if (!child.isMesh) continue;
      c.copy(child.material.color).getHSL(hsl);
      let kind = head && isJaw(new THREE.Box3().setFromObject(child), head) ? "jaw" : "rest";
      if (hsl.s < 0.18) {
        if (hsl.l > 0.6 && kind !== "jaw") {
          kind = "paint";
          c.setRGB(1, 1, 1);
        } else c.set(hsl.l > 0.4 ? "#c9b69c" : hsl.l > 0.22 ? "#6e5f55" : "#3a302c");
      } else c.offsetHSL(0, 0.08, 0.02);
      const g = child.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      child.updateMatrix();
      g.applyMatrix4(child.matrix);
      const n = g.getAttribute("position").count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      parts[kind].push({ child, g });
    }
    for (const kind of ["paint", "rest", "jaw"]) {
      const list = parts[kind];
      if (!list.length) continue;
      const indexed = list.every((p) => p.g.index);
      let merged = null;
      try {
        merged = mergeGeometries(list.map((p) => (indexed || !p.g.index ? p.g : p.g.toNonIndexed())));
      } catch {
        merged = null;
      }
      for (const p of list) body.remove(p.child);
      // (attributes that do not merge: the parts stay apart, with their colours)
      for (const g of merged ? [merged] : list.map((p) => p.g)) {
        const m = new THREE.Mesh(g);
        m.userData.flock = kind;
        body.add(m);
      }
    }
  }
  return model;
}

let restMat = null;
const shell = (color) => addRim(new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.5 }), 0.9);

function instance(t, paint) {
  restMat ??= shell("#ffffff");
  const g = t.group.clone(true);
  const joints = {};
  g.traverse((o) => {
    if (o.isMesh) {
      o.material = o.userData.flock === "paint" ? paint : restMat;
      o.castShadow = false;
      return;
    }
    const d = o.userData;
    if (!d?.joint) return;
    o.userData = { ...d, axis: new THREE.Vector3(d.axis.x, d.axis.y, d.axis.z), rest: o.quaternion.clone() };
    joints[d.joint] = o;
  });
  return { group: g, joints, height: t.height, painted: true };
}

// ---- what they wear, on the crown of the head (the units of duck.js: the head is about 0.9 wide) ------
function dress(crown, kind, tint = "#e5343a") {
  const g = group(crown, { name: "flock-wear" });
  const wool = (c) => mat(c, { roughness: 0.9 });
  const o = { parent: g, shadow: false };
  switch (kind) {
    case "beanie": // a bobble hat
      mesh(G.sphere(14), wool(tint), { ...o, p: [0, 0.22, 0], s: [0.4, 0.34, 0.4] });
      mesh(G.torus(0.3, Math.PI * 2, 16), white(), { ...o, p: [0, 0.22, 0], s: [0.37, 0.37, 0.3], r: [Math.PI / 2, 0, 0] });
      mesh(G.sphere(10), white(), { ...o, p: [0, 0.6, 0], s: 0.13 });
      break;
    case "antlers": { // a reindeer headband: soft felt antlers on a red band, a sprig of holly
      // the head is about ±0.47 wide and ±0.63 deep, its top rounded up to 0.3: the band is an arch
      // over it from side to side, behind the eye, which is on the front face
      mesh(G.torus(0.16, Math.PI, 28), mat(tint, { roughness: 0.7 }), { ...o, p: [0, 0, 0.06], s: [0.51, 0.34, 0.45] });
      const felt = wool("#a0643a");
      for (const side of [-1, 1]) { // each antler leans out, a little back, two tines pointing out and forward
        const a = group(g, { p: [side * 0.27, 0.29, 0.06], r: [-0.12, 0, -side * 0.3] });
        mesh(G.capsule(3.2), felt, { ...o, parent: a, p: [0, 0.17, 0], s: 0.065 });
        const tip = group(a, { p: [0, 0.3, 0], r: [0, 0, -side * 0.55] });
        mesh(G.capsule(1.6), felt, { ...o, parent: tip, p: [0, 0.07, 0], s: 0.05 });
        for (const [y, rx, rz] of [[0.1, 0.8, 0.7], [0.21, 0.35, 1.15]]) {
          const t = group(a, { p: [0, y, 0], r: [rx, 0, -side * rz] });
          mesh(G.capsule(1.4), felt, { ...o, parent: t, p: [0, 0.07, 0], s: 0.042 });
        }
      }
      // the holly, on the band at the foot of his left antler, towards the front
      const holly = group(g, { p: [0.12, 0.355, 0.15], r: [0.5, 0, 0] });
      for (const s of [-1, 1]) mesh(G.sphere(10), mat("#2f9a4a", { roughness: 0.6 }), { ...o, parent: holly, p: [s * 0.08, 0, 0], s: [0.09, 0.02, 0.045], r: [0, s * 0.4, 0] });
      for (const [x, z] of [[-0.02, 0.03], [0.025, 0.035], [0, -0.01]]) mesh(G.sphere(10), mat("#e5343a", { roughness: 0.35 }), { ...o, parent: holly, p: [x, 0.03, z], s: 0.035 });
      break;
    }
    case "muffs": // earmuffs
      for (const x of [-0.5, 0.5]) mesh(G.sphere(12), wool(tint === "#e5343a" ? "#fbf7f0" : tint), { ...o, p: [x, 0, 0], s: [0.1, 0.2, 0.2] });
      mesh(G.torus(0.07, Math.PI, 16), mat("#3a302c", { roughness: 0.5 }), { ...o, p: [0, 0, 0], s: [0.5, 0.42, 0.5] });
      break;
    case "bow": // a big bow on top
      for (const s of [-1, 1]) mesh(G.cone(10), mat("#7fd4ff", { roughness: 0.6 }), { ...o, p: [s * 0.2, 0.36, 0], s: [0.2, 0.36, 0.12], r: [0, 0, s * Math.PI / 2] });
      mesh(G.sphere(8), mat("#fbf7f0"), { ...o, p: [0, 0.36, 0], s: 0.09 });
      break;
    case "bobble": { // a golden star bobbing on a spring
      mesh(G.cyl(6), mat("#3a302c"), { ...o, p: [0, 0.42, 0], s: [0.02, 0.36, 0.02] });
      mesh(G.sphere(10), mat("#ffd21e", { emissive: "#ffb020", emissiveIntensity: 1.2 }), { ...o, p: [0, 0.64, 0], s: 0.12 });
      break;
    }
    case "cap": // a racing cap, peak forward
      mesh(G.sphere(14), mat(tint, { roughness: 0.55 }), { ...o, p: [0, 0.22, 0], s: [0.4, 0.22, 0.42] });
      mesh(G.cyl(14), mat(tint, { roughness: 0.55 }), { ...o, p: [0, 0.22, 0.42], s: [0.3, 0.03, 0.26] });
      mesh(G.box(), white(), { ...o, p: [0, 0.3, 0], s: [0.1, 0.24, 0.84] });
      break;
    case "snow": // a pile of snow that stayed on his head
      mesh(G.sphere(12), white(), { ...o, p: [0, 0.27, 0], s: [0.4, 0.16, 0.36] });
      mesh(G.sphere(10), white(), { ...o, p: [0.08, 0.4, 0.02], s: [0.22, 0.14, 0.2] });
      break;
    case "nightcap": { // a long night cap falling to one side
      mesh(G.cyl(14, 0.6), wool(tint), { ...o, p: [0, 0.34, 0], s: [0.34, 0.3, 0.34] });
      const tip = group(g, { p: [0, 0.48, 0], r: [0, 0, -1.1] });
      mesh(G.cone(12), wool(tint), { ...o, parent: tip, p: [0, 0.3, 0], s: [0.2, 0.62, 0.2] });
      mesh(G.sphere(10), white(), { ...o, parent: tip, p: [0, 0.64, 0], s: 0.12 });
      mesh(G.torus(0.3, Math.PI * 2, 16), white(), { ...o, p: [0, 0.2, 0], s: [0.36, 0.36, 0.3], r: [Math.PI / 2, 0, 0] });
      break;
    }
  }
  return g;
}

/**
 * The flock, hidden: `{ list, byId, update(dt), hide() }`. Each duck is `{ id, spec, duck, g, size }`:
 * `duck` as createDuck() (play, setSkates…), `g` its group (a child of `parent`), `size` its scale.
 */
export function createFlock(parent, base = 1.15) {
  const tpl = loadTemplate();
  const list = FRIENDS.map((spec, i) => {
    const paint = shell(spec.paint);
    const duck = createDuck({
      model: tpl.then((t) => (t ? instance(t, paint) : null)),
      paint: spec.paint,
      scarf: spec.scarf,
      seed: 37 * (i + 1),
    });
    duck.setHat(false); // the elf hat is Micro Duck's alone
    duck.setSkates(Boolean(spec.skates));
    dress(duck.head, spec.wear, spec.tint);
    const g = duck.group;
    g.name = `flock:${spec.id}`;
    g.traverse((o) => {
      if (o.isMesh && o.name !== "contact") o.castShadow = false;
    });
    g.visible = false;
    g.scale.setScalar(base * spec.s);
    parent.add(g);
    return { id: spec.id, spec, duck, g, size: base * spec.s };
  });
  return {
    list,
    byId: Object.fromEntries(list.map((f) => [f.id, f])),
    update(dt) {
      for (const f of list) {
        if (!f.g.visible) continue;
        if (!f.ready && f.duck.model) {
          f.ready = true; // the model has come: its scarf and skates cast no shadow either
          f.g.traverse((o) => {
            if (o.isMesh) o.castShadow = false;
          });
        }
        f.duck.update(dt);
      }
    },
    hide() {
      for (const f of list) {
        f.g.visible = false;
        f.g.rotation.set(0, 0, 0);
        f.g.scale.setScalar(f.size);
        f.duck.play("idle");
      }
    },
  };
}
