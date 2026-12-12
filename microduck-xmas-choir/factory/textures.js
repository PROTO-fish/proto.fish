// Every texture of the factory is made here, on a canvas or byte by byte: no image file.

import * as THREE from "three";
import { drawSeal, drawDuckFoot } from "./seals.js";

export const FONT = `"Arial Rounded MT Bold", "Chalkboard SE", "Trebuchet MS", "Verdana", sans-serif`;
export const FONT_FUN = `"Chalkboard SE", "Marker Felt", "Comic Sans MS", "Arial Rounded MT Bold", sans-serif`;

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

export function canvasTexture(w, h, draw, o = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (o.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...o.repeat);
  }
  return t;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

export function fitText(g, text, maxW, size, weight = "bold", font = FONT) {
  let s = size;
  g.font = `${weight} ${s}px ${font}`;
  while (s > 10 && g.measureText(text).width > maxW) {
    s -= 2;
    g.font = `${weight} ${s}px ${font}`;
  }
  return s;
}

// A small smiling face drawn on a canvas (used on paper and baubles).
export function drawSmiley(g, x, y, r, ink = "#3a2414", cheeks = "rgba(255,120,140,0.55)") {
  g.save();
  g.fillStyle = ink;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + s * r * 0.36, y - r * 0.18, r * 0.12, r * 0.16, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (cheeks) {
    g.fillStyle = cheeks;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + s * r * 0.55, y + r * 0.12, r * 0.15, r * 0.1, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.strokeStyle = ink;
  g.lineWidth = r * 0.12;
  g.lineCap = "round";
  g.beginPath();
  g.arc(x, y + r * 0.02, r * 0.38, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();
  g.restore();
}

// The soft round glow of every halo, lamp and window pool. Written byte by byte, not drawn on a
// canvas: a translucent canvas goes through the browser's premultiply, unpremultiply and upload,
// and on the play-test screen its texels lost a colour channel here and there, which showed as
// red, green and blue speckles inside every glow (#111). Here the colour is white everywhere
// and only the alpha fades, with the canvas gradient's stops.
export const glowTexture = () =>
  cached("glow", () => {
    const n = 128;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const t = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
        const a = t < 0.25 ? 1 - (t / 0.25) * 0.45 : t < 1 ? 0.55 * (1 - (t - 0.25) / 0.75) : 0;
        const i = (y * n + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = Math.round(a * 255);
      }
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });

// White disc, coloured ring, coloured seal: the badge of a pick on bags, hoppers, chimneys.
export function badgeTexture(pick) {
  return cached(`badge:${pick.id}`, () =>
    canvasTexture(256, 256, (g, w) => {
      g.beginPath();
      g.arc(w / 2, w / 2, w * 0.47, 0, Math.PI * 2);
      g.fillStyle = "#fffaf0";
      g.fill();
      g.lineWidth = w * 0.06;
      g.strokeStyle = pick.color;
      g.stroke();
      drawSeal(g, pick.seal, w / 2, w / 2 + 2, w * 0.62, pick.color, "rgba(0,0,0,0.18)", 6);
    }),
  );
}

export function labelTexture(text, o = {}) {
  const w = o.w ?? 512, h = o.h ?? 128;
  return cached(`label:${text}:${JSON.stringify(o)}`, () =>
    canvasTexture(w, h, (g) => {
      const pad = h * 0.08;
      roundRect(g, pad, pad, w - 2 * pad, h - 2 * pad, h * 0.22);
      g.fillStyle = o.bg ?? "#fff4dc";
      g.fill();
      if (o.border !== false) {
        g.lineWidth = h * 0.06;
        g.strokeStyle = o.border ?? "#b2452e";
        g.stroke();
      }
      const size = fitText(g, text, w - 4 * pad, h * (o.size ?? 0.52), "bold", o.font ?? FONT);
      g.fillStyle = o.fg ?? "#5a2a12";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h / 2 + size * 0.06);
    }),
  );
}

export function woodTexture(repeat = [6, 6]) {
  return cached(`wood:${repeat}`, () =>
    canvasTexture(
      256,
      256,
      (g, w, h) => {
        const cols = ["#c98b52", "#bd7f47", "#d29659", "#c4864d"];
        for (let i = 0; i < 4; i++) {
          g.fillStyle = cols[i];
          g.fillRect(0, (i * h) / 4, w, h / 4);
          g.fillStyle = "rgba(90, 45, 15, 0.35)";
          g.fillRect(0, (i * h) / 4, w, 3);
          g.fillRect(((i * 97) % w), (i * h) / 4, 3, h / 4);
          g.strokeStyle = "rgba(120, 70, 30, 0.18)";
          g.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            g.beginPath();
            const y = (i * h) / 4 + 12 + k * 18;
            g.moveTo(0, y);
            g.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 2);
            g.stroke();
          }
        }
      },
      { repeat },
    ),
  );
}

export function snowTexture() {
  return cached("snow", () =>
    canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = "#eef3fc";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 90; i++) {
          g.fillStyle = "rgba(170, 190, 228, 0.12)";
          g.beginPath();
          g.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 30, 4 + Math.random() * 14, Math.random() * 3, 0, Math.PI * 2);
          g.fill();
        }
        for (let i = 0; i < 160; i++) {
          g.fillStyle = Math.random() < 0.5 ? "rgba(185, 205, 240, 0.3)" : "rgba(255,255,255,0.9)";
          g.beginPath();
          g.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.6, 0, Math.PI * 2);
          g.fill();
        }
      },
      { repeat: [30, 30] },
    ),
  );
}

// Wrapping paper: the colour of a pick, its seal and small smiling faces.
export function paperTexture(pick) {
  return cached(`paper:${pick.id}`, () =>
    canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = pick.color;
        g.fillRect(0, 0, w, h);
        const light = "rgba(255,255,255,0.85)";
        drawSeal(g, pick.seal, w * 0.25, h * 0.25, 70, light);
        drawSeal(g, pick.seal, w * 0.75, h * 0.75, 70, light);
        g.fillStyle = "rgba(255,255,255,0.9)";
        for (const [x, y] of [[w * 0.75, h * 0.25], [w * 0.25, h * 0.75]]) {
          g.beginPath();
          g.arc(x, y, 34, 0, Math.PI * 2);
          g.fill();
          drawSmiley(g, x, y, 30, "#3a2414", null);
        }
      },
      { repeat: [2, 2] },
    ),
  );
}

// A smiling bauble: the face sits at u = 0.25, the +z side of a SphereGeometry.
export function baubleTexture(color) {
  return cached(`bauble:${color}`, () =>
    canvasTexture(256, 128, (g, w, h) => {
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(0, h * 0.18, w, 6);
      g.fillRect(0, h * 0.8, w, 6);
      drawSmiley(g, w * 0.25, h * 0.52, 30, "#2a1a10", "rgba(255,170,190,0.8)");
    }),
  );
}

// Front of a present to load: a colour, a ribbon and `n` big dots (its size).
export function dotsTexture(n, color) {
  return cached(`dots:${n}:${color}`, () =>
    canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff3c4";
      g.fillRect(w * 0.44, 0, w * 0.12, h);
      g.fillRect(0, h * 0.44, w, h * 0.12);
      const pos = n === 1 ? [[0.5, 0.5]] : n === 2 ? [[0.3, 0.3], [0.7, 0.7]] : [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]];
      for (const [x, y] of pos) {
        g.beginPath();
        g.arc(x * w, y * h, 34, 0, Math.PI * 2);
        g.fillStyle = "#ffffff";
        g.fill();
        g.lineWidth = 8;
        g.strokeStyle = "#3a2414";
        g.stroke();
      }
    }),
  );
}

export function envelopeTexture() {
  return cached("envelope", () =>
    canvasTexture(256, 176, (g, w, h) => {
      g.fillStyle = "#fff6e4";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#e1c79e";
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(4, 4);
      g.lineTo(w / 2, h * 0.58);
      g.lineTo(w - 4, 4);
      g.moveTo(4, h - 4);
      g.lineTo(w * 0.4, h * 0.5);
      g.moveTo(w - 4, h - 4);
      g.lineTo(w * 0.6, h * 0.5);
      g.stroke();
      g.strokeStyle = "#c9a878";
      g.lineWidth = 8;
      g.strokeRect(4, 4, w - 8, h - 8);
    }),
  );
}

// The toys, drawn flat for the order letter.
export function drawToy(g, id, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s / 100, s / 100);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.lineWidth = 4;
  g.strokeStyle = "#3a2414";
  const fillStroke = (c) => {
    g.fillStyle = c;
    g.fill();
    g.stroke();
  };
  const circle = (cx, cy, r, c) => {
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    fillStroke(c);
  };
  const rect = (rx, ry, rw, rh, c, r = 6) => {
    g.beginPath();
    g.roundRect(rx, ry, rw, rh, r);
    fillStroke(c);
  };
  switch (id) {
    case "train":
      rect(-44, -14, 56, 30, "#e5343a");
      rect(4, -34, 30, 50, "#2fa35a");
      rect(-34, -32, 14, 18, "#3a3a3a", 3);
      circle(-28, 22, 11, "#ffd21e");
      circle(0, 22, 11, "#ffd21e");
      circle(26, 22, 11, "#ffd21e");
      break;
    case "teddy":
    case "teddy_with_propeller":
      circle(-24, -30, 12, "#b9773f");
      circle(24, -30, 12, "#b9773f");
      circle(0, 16, 30, "#c8884c");
      circle(0, -14, 26, "#c8884c");
      circle(0, -6, 10, "#f1d3a8");
      circle(-9, -18, 3.5, "#3a2414");
      circle(9, -18, 3.5, "#3a2414");
      if (id === "teddy_with_propeller") {
        g.beginPath();
        g.moveTo(0, -40);
        g.lineTo(0, -52);
        g.stroke();
        g.beginPath();
        g.ellipse(-18, -54, 18, 5, 0, 0, Math.PI * 2);
        fillStroke("#e5343a");
        g.beginPath();
        g.ellipse(18, -54, 18, 5, 0, 0, Math.PI * 2);
        fillStroke("#ffd21e");
      }
      break;
    case "robot":
      rect(-22, -44, 44, 34, "#9fb6c8");
      rect(-28, -6, 56, 46, "#6f8ea8");
      circle(-9, -28, 6, "#ffd21e");
      circle(9, -28, 6, "#ffd21e");
      rect(-12, 8, 24, 14, "#e5343a", 3);
      g.beginPath();
      g.moveTo(0, -44);
      g.lineTo(0, -54);
      g.stroke();
      circle(0, -56, 5, "#e5343a");
      break;
    case "rocket":
      g.beginPath();
      g.moveTo(0, -50);
      g.quadraticCurveTo(22, -26, 18, 24);
      g.lineTo(-18, 24);
      g.quadraticCurveTo(-22, -26, 0, -50);
      fillStroke("#f4f1ea");
      g.beginPath();
      g.moveTo(-18, 6);
      g.lineTo(-32, 34);
      g.lineTo(-16, 24);
      fillStroke("#e5343a");
      g.beginPath();
      g.moveTo(18, 6);
      g.lineTo(32, 34);
      g.lineTo(16, 24);
      fillStroke("#e5343a");
      circle(0, -12, 9, "#5ab4e5");
      g.beginPath();
      g.moveTo(-10, 26);
      g.lineTo(0, 46);
      g.lineTo(10, 26);
      fillStroke("#ffb21e");
      break;
    case "drum":
      g.beginPath();
      g.ellipse(0, 18, 36, 12, 0, 0, Math.PI * 2);
      fillStroke("#c33");
      rect(-36, -18, 72, 36, "#e5343a", 2);
      g.beginPath();
      g.ellipse(0, -18, 36, 12, 0, 0, Math.PI * 2);
      fillStroke("#fff3dc");
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        g.moveTo(-36 + i * 18, -10);
        g.lineTo(-27 + i * 18, 26);
      }
      g.strokeStyle = "#ffd21e";
      g.stroke();
      break;
    case "kite":
      g.beginPath();
      g.moveTo(0, -48);
      g.lineTo(30, -8);
      g.lineTo(0, 30);
      g.lineTo(-30, -8);
      g.closePath();
      fillStroke("#2fa35a");
      g.beginPath();
      g.moveTo(0, -48);
      g.lineTo(0, 30);
      g.moveTo(-30, -8);
      g.lineTo(30, -8);
      g.stroke();
      g.beginPath();
      g.moveTo(0, 30);
      g.bezierCurveTo(-14, 40, 14, 46, 0, 56);
      g.stroke();
      circle(-6, 40, 5, "#e5343a");
      circle(6, 50, 5, "#ffd21e");
      break;
    case "car":
      g.beginPath();
      g.moveTo(-44, 14);
      g.lineTo(-44, -4);
      g.lineTo(-24, -8);
      g.lineTo(-12, -28);
      g.lineTo(18, -28);
      g.lineTo(30, -8);
      g.lineTo(44, -4);
      g.lineTo(44, 14);
      g.closePath();
      fillStroke("#e5343a");
      rect(-8, -24, 22, 14, "#bfe4ff", 3);
      circle(-24, 16, 11, "#3a3a3a");
      circle(24, 16, 11, "#3a3a3a");
      break;
    case "doll":
      g.beginPath();
      g.moveTo(-26, 44);
      g.lineTo(0, -6);
      g.lineTo(26, 44);
      g.closePath();
      fillStroke("#e5343a");
      circle(0, -20, 20, "#f6d3b0");
      g.beginPath();
      g.arc(0, -24, 22, Math.PI, 0);
      fillStroke("#ffd21e");
      circle(-7, -18, 3, "#3a2414");
      circle(7, -18, 3, "#3a2414");
      break;
    case "giant_rubber_duck":
      circle(0, 14, 32, "#ffd21e");
      circle(18, -20, 20, "#ffd21e");
      g.beginPath();
      g.ellipse(40, -16, 12, 6, 0, 0, Math.PI * 2);
      fillStroke("#ff8a1e");
      circle(22, -24, 4, "#3a2414");
      break;
    case "sock_with_wheels":
      g.beginPath();
      g.moveTo(-18, -48);
      g.lineTo(10, -48);
      g.lineTo(10, 0);
      g.quadraticCurveTo(40, 4, 38, 20);
      g.lineTo(-18, 20);
      g.closePath();
      fillStroke("#2fa35a");
      rect(-18, -48, 28, 12, "#fff3dc", 3);
      circle(-8, 28, 9, "#3a3a3a");
      circle(26, 28, 9, "#3a3a3a");
      break;
    case "square_ball":
      rect(-30, -30, 60, 60, "#e5343a", 10);
      g.beginPath();
      g.moveTo(-30, 0);
      g.lineTo(30, 0);
      g.moveTo(0, -30);
      g.lineTo(0, 30);
      g.strokeStyle = "#fff3dc";
      g.lineWidth = 8;
      g.stroke();
      break;
    default:
      rect(-30, -24, 60, 50, "#e5343a");
      g.fillStyle = "#ffd21e";
      g.fillRect(-6, -24, 12, 50);
  }
  g.restore();
}

// The order letter of the machine: the toy wanted and the three seals, in order.
export function orderTexture(toyId, steps, pickById) {
  return canvasTexture(384, 448, (g, w, h) => {
    g.fillStyle = "#fffaf0";
    roundRect(g, 8, 8, w - 16, h - 16, 24);
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = "#e5343a";
    g.stroke();
    g.setLineDash([16, 14]);
    g.lineWidth = 6;
    g.strokeStyle = "#2fa35a";
    roundRect(g, 26, 26, w - 52, h - 52, 16);
    g.stroke();
    g.setLineDash([]);
    drawToy(g, toyId, w / 2, h * 0.38, 190);
    const n = steps.length;
    steps.forEach((id, i) => {
      const p = pickById(id);
      if (!p) return;
      const x = w / 2 + (i - (n - 1) / 2) * 104;
      const y = h * 0.8;
      g.beginPath();
      g.arc(x, y, 42, 0, Math.PI * 2);
      g.fillStyle = p.color;
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = "#fff";
      g.stroke();
      drawSeal(g, p.seal, x, y + 2, 52, "#fff");
    });
  });
}

// The Hub: the big board of the night's deliveries.
export function hubTexture(title, subtitle, picks) {
  return cached(`hub:${title}:${subtitle}`, () =>
    canvasTexture(1024, 640, (g, w, h) => {
      g.fillStyle = "#1f4d3a";
      roundRect(g, 0, 0, w, h, 40);
      g.fill();
      g.lineWidth = 22;
      g.strokeStyle = "#b5733c";
      g.stroke();
      g.fillStyle = "#ffd21e";
      g.textAlign = "center";
      fitText(g, title, w * 0.8, 120, "bold", FONT_FUN);
      g.fillText(title, w / 2, 130);
      g.fillStyle = "#f5f1e6";
      fitText(g, subtitle, w * 0.85, 46);
      g.fillText(subtitle, w / 2, 195);
      const rows = 4;
      for (let i = 0; i < rows; i++) {
        const y = 270 + i * 88;
        const p = picks[i % picks.length];
        g.fillStyle = "rgba(255,255,255,0.1)";
        roundRect(g, 70, y - 34, w - 140, 70, 18);
        g.fill();
        if (p) {
          g.beginPath();
          g.arc(120, y, 26, 0, Math.PI * 2);
          g.fillStyle = p.color;
          g.fill();
          drawSeal(g, p.seal, 120, y + 1, 32, "#fff");
        }
        drawSmiley(g, 200, y, 28, "#f5f1e6", null);
        g.fillStyle = "rgba(255,255,255,0.75)";
        for (let k = 0; k < 5; k++) {
          roundRect(g, 260 + k * 110, y - 8, 80 - (k % 2) * 30, 16, 8);
          g.fill();
        }
        g.strokeStyle = "#7fe08e";
        g.lineWidth = 12;
        g.beginPath();
        g.moveTo(w - 160, y);
        g.lineTo(w - 136, y + 22);
        g.lineTo(w - 96, y - 22);
        g.stroke();
      }
    }),
  );
}

// The front grille of the small golden machine.
export function grilleTexture() {
  return cached("grille", () =>
    canvasTexture(256, 128, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, "#f7d77a");
      grd.addColorStop(1, "#c99a2e");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(90, 60, 10, 0.55)";
      for (let y = 10; y < h - 6; y += 12)
        for (let x = 10 + ((y / 12) % 2) * 6; x < w - 6; x += 12) {
          g.beginPath();
          g.arc(x, y, 3.2, 0, Math.PI * 2);
          g.fill();
        }
    }),
  );
}

export function stripesTexture(a, b, n = 6) {
  return cached(`stripes:${a}:${b}:${n}`, () =>
    canvasTexture(128, 128, (g, w, h) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? b : a;
        g.fillRect((i * w) / n, 0, w / n + 1, h);
      }
    }),
  );
}

// Night sky: dark blue at the top, a soft glow at the horizon.
export function skyTexture() {
  return cached("sky", () =>
    canvasTexture(16, 512, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, "#050a1f");
      grd.addColorStop(0.3, "#0d1a45");
      grd.addColorStop(0.44, "#1d3170");
      grd.addColorStop(0.5, "#3d5298");
      grd.addColorStop(0.52, "#5c6aa6");
      grd.addColorStop(1, "#2a3668");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }),
  );
}

export function moonTexture() {
  return cached("moon", () =>
    canvasTexture(256, 256, (g, w) => {
      const r = g.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2);
      r.addColorStop(0, "rgba(255,248,220,1)");
      r.addColorStop(0.62, "rgba(255,244,205,1)");
      r.addColorStop(0.66, "rgba(255,240,200,0.35)");
      r.addColorStop(1, "rgba(255,240,200,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, w, w);
      g.fillStyle = "rgba(214, 196, 150, 0.35)";
      for (const [x, y, r] of [[0.4, 0.38, 0.07], [0.6, 0.58, 0.09], [0.44, 0.64, 0.05], [0.62, 0.34, 0.04]]) {
        g.beginPath();
        g.arc(x * w, y * w, r * w, 0, Math.PI * 2);
        g.fill();
      }
    }),
  );
}

// Micro Duck's mystery letter: a cream envelope closed with a red wax seal stamped with a duck foot.
export function duckLetterTexture() {
  return canvasTexture(256, 180, (g, w, h) => {
    g.fillStyle = "#fff3d6";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#e2c48e";
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.beginPath();
    g.moveTo(6, 8);
    g.lineTo(w / 2, h * 0.58);
    g.lineTo(w - 6, 8);
    g.stroke();
    g.fillStyle = "#c9262c";
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = i % 2 ? 46 : 52;
      g.lineTo(w / 2 + Math.cos(a) * r, h * 0.58 + Math.sin(a) * r);
    }
    g.fill();
    g.fillStyle = "#e5343a";
    g.beginPath();
    g.arc(w / 2, h * 0.58, 40, 0, Math.PI * 2);
    g.fill();
    drawDuckFoot(g, w / 2, h * 0.58, 58, "#ffd0a0");
  });
}

// ---- the factory-house -----------------------------------------------------------------------
// A seeded random, so the textures are the same on every load.
function seeded(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// Warm lime plaster, softly mottled.
export function plasterTexture(base = "#e2cba4", repeat = [4, 3]) {
  return cached(`plaster:${base}:${repeat}`, () =>
    canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      const r = seeded(11);
      for (let i = 0; i < 220; i++) {
        g.fillStyle = r() < 0.5 ? "rgba(120, 80, 40, 0.05)" : "rgba(255, 250, 235, 0.07)";
        g.beginPath();
        g.ellipse(r() * w, r() * h, 6 + r() * 26, 4 + r() * 16, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }, { repeat }),
  );
}

// Old red-brown bricks with pale mortar.
export function brickTexture(repeat = [8, 1]) {
  return cached(`brick:${repeat}`, () =>
    canvasTexture(256, 128, (g, w, h) => {
      g.fillStyle = "#cdb9a0";
      g.fillRect(0, 0, w, h);
      const r = seeded(5);
      const cols = ["#9a4a36", "#8c4030", "#a65640", "#7e3a2c", "#a14e3a"];
      const bh = h / 4, bw = w / 4;
      for (let row = 0; row < 4; row++)
        for (let i = -1; i < 5; i++) {
          const x = i * bw + (row % 2) * bw * 0.5;
          g.fillStyle = cols[(r() * cols.length) | 0];
          g.beginPath();
          g.roundRect(x + 3, row * bh + 3, bw - 6, bh - 6, 4);
          g.fill();
        }
    }, { repeat }),
  );
}

// Wooden planks (floor, doors, the roof seen from inside): `dir` "h" or "v".
export function planksTexture(base = "#7a5236", repeat = [6, 6], dir = "h", n = 5) {
  return cached(`planks:${base}:${repeat}:${dir}:${n}`, () =>
    canvasTexture(256, 256, (g, w, h) => {
      const c = new THREE.Color(base);
      const r = seeded(3);
      if (dir === "v") {
        g.translate(w, 0);
        g.rotate(Math.PI / 2);
      }
      for (let i = 0; i < n; i++) {
        const k = 0.9 + r() * 0.2;
        g.fillStyle = `#${c.clone().multiplyScalar(k).getHexString()}`;
        g.fillRect(0, (i * h) / n, w, h / n);
        g.fillStyle = "rgba(30, 15, 5, 0.45)";
        g.fillRect(0, (i * h) / n, w, 2);
        g.fillRect((((i * 97) % w) + w * 0.4) % w, (i * h) / n, 2, h / n);
        g.strokeStyle = "rgba(40, 20, 8, 0.12)";
        g.lineWidth = 1.5;
        for (let k2 = 0; k2 < 3; k2++) {
          g.beginPath();
          const y = (i * h) / n + 8 + k2 * (h / n / 3.5);
          g.moveTo(0, y);
          g.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y + 1);
          g.stroke();
        }
      }
    }, { repeat }),
  );
}

// Inside walls: dark panelling below, a deep green painted wall with faint gold stars above.
export function interiorWallTexture(repeat = [6, 1]) {
  return cached(`inwall:${repeat}`, () =>
    canvasTexture(256, 512, (g, w, h) => {
      const top = g.createLinearGradient(0, 0, 0, h);
      top.addColorStop(0, "#22392f");
      top.addColorStop(1, "#2f5040");
      g.fillStyle = top;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(232, 190, 110, 0.16)";
      for (const [x, y] of [[0.25, 0.12], [0.75, 0.3], [0.25, 0.48], [0.75, 0.66]]) drawSeal(g, "star", x * w, y * h, 18, "rgba(232, 190, 110, 0.18)");
    }, { repeat }),
  );
}

// A lit window seen from outside: warm light, brighter at the centre, a cross of mullions,
// a little frost in the corners. The emissive map of the panes.
export function warmWindowTexture(cols = 2, rows = 2) {
  return cached(`warmwin:${cols}:${rows}`, () =>
    canvasTexture(128, 160, (g, w, h) => {
      const rad = g.createRadialGradient(w / 2, h * 0.6, 4, w / 2, h * 0.55, h * 0.75);
      rad.addColorStop(0, "#fff0c8");
      rad.addColorStop(0.45, "#ffc56e");
      rad.addColorStop(1, "#d9822e");
      g.fillStyle = rad;
      g.fillRect(0, 0, w, h);
      // a hint of shelves and toys inside
      g.fillStyle = "rgba(120, 50, 20, 0.35)";
      g.fillRect(0, h * 0.7, w, 5);
      for (const [x, c, s] of [[0.2, "rgba(200,40,50,0.5)", 18], [0.5, "rgba(40,120,70,0.5)", 14], [0.78, "rgba(230,170,40,0.55)", 20]]) {
        g.fillStyle = c;
        g.fillRect(x * w - s / 2, h * 0.7 - s, s, s);
      }
      g.fillStyle = "#3b2416";
      for (let i = 1; i < cols; i++) g.fillRect((i * w) / cols - 3, 0, 6, h);
      for (let i = 1; i < rows; i++) g.fillRect(0, (i * h) / rows - 3, w, 6);
      g.fillStyle = "rgba(255, 255, 255, 0.55)";
      for (const [x, y, s] of [[0, 0, 1], [w, 0, -1]]) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + s * 22, y);
        g.quadraticCurveTo(x + s * 8, y + 8, x, y + 24);
        g.fill();
      }
    }),
  );
}

// A window seen from inside: the blue snowy night, a few flakes, frost at the bottom.
export function nightWindowTexture(cols = 2, rows = 3) {
  return cached(`nightwin:${cols}:${rows}`, () =>
    canvasTexture(128, 192, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, "#0d1c4a");
      grd.addColorStop(0.65, "#2a4592");
      grd.addColorStop(1, "#5d78c4");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      const r = seeded(9);
      g.fillStyle = "rgba(255,255,255,0.8)";
      for (let i = 0; i < 26; i++) {
        g.beginPath();
        g.arc(r() * w, r() * h * 0.85, 0.8 + r() * 1.6, 0, Math.PI * 2);
        g.fill();
      }
      // snowy hills and a fir far away
      g.fillStyle = "#c9d6f2";
      g.beginPath();
      g.moveTo(0, h * 0.86);
      g.quadraticCurveTo(w * 0.35, h * 0.76, w * 0.6, h * 0.84);
      g.quadraticCurveTo(w * 0.85, h * 0.9, w, h * 0.82);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
      g.fillStyle = "#1d3a3a";
      g.beginPath();
      g.moveTo(w * 0.72, h * 0.58);
      g.lineTo(w * 0.82, h * 0.82);
      g.lineTo(w * 0.62, h * 0.82);
      g.fill();
      g.fillStyle = "#3a2418";
      for (let i = 1; i < cols; i++) g.fillRect((i * w) / cols - 3, 0, 6, h);
      for (let i = 1; i < rows; i++) g.fillRect(0, (i * h) / rows - 3, w, 6);
    }),
  );
}

// The red runner down the aisle: deep red, a gold border, small gold stars.
export function rugTexture(repeat = [1, 6]) {
  return cached(`rug:${repeat}`, () =>
    canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = "#8e1f2a";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#d9a441";
      g.fillRect(14, 0, 10, h);
      g.fillRect(w - 24, 0, 10, h);
      g.fillStyle = "#6e1520";
      g.fillRect(30, 0, 4, h);
      g.fillRect(w - 34, 0, 4, h);
      drawSeal(g, "star", w / 2, h * 0.25, 40, "rgba(217, 164, 65, 0.55)");
      drawSeal(g, "tree", w / 2, h * 0.75, 40, "rgba(217, 164, 65, 0.35)");
    }, { repeat }),
  );
}

// The clock of the gable: cream face, gold numerals, a red ring (the game's clock).
export function clockFaceTexture() {
  return cached("clockface", () =>
    canvasTexture(512, 512, (g, w) => {
      const c = w / 2;
      const grd = g.createRadialGradient(c, c * 0.9, 10, c, c, c);
      grd.addColorStop(0, "#fffaf0");
      grd.addColorStop(1, "#f1e2c2");
      g.fillStyle = grd;
      g.beginPath();
      g.arc(c, c, c - 4, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 26;
      g.strokeStyle = "#b8242e";
      g.stroke();
      g.fillStyle = "#3a2414";
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const big = i % 3 === 0;
        g.save();
        g.translate(c + Math.sin(a) * c * 0.76, c - Math.cos(a) * c * 0.76);
        g.rotate(a);
        g.fillStyle = big ? "#b8242e" : "#3a2414";
        g.fillRect(-(big ? 9 : 5), -(big ? 26 : 16), big ? 18 : 10, big ? 52 : 32);
        g.restore();
      }
    }),
  );
}

// A soft round shadow for the ground under things (multiplied).
export function contactTexture() {
  return cached("contact", () =>
    canvasTexture(128, 128, (g, w) => {
      const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      r.addColorStop(0, "rgba(0,0,0,0.75)");
      r.addColorStop(0.45, "rgba(0,0,0,0.42)");
      r.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, w, w);
    }),
  );
}

// A wooden sign board: dark green, a thin gold frame, cream letters.
export function signTexture(text, o = {}) {
  const w = o.w ?? 768, h = o.h ?? 192;
  return cached(`sign:${text}:${w}x${h}:${o.bg ?? ""}`, () =>
    canvasTexture(w, h, (g) => {
      g.fillStyle = o.bg ?? "#1f4a38";
      g.beginPath();
      g.roundRect(0, 0, w, h, h * 0.16);
      g.fill();
      g.lineWidth = h * 0.045;
      g.strokeStyle = "#e3b45a";
      g.beginPath();
      g.roundRect(h * 0.09, h * 0.09, w - h * 0.18, h - h * 0.18, h * 0.1);
      g.stroke();
      const size = fitText(g, text, w - h * 0.6, h * 0.5, "bold", FONT);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "rgba(0,0,0,0.3)";
      g.fillText(text, w / 2 + 2, h / 2 + size * 0.06 + 3);
      g.fillStyle = o.fg ?? "#fbefd2";
      g.fillText(text, w / 2, h / 2 + size * 0.06);
    }),
  );
}

// ---- the hall's banners and the Elf of the month -------------------------------------------------
// A cloth banner: a coloured field with a gold border and a seal in the middle (heart, tree, star),
// a swallowtail cut at the bottom (the cut is in the alpha).
export function bannerTexture(color, seal) {
  return cached(`banner:${color}:${seal}`, () =>
    canvasTexture(256, 512, (g, w, h) => {
      const cut = h * 0.16;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(w, 0);
      g.lineTo(w, h);
      g.lineTo(w / 2, h - cut);
      g.lineTo(0, h);
      g.closePath();
      g.fillStyle = color;
      g.fill();
      g.save();
      g.clip();
      // soft folds
      for (let i = 0; i < 5; i++) {
        const x = (i + 0.5) * (w / 5);
        const gr = g.createLinearGradient(x - w / 10, 0, x + w / 10, 0);
        gr.addColorStop(0, "rgba(0,0,0,0)");
        gr.addColorStop(0.5, "rgba(0,0,0,0.12)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(x - w / 10, 0, w / 5, h);
      }
      g.restore();
      g.strokeStyle = "#f2c14e";
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(16, 10);
      g.lineTo(w - 16, 10);
      g.lineTo(w - 16, h - 26);
      g.lineTo(w / 2, h - cut - 14);
      g.lineTo(16, h - 26);
      g.closePath();
      g.stroke();
      drawSeal(g, seal, w / 2, h * 0.4, w * 0.62, "#fbefd2", "#f2c14e", 6);
    }),
  );
}

// Micro Duck's portrait for the Elf of the month frame: a warm red ground with gold stars, Micro
// Duck from the front, a gold medal on his scarf. The canvas holds a painted duck at first (and for
// good if his model cannot be loaded); duck-portrait.js then paints him over from his 3D model.
// Drawn on a 384 × 480 page, stored at twice that.
export const PORTRAIT = { w: 384, h: 480, scale: 2 };
export function duckPortraitTexture() {
  return cached("duck-portrait", () =>
    canvasTexture(PORTRAIT.w * PORTRAIT.scale, PORTRAIT.h * PORTRAIT.scale, (g) => {
      g.scale(PORTRAIT.scale, PORTRAIT.scale);
      const w = PORTRAIT.w, h = PORTRAIT.h;
      paintPortraitGround(g, w, h);
      paintPortraitDuck(g, w, h);
      paintPortraitMedal(g, w / 2 - 48, h * 0.72, 1);
    }),
  );
}

// The ground: a warm red glow and scattered gold stars.
export function paintPortraitGround(g, w, h) {
  const bg = g.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h * 0.45, h * 0.7);
  bg.addColorStop(0, "#d8484a");
  bg.addColorStop(1, "#7e1a22");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const r = seeded(7);
  for (let i = 0; i < 16; i++) drawSeal(g, "star", r() * w, r() * h * 0.9, 14 + r() * 16, "rgba(255,214,120,0.55)");
}

// The gold medal on its red ribbon, the ribbon's knot at (x, y), `k` its size.
export function paintPortraitMedal(g, x, y, k = 1) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = "#c8323c";
  g.beginPath();
  g.moveTo(-18, 0);
  g.lineTo(0, 67);
  g.lineTo(18, 0);
  g.fill();
  g.fillStyle = "#ffd21e";
  g.strokeStyle = "#b98a1e";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, 77, 30, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  drawSeal(g, "star", 0, 77, 36, "#fff3b0");
  g.restore();
}

// The painted duck, until his model is drawn over it.
function paintPortraitDuck(g, w, h) {
      const cx = w / 2;
      // shoulders: the body and the scarf
      g.fillStyle = "#f3ead8";
      g.beginPath();
      g.roundRect(cx - 120, h * 0.74, 240, h * 0.4, 50);
      g.fill();
      g.fillStyle = "#e5343a";
      g.beginPath();
      g.roundRect(cx - 118, h * 0.7, 236, 46, 22);
      g.fill();
      g.beginPath();
      g.roundRect(cx + 34, h * 0.72, 44, 110, 14);
      g.fill();
      g.fillStyle = "#fbf7f0";
      g.fillRect(cx + 34, h * 0.72 + 80, 44, 14);
      // the head: a cream rounded box, a grey rim
      g.fillStyle = "#5a5660";
      g.beginPath();
      g.roundRect(cx - 112, h * 0.3, 224, 196, 46);
      g.fill();
      g.fillStyle = "#f6eedd";
      g.beginPath();
      g.roundRect(cx - 104, h * 0.3 + 6, 208, 184, 40);
      g.fill();
      // the big round eye, a lens with two catch-lights
      const ey = h * 0.3 + 80;
      g.fillStyle = "#f08a2a";
      g.beginPath();
      g.arc(cx, ey, 58, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#2a2430";
      g.beginPath();
      g.arc(cx, ey, 44, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#4a6aa8";
      g.beginPath();
      g.arc(cx, ey, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(cx - 14, ey - 16, 11, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(cx + 14, ey + 12, 5, 0, Math.PI * 2);
      g.fill();
      // the beak, and a happy little mouth line
      g.fillStyle = "#f59a32";
      g.beginPath();
      g.ellipse(cx, ey + 82, 46, 18, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#b5601a";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(cx, ey + 72, 30, 0.25 * Math.PI, 0.75 * Math.PI);
      g.stroke();
      // pink cheeks
      g.fillStyle = "rgba(255,120,140,0.5)";
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(cx + s * 76, ey + 46, 18, 11, 0, 0, Math.PI * 2);
        g.fill();
      }
      // the elf hat: a green bent cone, a white fur band, a pompom
      const hy = h * 0.3 + 8;
      g.fillStyle = "#2fa35a";
      g.beginPath();
      g.moveTo(cx - 100, hy);
      g.quadraticCurveTo(cx - 40, hy - 150, cx + 70, hy - 150);
      g.quadraticCurveTo(cx + 130, hy - 150, cx + 150, hy - 96);
      g.quadraticCurveTo(cx + 70, hy - 110, cx + 100, hy);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(0,0,0,0.12)";
      g.beginPath();
      g.moveTo(cx + 20, hy);
      g.quadraticCurveTo(cx + 60, hy - 110, cx + 140, hy - 110);
      g.quadraticCurveTo(cx + 70, hy - 100, cx + 100, hy);
      g.fill();
      g.fillStyle = "#fbf7f0";
      g.beginPath();
      g.roundRect(cx - 116, hy - 22, 232, 42, 21);
      g.fill();
      g.beginPath();
      g.arc(cx + 152, hy - 92, 24, 0, Math.PI * 2);
      g.fill();
}

// A brass plaque: a gold plate, a darker rim, the caption in dark brown.
export function plaqueTexture(text) {
  return cached(`plaque:${text}`, () =>
    canvasTexture(768, 160, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#ffe08a");
      gr.addColorStop(0.5, "#e8b44a");
      gr.addColorStop(1, "#c08a2a");
      g.fillStyle = gr;
      g.beginPath();
      g.roundRect(0, 0, w, h, 28);
      g.fill();
      g.strokeStyle = "#8a5a18";
      g.lineWidth = 8;
      g.beginPath();
      g.roundRect(14, 14, w - 28, h - 28, 18);
      g.stroke();
      const size = fitText(g, text, w - 90, h * 0.5, "bold", FONT);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "rgba(255,255,255,0.4)";
      g.fillText(text, w / 2, h / 2 + size * 0.06 + 2);
      g.fillStyle = "#4a2a10";
      g.fillText(text, w / 2, h / 2 + size * 0.06);
    }),
  );
}
