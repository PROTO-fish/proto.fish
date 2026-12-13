// The duck choir on its own (#161): a snowy stage at night, the five carol cards, and the Micro
// Ducks singing the one picked (web/factory/choir.js), then the cards again. No robot, no story.
// `?mute=1`: silent (the beaks still keep time). Labels from the content packs, by the browser's
// language, French first.

import * as THREE from "three";
import { createDuck } from "./factory/duck.js";
import { buildChoirStage } from "./choir-stage.js";
import { createConcertLook } from "./concert-look.js";
import { snowfall } from "./winter.js";
import { createFlock } from "./factory/flock.js";
import { createChoir } from "./factory/choir.js";
import { CHOIR_PIECES } from "./factory/choir-pieces.js";
import { createChoirPlayer } from "./factory/chorale/player.js";
import { createTasks, ease } from "./factory/tasks.js";
import { carolArt } from "./factory/menu-art.js";

const LANGS = ["fr", "en", "de", "es", "pt"];
const CARDS = ["jingle_bells", "we_wish_you", "deck_the_halls", "o_tannenbaum", "les_anges"];
const DUCK = 1.15;
const root = document.getElementById("choir");
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// ---- the words ---------------------------------------------------------------------------------
const lang = [params.get("lang"), ...(navigator.languages ?? [navigator.language])]
  .map((l) => String(l ?? "").slice(0, 2).toLowerCase())
  .find((l) => LANGS.includes(l)) ?? "fr";
document.documentElement.lang = lang;
const pack = await fetch(new URL(`content/${lang}/pack.json`, import.meta.url))
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}));
const title = pack.modes?.choir?.label ?? "La chorale";
const label = (id) => pack.carols?.[id]?.label ?? id;

// ---- the stage: a warm night sky, the village square (choir-stage.js) ---------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
// real shadows: with only the soft blob under them the ducks look as if they float (#161)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.className = "factory-canvas";
root.append(renderer.domElement);

const scene = new THREE.Scene();
const sky = document.createElement("canvas");
sky.width = 2;
sky.height = 256;
{
  const c = sky.getContext("2d"), grad = c.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#0d1840");
  grad.addColorStop(0.55, "#2c3a78");
  grad.addColorStop(1, "#8a6f9a");
  c.fillStyle = grad;
  c.fillRect(0, 0, 2, 256);
}
scene.background = new THREE.CanvasTexture(sky);
scene.background.colorSpace = THREE.SRGBColorSpace;
scene.fog = new THREE.Fog("#5a4f80", 35, 95);

const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);
const look = new THREE.Vector3();
const VIEW = {
  cards: { pos: new THREE.Vector3(0, 5.2, 22), look: new THREE.Vector3(0, 2.6, 4) },
  choir: { pos: new THREE.Vector3(0, 4.0, 19.5), look: new THREE.Vector3(0, 2.2, 6.0) }, // all four sections, end to end
};
// Keep the concert camera's musical offsets out of the next frame's tween.
const basePosition = VIEW.cards.pos.clone();
camera.position.copy(basePosition);
look.copy(VIEW.cards.look);

// a warm night: a golden key light, a soft sky, the windows and lanterns for the rest
scene.add(new THREE.HemisphereLight("#c8c4ff", "#ffe6c8", 1.25));
const key = new THREE.DirectionalLight("#ffcf8a", 1.9);
key.position.set(-9, 13, 16);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
scene.add(key);
const stage = buildChoirStage(scene);
// stars and falling snow
const dot = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d"), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();
const points = (n, place, size) => {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set(place(), i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: dot, transparent: true, depthWrite: false, fog: false }));
  scene.add(p);
  return p;
};
points(500, () => {
  const a = Math.random() * Math.PI - Math.PI / 2, e = 0.12 + Math.random() * 1.2;
  return [Math.sin(a) * 180 * Math.cos(e), 180 * Math.sin(e), -Math.cos(a) * 180 * Math.cos(e)];
}, 1.2);
const snow = snowfall();
scene.add(snow);

// ---- the ducks --------------------------------------------------------------------------------
const micro = createDuck();
micro.group.scale.setScalar(DUCK);
scene.add(micro.group);
const flock = createFlock(scene, DUCK);
const ducks = [{ id: "micro", spec: { voice: 1 }, duck: micro, g: micro.group, size: DUCK }, ...flock.list];


// ---- the loop, the tasks, the moves (as in finale.js) ------------------------------------------
const frameLook = createConcertLook({ THREE, scene, renderer, camera, stage, key, ducks });
const frames = new Set();
const tasks = createTasks((f) => (frames.add(f), () => frames.delete(f)));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const turn = (task, f, yaw, ms) => {
  const from = f.g.rotation.y, d = wrap(yaw - from);
  return task.tween(ms, (k) => (f.g.rotation.y = from + d * k));
};
async function go(task, f, x, z, { speed = 5, motion = "walk", face = 0, turnMs = 180 } = {}) {
  const from = f.g.position.clone().setY(0), to = new THREE.Vector3(x, 0, z), dist = from.distanceTo(to);
  if (dist > 0.05) {
    f.duck.play(motion);
    await turn(task, f, Math.atan2(to.x - from.x, to.z - from.z), turnMs);
    await task.tween((dist / speed) * 1000, (k) => f.g.position.lerpVectors(from, to, k), ease.linear);
  }
  if (face != null) await turn(task, f, face, 200);
  f.duck.play("idle");
}
function camTo(v, ms) {
  tasks.abort("cam");
  return tasks.run("cam", async (task) => {
    const p0 = basePosition.clone(), l0 = look.clone();
    await task.tween(ms, (k) => {
      basePosition.lerpVectors(p0, v.pos, k);
      look.lerpVectors(l0, v.look, k);
    }, ease.inOut);
  });
}

const player = createChoirPlayer();
player.setVolume(0.6);
let muted = params.get("mute") === "1";
player.setEnabled(!muted);
const env = { choir: player, reducedMotion, spotlight: false };
const choir = createChoir(env, { ducks: () => ducks, go, camTo, view: VIEW.choir, music: () => {} });
choir.stageCast();

function resize() {
  const w = root.clientWidth, h = root.clientHeight;
  renderer.setSize(w, h, false);
  snow.material.uniforms.height.value = renderer.domElement.height;
  camera.aspect = w / h;
  // the same width of stage on any screen: 40° high on a 16:9 screen, more on a narrower one
  camera.fov = Math.max(40, (2 * Math.atan(Math.tan((40 * Math.PI) / 360) * (16 / 9) / camera.aspect) * 180) / Math.PI);
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const f of [...frames]) f();
  micro.update(dt);
  flock.update(dt);
  // the flock turns its ducks' shadows off when their model arrives (flock.js): on, here
  for (const f of ducks) {
    if (f.cast || !f.duck.model) continue;
    f.cast = true;
    f.g.traverse((o) => {
      if (o.isMesh && o.name !== "contact" && !o.material.transparent) o.castShadow = true;
    });
  }
  stage.update(dt);
  if (!reducedMotion.matches) snow.material.uniforms.seconds.value += dt;
  camera.position.copy(basePosition);
  camera.lookAt(look);
  frameLook({ time: now / 1000, dt, cue: reducedMotion.matches ? null : choir.cue, look });
  renderer.render(scene, camera);
});

// ---- the cards, the mute button, the credit ----------------------------------------------------
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const carols = el("div", "f-menu f-carols");
const inner = el("div", "f-menu-inner");
const head = el("div", "f-carols-title", `<span>${esc(title)}</span>`);
const row = el("div", "f-carols-row");
CARDS.filter((id) => CHOIR_PIECES[id]).forEach((id) => {
  const art = carolArt[id];
  const b = el("button", "f-carol", `<span class="f-carol-ball">${art.svg}</span><span class="f-carol-name">${esc(label(id))}</span>`);
  b.style.setProperty("--b", art.color);
  b.dataset.piece = id;
  b.addEventListener("click", () => sing(id));
  row.append(b);
});
inner.append(head, row);
carols.append(inner);

const ICON = {
  on: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  off: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};
const [backingLabel, muteLabel] = {
  en: ["Instrumental accompaniment", "Mute"],
  fr: ["Accompagnement instrumental", "Couper le son"],
  de: ["Instrumentalbegleitung", "Stummschalten"],
  es: ["Acompañamiento instrumental", "Silenciar"],
  pt: ["Acompanhamento instrumental", "Silenciar"],
}[lang];
const backing = el("button", "c-mute c-backing", `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <path d="M8 5 21 2v14a3.6 3.1 0 1 1-2-2.8V7l-9 2v10a3.6 3.1 0 1 1-2-2.8Z"/>
  <path class="slash" d="m3 3 18 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
</svg>`);
backing.title = backingLabel;
backing.setAttribute("aria-label", backingLabel);
backing.setAttribute("aria-pressed", "true");
backing.addEventListener("click", () => {
  const enabled = backing.getAttribute("aria-pressed") !== "true";
  player.setAccompaniment(enabled);
  backing.setAttribute("aria-pressed", String(enabled));
});
const mute = el("button", "c-mute");
mute.title = muteLabel;
const showMute = () => {
  mute.innerHTML = muted ? ICON.off : ICON.on;
  mute.setAttribute("aria-pressed", String(muted));
  mute.setAttribute("aria-label", muteLabel);
};
mute.addEventListener("click", () => {
  muted = !muted;
  player.setEnabled(!muted);
  if (!muted) player.unlock();
  showMute();
});
showMute();

const credit = el(
  "div",
  "c-credit",
  `Micro Duck <a href="https://github.com/pollen-robotics/microduck_rl" target="_blank" rel="noopener">model</a> (CC BY-NC-SA 4.0) and duck ` +
    `<a href="https://github.com/pollen-robotics/microduck" target="_blank" rel="noopener">chorale</a> (Apache 2.0) by Pollen Robotics · <a href="https://proto.fish/">proto.fish</a>`,
);
root.append(carols, backing, mute, credit);

// the lit card: `?carol=<id>` lights one; the arrows move it, Enter or 1 to 5 sing
const cards = [...row.children];
let lit = Math.max(0, cards.findIndex((b) => b.dataset.piece === params.get("carol")));
const light = (i) => {
  lit = (i + cards.length) % cards.length;
  cards.forEach((b, j) => b.classList.toggle("is-lit", j === lit));
};
if (params.has("carol")) light(lit);
addEventListener("keydown", (e) => {
  if (busy || e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === "Enter" || e.key === " ") && e.target.closest?.("button, a")) return;
  const n = Number(e.key);
  if (e.key === "ArrowRight") light(lit + 1);
  else if (e.key === "ArrowLeft") light(lit - 1);
  else if (e.key === "Enter" || e.key === " ") sing(cards[lit].dataset.piece);
  else if (n >= 1 && n <= cards.length) {
    light(n - 1);
    sing(cards[lit].dataset.piece);
  } else return;
  e.preventDefault();
});

let busy = false;
async function sing(piece) {
  if (busy) return;
  busy = true;
  player.unlock(); // the click is the gesture browsers ask for before any sound
  carols.hidden = true;
  await tasks.run("choir", async (task) => {
    await choir.gather(task, piece);
    await choir.sing(task, piece);
  });
  camTo(VIEW.cards, 1400);
  carols.hidden = false;
  busy = false;
}
// any first touch, click or key unlocks the audio (iOS asks for pointerup / touchend / click)
for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"])
  addEventListener(type, () => player.unlock(), { capture: true, passive: true });
choir.prepare(cards[lit].dataset.piece); // the first score fetched while the children choose
