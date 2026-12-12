// The three seals (heart, tree, star) as one path each, in a 100 × 100 box (y down).
// The same path feeds the HUD (SVG), the canvas textures (Path2D) and the 3D shapes (THREE.Shape).

import * as THREE from "three";

function starPath(cx, cy, ro, ri) {
  const cmds = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    cmds.push([i ? "L" : "M", cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  cmds.push(["Z"]);
  return cmds;
}

const PATHS = {
  heart: [
    ["M", 50, 90],
    ["C", 18, 68, 3, 49, 7, 30],
    ["C", 11, 11, 37, 6, 50, 25],
    ["C", 63, 6, 89, 11, 93, 30],
    ["C", 97, 49, 82, 68, 50, 90],
    ["Z"],
  ],
  tree: [
    ["M", 50, 4], ["L", 76, 38], ["L", 64, 38], ["L", 87, 68], ["L", 58, 68], ["L", 58, 93],
    ["L", 42, 93], ["L", 42, 68], ["L", 13, 68], ["L", 36, 38], ["L", 24, 38], ["Z"],
  ],
  star: starPath(50, 53, 48, 20),
};

export const SEALS = Object.keys(PATHS);

const pathOf = (seal) => PATHS[seal] ?? PATHS.star;

export function sealSvgPath(seal) {
  return pathOf(seal)
    .map(([c, ...n]) => c + n.map((v) => +v.toFixed(2)).join(" "))
    .join(" ");
}

export function sealSvg(seal, fill = "currentColor") {
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${sealSvgPath(seal)}" fill="${fill}"/></svg>`;
}

// Draws the seal centred on (x, y), `size` wide, on a 2D canvas context; fills (and strokes if asked).
export function drawSeal(g, seal, x, y, size, fill, stroke = null, lineWidth = 0) {
  const p = new Path2D(sealSvgPath(seal));
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 100, size / 100);
  if (stroke && lineWidth) {
    g.lineJoin = "round";
    g.lineWidth = (lineWidth * 100) / size;
    g.strokeStyle = stroke;
    g.stroke(p);
  }
  g.fillStyle = fill;
  g.fill(p);
  g.restore();
}

// A THREE.Shape of the seal, centred on 0, `size` units wide, y up.
export function sealShape(seal, size = 1) {
  const s = size / 100;
  const X = (v) => (v - 50) * s;
  const Y = (v) => (50 - v) * s;
  const shape = new THREE.Shape();
  for (const [c, ...n] of pathOf(seal)) {
    if (c === "M") shape.moveTo(X(n[0]), Y(n[1]));
    else if (c === "L") shape.lineTo(X(n[0]), Y(n[1]));
    else if (c === "C") shape.bezierCurveTo(X(n[0]), Y(n[1]), X(n[2]), Y(n[3]), X(n[4]), Y(n[5]));
    else if (c === "Z") shape.closePath();
  }
  return shape;
}

const geoCache = new Map();
// Extruded, bevelled seal: `size` wide, `depth` thick, front face towards +z.
export function sealGeometry(seal, size = 1, depth = 0.15) {
  const key = `${seal}:${size}:${depth}`;
  if (!geoCache.has(key)) {
    const g = new THREE.ExtrudeGeometry(sealShape(seal, size), {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.4,
      bevelSize: size * 0.035,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.translate(0, 0, -depth / 2);
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}

// Micro Duck's own seal: a webbed duck foot (heel down, three toes up), same 100 × 100 box.
export const DUCK_FOOT = "M50 96 C44 96 41 88 43 72 L14 38 Q7 29 16 26 Q28 33 38 32 L45 11 Q50 3 55 11 L62 32 Q72 33 84 26 Q93 29 86 38 L57 72 C59 88 56 96 50 96 Z";

export function duckFootSvg(fill = "currentColor") {
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${DUCK_FOOT}" fill="${fill}"/></svg>`;
}

export function drawDuckFoot(g, x, y, size, fill) {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 100, size / 100);
  g.fillStyle = fill;
  g.fill(new Path2D(DUCK_FOOT));
  g.restore();
}
