// The duck choir of the finale (#81, #99): after the group picture, every Micro Duck gathers and
// sings a four-part carol (`settings.choirPiece`, web/factory/choir-pieces.js). Seated by voice
// (the lowest voices sing bass, chorale/voice.js), in four sections from left to right: soprano,
// alto, tenor, bass; the small ones in front. Micro leads the opening with soft harmonies.
// The whole choir answers with the same phrase, and each beak and head follows its own
// part's notes. The voices (Pollen's duck chorale, ported) come from the screen's speakers.

import * as THREE from "three";
import { conduct } from "./performance.js";
import { arrangeIntro } from "./chorale/introductions.js";
import { renderAccompaniment } from "./chorale/accompaniment.js";
import { parseMidi, PARTS } from "./chorale/midi.js";
import { seat, singer, hash, lineCursor, renderAsync, duration, slew, TAU } from "./chorale/voice.js";
import { CHOIR_PIECES, choirPiece, soloOf } from "./choir-pieces.js";

export { soloOf };

const SAMPLE_RATE = 24000;
// where the sections stand (the stage's frame), left to right as the children see them
const SECTION_X = { soprano: -4.7, alto: -1.6, tenor: 1.6, bass: 4.8 };
const FRONT_Z = 7.6, BACK_Z = 5.9, SPACING = 1.5;
const SOLO_SPOT = [0, 9.76]; // heels clear the front fascia and its bulbs
// Six on the lower tread, four staggered in the gaps above. The GLB origin is
// 0.46 local units ahead of the sole centres, so larger ducks need a bigger offset.
const ROWS = [
  { z: FRONT_Z, marks: { tiny: -5.05, shy: -3.1, twinB: -1.2, twinA: 1.2, skater: 3.1, clumsy: 5.05 } },
  { z: 5.775, marks: { fast: -4.4, dancer: -2.35, woolly: 2.35, big: 4.4 } },
];

/** Who sings the solo: Micro Duck when he stands in the choir, else the smallest soprano. */
export function soloistOf(ducks, parts) {
  const micro = ducks.findIndex((f) => f.id === "micro");
  if (micro >= 0) return micro;
  let best = -1;
  ducks.forEach((f, i) => {
    if (parts[i] === "soprano" && (best < 0 || f.size < ducks[best].size)) best = i;
  });
  return best;
}

/**
 * What each duck sings, in order: the soloist the solo then its own part, the others their part
 * from the tutti on. Without a solo, everybody's part from the start.
 */
export function linesOf(score, parts, soloist) {
  const solo = soloOf(score);
  return parts.map((part, i) => {
    const own = score.notes.filter((n) => n.part === part && (!solo || n.start >= solo.tutti));
    return solo && i === soloist ? [...solo.notes, ...own] : own;
  });
}

// The beam of light on the soloist: a soft cone and a pool on the ground, added light (no lamp:
// a new light would make every material of the scene compile again).
function makeBeam() {
  const g = new THREE.Group();
  g.name = "choir-solo-light";
  const H = 9, R = 1.25;
  const cone = new THREE.ConeGeometry(R, H, 40, 1, true);
  // brighter near the lamp, fading to the ground; added light, so black is nothing
  const pos = cone.getAttribute("position"), col = new Float32Array(pos.count * 3), warm = new THREE.Color("#fff1c2");
  for (let i = 0; i < pos.count; i++) {
    const k = 0.18 + 0.5 * (pos.getY(i) / H + 0.5);
    col.set([warm.r * k, warm.g * k, warm.b * k], i * 3);
  }
  cone.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const glow = (o) => new THREE.MeshBasicMaterial({ vertexColors: !!o.v, color: o.c ?? "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(cone, glow({ v: true }));
  beam.position.y = H / 2;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(R * 1.05, 48), glow({ c: "#ffe7a0" }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.04;
  g.add(beam, pool);
  g.visible = false;
  return {
    group: g,
    set(k) {
      g.visible = k > 0.001;
      beam.material.opacity = 0.5 * k;
      pool.material.opacity = 0.35 * k;
    },
  };
}

const silentClock = (lead) => {
  const t0 = performance.now() / 1000 + lead;
  return { time: () => performance.now() / 1000 - t0, stop() {} };
};

const pieces = new Map();
/** The score of a carol, by its name (`settings.choirPiece`; fetched and parsed once). */
export function loadPiece(name) {
  const id = choirPiece(name);
  if (name && id !== name) console.warn(`[factory] choir: no piece "${name}", singing "${id}"`);
  if (!pieces.has(id)) {
    const url = new URL(`../assets/${CHOIR_PIECES[id]}`, import.meta.url);
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${r.status}`))))
      .then(parseMidi)
      .catch((e) => {
        pieces.delete(id);
        throw e;
      });
    pieces.set(id, p);
  }
  return pieces.get(id);
}

/** Where each duck stands, from its part and its size: { id: [x, z] }. */
export function choirSpots(ducks, parts) {
  const spots = {};
  if (ducks.length === 11 && ducks.every((d) => d.id === "micro" || ROWS.some(({ marks }) => Object.hasOwn(marks, d.id)))) {
    for (const d of ducks) {
      const row = ROWS.find(({ marks }) => Object.hasOwn(marks, d.id));
      spots[d.id] = row ? [row.marks[d.id], row.z + 0.46 * d.size] : SOLO_SPOT;
    }
    return spots;
  }
  for (const part of PARTS) {
    const here = ducks.filter((d, i) => parts[i] === part).sort((a, b) => a.size - b.size);
    const front = here.slice(0, Math.ceil(here.length / 2)), back = here.slice(front.length);
    const row = (list, z, shift) => list.forEach((d, k) => (spots[d.id] = [SECTION_X[part] + (k - (list.length - 1) / 2) * SPACING + shift, z]));
    row(front, FRONT_Z, 0);
    row(back, BACK_Z, back.length < front.length ? 0 : SPACING / 2);
  }
  // Keep Micro in a clear lane downstage, rather than threading him through the front row.
  if (spots.micro) spots.micro = SOLO_SPOT;
  return spots;
}

/**
 * env.spotlight: false for no beam of light on the soloist (the choir page, #161); he still steps out.
 * env.choirPiece: the carol to sing (`settings.choirPiece`, web/factory/choir-pieces.js), unless
 * gather and sing are given another (`piece`: the concert's, picked on the menu).
 * deps (from finale.js): { ducks() → the ducks on stage [{ id, spec, duck, g, size }], go(task, f, x,
 * z, opts), camTo(view, ms), view (the camera on the choir), music(fn) }.
 */
export function createChoir(env, deps) {
  let prepared = null;
  let cue = null; // Shared by the camera, lighting and performers; always on the audio clock.
  let beam = null;

  const seating = () => {
    const ducks = deps.ducks();
    const parts = seat(ducks.map((f) => f.spec.voice ?? 1));
    return { ducks, parts, soloist: soloistOf(ducks, parts) };
  };
  /** The score and the rendered voices for these ducks (rendered once per cast, in the background). */
  function prepare(piece = env.choirPiece) {
    const { ducks, parts, soloist } = seating();
    // Mute and a cappella are live mix controls, not different renders.
    const key = ducks.map((f, i) => `${f.id}:${parts[i]}`).join(",") + `/${soloist}@${piece ?? ""}`;
    if (prepared?.key === key) return prepared.promise;
    const promise = loadPiece(piece).then(async (score) => {
      const tuttiBeat = soloOf(score)?.tutti ?? 0;
      const tutti = tuttiBeat * 60 / score.bpm;
      const lines = linesOf(score, parts, soloist);
      const featuredAt = arrangeIntro(choirPiece(piece), lines, ducks.map((f) => f.id), tuttiBeat);
      const spots = choirSpots(ducks, parts);
      const singers = ducks.map((f, i) => ({
        ...singer(hash(f.id), parts[i], i), notes: lines[i],
        pan: Math.tanh(spots[f.id][0] / 3) * 0.18,
        soloGain: f.id === "micro" ? 2.25 : 1.45,
      }));
      const samples = await renderAsync(score, singers, { sr: SAMPLE_RATE, introS: featuredAt ? tutti : 0 });
      const length = Array.isArray(samples) ? samples[0].length : samples.length;
      const backing = renderAccompaniment(score, choirPiece(piece), SAMPLE_RATE, length, tutti);
      return { score, samples, backing, tutti, lines, featuredAt };
    });
    promise.catch((e) => {
      console.warn("[factory] choir:", e);
      if (prepared?.promise === promise) prepared = null;
    });
    prepared = { key, promise };
    return promise;
  }

  // Start close to each mark so the sections never have to walk through one another.
  function stageCast() {
    const { ducks, parts } = seating();
    const spots = choirSpots(ducks, parts);
    for (const f of ducks) {
      const [x, z] = spots[f.id];
      f.g.visible = true;
      f.g.position.set(x * 1.065, 0, z);
      f.g.rotation.y = -x * 0.025;
    }
  }

  // Everyone to their place, facing the children.
  async function gather(task, piece = env.choirPiece) {
    prepare(piece);
    const { ducks, parts } = seating();
    const spots = choirSpots(ducks, parts);
    deps.camTo(deps.view, 1400);
    await Promise.all(ducks.map((f) => deps.go(task, f, ...spots[f.id], { speed: 7, motion: f.spec.skates ? "skate" : "walk" })));
  }

  // The carol: the opening phrase, then every beak on its own part.
  async function sing(task, piece = env.choirPiece) {
    const { ducks, parts, soloist } = seating();
    const spots = choirSpots(ducks, parts);
    const placed = ducks.every((f) => Math.hypot(f.g.position.x - spots[f.id][0], f.g.position.z - spots[f.id][1]) < 0.3);
    if (!placed) await gather(task, piece);
    let ready = null;
    try {
      ready = await prepare(piece);
    } catch {
      return; // no piece: nobody sings, nothing breaks
    }
    task.check();
    const { score, samples, backing, tutti, lines, featuredAt } = ready;
    const beatS = 60 / score.bpm, end = duration(score);
    const solo = soloOf(score), star = solo ? ducks[soloist] : null;
    deps.music((m) => m?.play?.(null, { fadeMs: 900 }));
    // the soloist steps forward, into a beam of light
    const lit = star && env.spotlight !== false;
    if (star && !lit) await deps.go(task, star, ...SOLO_SPOT, { speed: 3.5, motion: star.spec.skates ? "skate" : "walk" });
    if (lit) {
      beam ??= makeBeam();
      star.g.parent?.add(beam.group);
      const [x, z] = SOLO_SPOT;
      beam.group.position.set(x, 0, z);
      task.finally(() => beam.set(0));
      await Promise.all([
        task.tween(700, (k) => beam.set(k)),
        deps.go(task, star, x, z, { speed: 3.5, motion: star.spec.skates ? "skate" : "walk" }),
      ]);
    }
    for (const f of ducks) f.duck.play("sing");
    const voices = ducks.map((f, i) => ({
      f,
      context: { id: f.id, index: i, part: parts[i], soloist: f === star, x: f.g.position.x, notes: lines[i] },
      cursor: lineCursor(lines[i], score.bpm),
      level: 0,
      open: 0,
      state: { open: 0, reach: 0, beat: 0, sway: 0 },
      onset: singer(hash(f.id), parts[i], i).onsetS,
    }));
    const lead = 0.4; // one short breath before the first note, independent of tempo
    const clock = env.choir?.start(samples, SAMPLE_RATE, lead, backing) ?? silentClock(lead);
    const finish = end + 1.6; // leave room for the staggered bow
    cue = { seconds: -lead, beat: -lead / beatS, beatS, tutti, end, piece: choirPiece(piece) };
    task.finally(() => {
      cue = null;
      clock.stop();
      for (const v of voices) v.f.duck.sing(null);
    });
    await new Promise((resolve, reject) => {
      // a hidden page draws no frame: the piece still ends on time
      const late = setTimeout(resolve, (lead + finish + 1) * 1000);
      task.finally(() => clearTimeout(late));
      const off = task.every((t, dt) => {
        const now = clock.time();
        const b = now / beatS; // beats since the first note
        cue.seconds = now;
        cue.beat = b;
        cue.reduced = !!env.reducedMotion?.matches;
        cue.dt = dt;
        cue.featured = featuredAt?.(b);
        const kL = slew(TAU.level, dt), kO = slew(TAU.open, dt);
        // the light goes down as the whole choir comes in
        if (lit) beam.set(Math.min(1, Math.max(0, (solo.tutti - b) / 1.5)));
        for (const v of voices) {
          const a = v.cursor.at(Math.max(0, now - v.onset));
          const on = now >= 0 && a.note ? 1 : 0;
          v.level += (on * a.level - v.level) * kL;
          v.open += (on * a.open - v.open) * kO;
          v.state.open = v.open * Math.min(1, v.level / 0.6);
          v.state.reach = a.reach;
          conduct(v.state, Object.assign(v.context, cue));
          v.f.duck.sing(v.state);
        }
        if (now >= finish) {
          off();
          resolve();
        }
      });
      task.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }).catch(() => task.check());
    task.check();
    for (const v of voices) v.f.duck.sing(null);
    for (const f of ducks) f.duck.play("idle");
  }

  return { stageCast, prepare, gather, sing, get cue() { return cue; } };
}
