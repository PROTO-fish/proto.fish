// The village's cottages (#130): one style, the style of the factory house (rounded walls on a
// stone base, thick rounded snow on every roof, warm windows with snowy sills), and many houses in
// it. A seed picks a house's variant, so the same seed builds the same house on every run:
// one or two floors, the roof's shape (gable, steep, low, barn) and colour, the walls (timber
// framing, painted boards, plain plaster with corner boards, a stone ground floor), the chimney
// (brick, stone, a stove pipe, two pots), where the door and the windows go, shutters, a porch,
// a balcony, a wreath, icicles and how much snow lies on the roof.
//
// The flight's houses keep their big chimney in the colour of the pick where it always was: only
// their body varies, low enough for the chimney to stand clear above the roof.

import * as THREE from "three";
import { mat, mesh, group, G, roundedBox, batch } from "./mats.js";
import { badge, chimneySmoke } from "./props.js";

const WALLS = ["#efd6ad", "#e4c194", "#f2e2c8", "#d7b48c", "#f0c9b6", "#cfd9b8", "#c4d6e6", "#a8473c"];
const ROOFS = ["#8c3a32", "#5a4038", "#3f5a4a", "#3f4c6a", "#6a3a56"];
const DOORS = ["#9a2a2a", "#2f6a4a", "#2f4f8a", "#c98a2a", "#6a3a28"];
const SHUTTERS = ["#2f6a4a", "#9a2a2a", "#2f4f8a", "#f4efe6", "#5a4038"];
const TIMBER = "#3a2418";
const STONE = "#8d8a92";
const SNOW = "#f4f8ff";
const ICE = "#dcecff";
const WINDOW = () => mat("#ffd890", { emissive: "#ffa840", emissiveIntensity: 1.6 }); // the same material as village-life.js's WIN_MAT
const FLOOR_H = 2.3; // the height of an upper floor
// the small parts (door, sills, shutters, porch, balcony, caps): one step of bevel, a fifth of the
// triangles of a full rounded box
const small = (w, h, d, r) => roundedBox(w, h, d, r, 1);

// a small seeded random (mulberry32): the same seed, the same house
function seeded(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (list) => list[Math.floor(next() * list.length)];
  return { next, pick, chance: (p) => next() < p, range: (lo, hi) => lo + next() * (hi - lo) };
}

/** A seed from a string or numbers: a pick's id, a position. */
export function houseSeed(...parts) {
  let h = 2166136261;
  for (const c of parts.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// The roof's profile, half of it: from the eave (x = w/2, y = 0) to the ridge (x = 0, y = rise).
function profile(shape, w, rise) {
  if (shape === "barn") return [[w / 2, 0], [w * 0.3, rise * 0.68], [0, rise]];
  return [[w / 2, 0], [0, rise]];
}
// the height of the roof above the walls at x (on either slope)
function roofAt(prof, x) {
  const ax = Math.abs(x);
  for (let i = 0; i < prof.length - 1; i++) {
    const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
    if (ax <= x0 && ax >= x1) return y0 + ((x0 - ax) / (x0 - x1)) * (y1 - y0);
  }
  return ax > prof[0][0] ? 0 : prof[prof.length - 1][1];
}

/**
 * A house's variant from its seed. o: w (width), d (depth), flight (a house of the flight: one
 * floor, the chimney of the pick at x = chimneyX, whose seal the roof must not hide).
 */
export function houseStyle(seed, o = {}) {
  if (o.flight) o = { chimneyX: 1.3, ...o };
  const r = seeded(seed);
  const flight = !!o.flight;
  const w = o.w ?? (flight ? r.range(4.6, 5.4) : 3.4);
  const d = o.d ?? (flight ? 4 : r.range(2.8, 3.5));
  const floors = flight ? 1 : r.chance(0.4) ? 2 : 1;
  let ground = flight ? r.range(3.4, 4.0) : r.range(2.8, 3.2);
  const shape = r.pick(flight ? ["gable", "steep", "low"] : floors === 2 ? ["gable", "gable", "steep", "low", "barn"] : ["gable", "gable", "steep", "barn", "low"]);
  let pitch = { gable: 0.42, steep: 0.62, low: 0.3, barn: 0.5 }[shape] * r.range(0.92, 1.08);
  if (flight) {
    // the big chimney of the pick stands where it always stood, its seal on its front: the roof
    // under it stays no higher than the first cottage's (4 high, 5 wide, a rise of 2.1)
    const first = (x) => 4 + 2.1 * (1 - Math.abs(x) / 2.5);
    const over = () => [-0.85, -0.4, 0, 0.4, 0.85].some((dx) => ground + roofAt(profile(shape, w, w * pitch), o.chimneyX + dx) > first(o.chimneyX + dx) + 0.01);
    while (over() && pitch > 0.22) pitch -= 0.01;
    while (over() && ground > 3.0) ground -= 0.05;
  }
  const h = ground + (floors - 1) * FLOOR_H;
  const rise = w * pitch;
  const walls = r.pick(WALLS);
  // a dark red wall goes with the painted boards, the others with any finish
  const finish = walls === "#a8473c" ? "boards" : r.pick(floors === 2 ? ["timber", "timber", "boards", "plain", "stone"] : ["timber", "timber", "boards", "plain"]);
  // the door: in the middle or to one side; the other two places of the ground floor are windows
  const doorAt = r.pick([1, 1, 0, 2]);
  return {
    w, d, h, ground, floors, shape, rise, walls, finish,
    prof: profile(shape, w, rise),
    roof: flight ? r.pick(["#5a4038", "#3f4c6a", "#6a3a56", "#3f5a4a"]) : r.pick(ROOFS),
    door: r.pick(DOORS),
    doorAt,
    shutters: r.chance(0.45) ? r.pick(SHUTTERS) : null,
    upper: floors === 2 ? (r.chance(0.5) ? "balcony" : r.pick([2, 3])) : null,
    porch: r.chance(flight ? 0.5 : 0.35),
    wreath: r.chance(0.75),
    icicles: r.chance(0.5),
    snow: flight ? r.range(0.26, 0.32) : r.range(0.26, 0.44),
    chimney: { style: r.pick(["brick", "brick", "stone", "pipe", "double"]), side: r.chance(0.5) ? 1 : -1, back: r.chance(0.6) },
  };
}

/**
 * Builds a cottage of style `st` into group g. Returns its lit windows, the top of its chimney
 * (or null) and the front edge of its roof, for a string of lights.
 */
export function cottage(g, st, { shadow = true, chimney = true } = {}) {
  const { w, d, h, ground, prof, rise } = st;
  const B = batch();
  const wallM = mat(st.walls, { roughness: 0.85 });
  const timber = mat(TIMBER, { roughness: 0.8 });
  const stoneM = mat(STONE, { roughness: 0.9 });
  const snowM = mat(SNOW, { roughness: 0.9 });
  const trim = mat("#f4efe6", { roughness: 0.8 });
  const front = d / 2;

  // the walls, on a stone base; a stone ground floor under a plastered upper floor
  if (st.finish === "stone") {
    B.add(roundedBox(w, ground, d, 0.12), stoneM, { p: [0, ground / 2, 0] });
    B.add(roundedBox(w - 0.08, h - ground + 0.1, d - 0.08, 0.1), wallM, { p: [0, ground + (h - ground) / 2 - 0.05, 0] });
    for (const zs of [1, -1]) B.add(G.box(), timber, { p: [0, ground, zs * (front + 0.02)], s: [w + 0.06, 0.18, 0.1] });
  } else {
    B.add(roundedBox(w, h, d, 0.12), wallM, { p: [0, h / 2, 0] });
  }
  B.add(roundedBox(w + 0.2, 0.7, d + 0.2, 0.08), stoneM, { p: [0, 0.35, 0] });
  // the gable ends, cut to the roof's profile
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  for (const [x, y] of [...prof].reverse()) if (x > 0) shape.lineTo(-x, y);
  for (const [x, y] of prof) shape.lineTo(x, y);
  shape.closePath();
  const gable = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  gable.translate(0, 0, -d / 2);
  B.add(gable, wallM, { p: [0, h, 0] });

  // the finish of the front and back walls
  for (const zs of [1, -1]) {
    const z = zs * (front + 0.04);
    const T = (m, px, py, sx, sy, rz = 0) => B.add(G.box(), m, { p: [px, py, z], s: [sx, sy, 0.1], r: [0, 0, rz] });
    if (st.finish === "timber") {
      // each floor: sill, corner posts, braces; a post up the gable
      for (let f = 0; f < st.floors; f++) {
        const y0 = f === 0 ? 0.7 : ground, y1 = f === 0 ? ground : h, fh = y1 - y0;
        T(timber, 0, y1 - 0.08, w + 0.1, 0.18);
        for (const sx of [-1, 1]) {
          T(timber, sx * (w / 2 - 0.08), y0 + fh / 2, 0.16, fh);
          const bw = w * 0.2, bl = Math.hypot(bw, fh * 0.55) * 0.95;
          T(timber, sx * (w / 2 - 0.1 - bw / 2), y1 - fh * 0.3, 0.12, bl, sx * Math.atan2(bw, fh * 0.55));
        }
      }
      T(timber, 0, h + rise * 0.42, 0.14, rise * 0.84);
    } else if (st.finish === "boards") {
      // painted boards: a shadow line every few spans, white corner boards
      const line = mat(new THREE.Color(st.walls).multiplyScalar(0.78).getStyle(), { roughness: 0.9 });
      for (let y = 1.05; y < h - 0.15; y += 0.42) T(line, 0, y, w - 0.1, 0.05);
      for (const sx of [-1, 1]) T(trim, sx * (w / 2 - 0.07), (h + 0.7) / 2, 0.16, h - 0.7);
      T(trim, 0, h - 0.06, w + 0.1, 0.14);
    } else if (st.finish === "plain") {
      for (const sx of [-1, 1]) T(trim, sx * (w / 2 - 0.07), (h + 0.7) / 2, 0.18, h - 0.7);
      T(trim, 0, h - 0.06, w + 0.1, 0.16);
    } else {
      // stone: big corner stones on the ground floor
      for (const sx of [-1, 1]) for (let y = 0.95; y < ground - 0.2; y += 0.55) T(mat("#a6a3aa", { roughness: 0.9 }), sx * (w / 2 - 0.16 - (Math.round(y / 0.55) % 2) * 0.08), y, 0.36 + (Math.round(y / 0.55) % 2) * 0.16, 0.42);
      T(timber, 0, h - 0.08, w + 0.1, 0.16);
    }
  }

  // the roof: one slab and its snow per stretch of the profile, on each slope; a roll of snow on
  // the ridge and along the eaves; icicles under the eaves
  const roofM = mat(st.roof, { roughness: 0.7 });
  const iceM = mat(ICE, { roughness: 0.3 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < prof.length - 1; i++) {
      const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
      const ux = x1 - x0, uy = y1 - y0, len = Math.hypot(ux, uy);
      const nx = uy / len, ny = -ux / len; // outwards
      const over = i === 0 ? 0.55 : 0.05; // the eaves stand out
      const inner = i < prof.length - 2 ? 0.3 : 0.08; // a lower stretch goes on under the next one
      const L = len + over + inner;
      const cx = (x0 + x1) / 2 - (ux / len) * (over - inner) / 2, cy = (y0 + y1) / 2 - (uy / len) * (over - inner) / 2;
      const ang = Math.atan2(uy, ux);
      const at = (k) => [s * (cx + nx * k), h + cy + ny * k];
      B.add(roundedBox(L, 0.22, d + 0.9, 0.06), roofM, { p: [...at(0.06), 0], r: [0, 0, s > 0 ? ang : Math.PI - ang] });
      B.add(roundedBox(L - 0.12, st.snow, d + 0.7, Math.min(0.15, st.snow * 0.45)), snowM, { p: [...at(0.17 + st.snow / 2), 0], r: [0, 0, s > 0 ? ang : Math.PI - ang] });
    }
    // the eave's roll of snow
    const [ex, ey] = prof[0], [ax, ay] = prof[1];
    const el = Math.hypot(ax - ex, ay - ey), k = 0.55 / el;
    const rx = ex - (ax - ex) * k, ry = h + ey - (ay - ey) * k;
    B.add(G.cyl(10), snowM, { p: [s * rx, ry + 0.05, 0], s: [0.2, d + 0.7, 0.2], r: [Math.PI / 2, 0, 0] });
    if (st.icicles) {
      for (let z = -d / 2; z <= d / 2 + 0.01; z += 0.42) {
        const len = 0.25 + (Math.abs(Math.sin(z * 7.3 + s * 2.1)) * 0.45);
        B.add(G.cone(6), iceM, { p: [s * (rx - 0.02), ry - 0.12 - len / 2, z], s: [0.07, len, 0.07], r: [Math.PI, 0, 0] });
      }
    }
  }
  B.add(G.cyl(12), snowM, { p: [0, h + rise + 0.12 + st.snow * 0.3, 0], s: [0.3, d + 0.85, 0.3], r: [Math.PI / 2, 0, 0] });

  // the door, in its place on the ground floor, with its lintel; a porch over it
  const slots = [-w * 0.3, 0, w * 0.3];
  const doorX = slots[st.doorAt];
  const doorW = Math.min(1.1, w * 0.24);
  const doorM = mat(st.door, { roughness: 0.6 });
  B.add(small(doorW, 1.9, 0.14, 0.05), doorM, { p: [doorX, 0.95 + 0.6, front + 0.06] });
  B.add(small(doorW + 0.3, 0.12, 0.3, 0.04), mat("#5a3826"), { p: [doorX, 2.6, front + 0.1] });
  B.add(G.sphere(6), mat("#f2b83a", { metalness: 0.5, roughness: 0.35 }), { p: [doorX + doorW * 0.32, 1.5, front + 0.15], s: 0.06 });
  if (st.porch) {
    const pw = doorW + 0.9, py = 2.95, pd = 0.95;
    B.add(small(pw, 0.14, pd, 0.04), roofM, { p: [doorX, py, front + pd / 2], r: [0.22, 0, 0] });
    B.add(small(pw - 0.05, 0.2, pd - 0.08, 0.08), snowM, { p: [doorX, py + 0.15, front + pd / 2 - 0.02], r: [0.22, 0, 0] });
    for (const sx of [-1, 1]) B.add(G.cyl(8), timber, { p: [doorX + sx * (pw / 2 - 0.12), py / 2, front + pd - 0.15], s: [0.07, py, 0.07] });
  }
  // the chimney on the slope, with a snow cap
  let smoke = null;
  if (chimney) {
    const c = st.chimney;
    const cx = c.side * w * 0.26, cz = (c.back ? -1 : 1) * d * 0.18;
    const base = h + roofAt(prof, cx) - 0.4;
    const top = h + Math.max(roofAt(prof, cx) + 1.3, rise * 0.55 + 1.1);
    const tall = top - base;
    if (c.style === "pipe") {
      B.add(G.cyl(10), mat("#3a3a44", { metalness: 0.4, roughness: 0.45 }), { p: [cx, base + tall / 2, cz], s: [0.22, tall, 0.22] });
      B.add(G.cone(10), mat("#3a3a44", { metalness: 0.4, roughness: 0.45 }), { p: [cx, top + 0.32, cz], s: [0.36, 0.3, 0.36] });
      B.add(G.sphere(8), snowM, { p: [cx, top + 0.5, cz], s: [0.3, 0.12, 0.3] });
      smoke = { x: cx, top: top + 0.6, z: cz };
    } else {
      const sw = c.style === "stone" ? 0.95 : c.style === "double" ? 1.0 : 0.7;
      const sd = c.style === "double" ? 0.6 : sw;
      B.add(small(sw, tall, sd, 0.05), c.style === "stone" ? stoneM : mat("#8a4a3a", { roughness: 0.85 }), { p: [cx, base + tall / 2, cz] });
      B.add(small(sw + 0.2, 0.25, sd + 0.2, 0.1), snowM, { p: [cx, top + 0.1, cz] });
      if (c.style === "double") for (const px of [-0.22, 0.22]) B.add(G.cyl(8), mat("#b0603e", { roughness: 0.8 }), { p: [cx + px, top + 0.35, cz], s: [0.13, 0.35, 0.13] });
      smoke = { x: cx, top: top + 0.4, z: cz };
    }
  }

  // the windows: the ground floor's two free places, the upper floor's two or three, or a
  // balcony with a glazed door between two windows
  const lit = [];
  const glass = WINDOW();
  const frame = mat(TIMBER, { roughness: 0.8 });
  const shutM = st.shutters ? mat(st.shutters, { roughness: 0.75 }) : null;
  const winY = Math.min(1.8, ground - 0.9);
  // [x, y, width, height, room for shutters]
  const wins = slots.filter((_, i) => i !== st.doorAt).map((x) => [x, winY, 0.9, 1.0, st.doorAt === 1]);
  if (st.floors === 2) {
    const y = ground + FLOOR_H * 0.52;
    if (st.upper === "balcony") {
      wins.push([-w * 0.3, y, 0.8, 0.95, false], [w * 0.3, y, 0.8, 0.95, false], [0, y - 0.18, 0.8, 1.45, false]);
      const by = ground + 0.1, bw = 1.7, bd = 0.7;
      B.add(small(bw, 0.14, bd, 0.04), timber, { p: [0, by, front + bd / 2] });
      B.add(small(bw, 0.16, bd, 0.07), snowM, { p: [0, by + 0.12, front + bd / 2] });
      for (let i = 0; i <= 6; i++) B.add(G.box(), timber, { p: [-bw / 2 + 0.05 + (i * (bw - 0.1)) / 6, by + 0.4, front + bd - 0.05], s: [0.06, 0.6, 0.06] });
      for (const sx of [-1, 1]) B.add(G.box(), timber, { p: [sx * (bw / 2 - 0.05), by + 0.4, front + bd / 2], s: [0.06, 0.6, bd] });
      B.add(G.box(), timber, { p: [0, by + 0.72, front + bd - 0.05], s: [bw, 0.08, 0.1] });
      B.add(small(bw + 0.05, 0.1, 0.16, 0.04), snowM, { p: [0, by + 0.8, front + bd - 0.05] });
    } else {
      const xs = st.upper === 3 && w >= 3.3 ? [-w * 0.3, 0, w * 0.3] : [-w * 0.22, w * 0.22];
      for (const x of xs) wins.push([x, y, 0.8, 0.95, xs.length === 2]);
    }
  }
  for (const [x, y, ww, wh, room] of wins) {
    const win = mesh(G.box(), glass, { p: [x, y, front + 0.07], s: [ww, wh, 0.05], parent: g, shadow: false });
    B.add(G.box(), frame, { p: [x, y, front + 0.11], s: [0.08, wh, 0.04] });
    B.add(G.box(), frame, { p: [x, y + (wh > 1.2 ? 0.2 : 0), front + 0.11], s: [ww, 0.08, 0.04] });
    if (wh < 1.2) B.add(small(ww + 0.25, 0.14, 0.35, 0.05), snowM, { p: [x, y - wh / 2 - 0.08, front + 0.16] });
    if (shutM && room) for (const sx of [-1, 1]) B.add(small(ww * 0.45, wh + 0.05, 0.07, 0.02), shutM, { p: [x + sx * (ww / 2 + ww * 0.25 + 0.05), y, front + 0.08] });
    lit.push(win);
  }
  B.flush(g, { shadow, receive: true });
  if (st.wreath) mesh(G.torus(0.3, Math.PI * 2, 18), mat("#2a6a42", { roughness: 0.8 }), { p: [doorX, 2.05, front + 0.16], s: 0.32, parent: g, shadow: false });

  // the front edge of the roof, a little out: where a string of lights hangs
  const edge = [...[...prof].reverse().map(([x, y]) => [-x, y]), ...prof.slice(1)].map(([x, y]) => new THREE.Vector3(x, h + y + 0.12, front + 0.18));
  return { lit, roofTop: h + rise, smoke, edge, doorX };
}

// A house for the flight, with a big chimney in the pick colour. Its variant comes from the pick:
// the same house for the same colour on every run.
export function buildHouse(pick) {
  const g = new THREE.Group();
  const st = houseStyle(houseSeed("flight", pick.id), { flight: true, chimneyX: 1.3 });
  const { lit } = cottage(g, st, { chimney: false });
  for (const w of lit) w.material.emissiveIntensity = 0;
  const windows = lit;
  // the chimney: bricks in the pick colour, a snowy cap, the seal; it goes down into the house,
  // whatever the height of the roof under it
  const chimney = group(g, { p: [1.3, 5.6, 0], name: "chimney" });
  mesh(roundedBox(1.7, 4.4, 1.7, 0.1), mat(pick.color, { roughness: 0.55 }), { p: [0, -0.1, 0], parent: chimney });
  mesh(roundedBox(2.0, 0.3, 2.0, 0.08), mat("#5a3826"), { p: [0, 2.0, 0], parent: chimney, shadow: false });
  mesh(roundedBox(2.1, 0.3, 2.1, 0.14), mat(SNOW, { roughness: 0.9 }), { p: [0, 2.24, 0], parent: chimney, shadow: false });
  mesh(G.box(), mat("#2a1a14", { roughness: 1 }), { p: [0, 2.4, 0], s: [1.2, 0.05, 1.2], parent: chimney, shadow: false });
  badge(pick, 1.35, chimney, [0, 0.6, 0.87]);
  const smoke = chimneySmoke(chimney, 0, 2.7, 0, 6, 1.2);
  // the same seal, big, floating over the chimney and tilted up to the sleigh: easy to read from the sky
  const sky = badge(pick, 2.4, chimney, [0, 4.3, 0.4], [-0.75, 0, 0]);
  sky.name = "sky-seal";
  badge(pick, 1.1, chimney, [0, 2.42, 0], [-Math.PI / 2, 0, 0]);
  chimney.userData.pick = pick.id;
  g.traverse((m) => {
    if (m.isMesh && m.castShadow !== false) m.castShadow = true;
  });
  return { group: g, chimney, windows, smoke, style: st };
}

// A cottage of the village, its variant from `seed`. userData: smoke (puffs), edge (the front edge
// of the roof, for a string of lights).
export function buildDecoHouse(o = {}) {
  const g = new THREE.Group();
  const st = houseStyle(o.seed ?? 1, { w: o.w ?? 3.4 });
  const c = cottage(g, st, { shadow: false });
  g.userData.smoke = chimneySmoke(g, c.smoke.x, c.smoke.top, c.smoke.z, 4, 0.7);
  g.userData.edge = c.edge;
  g.userData.style = st;
  return g;
}
