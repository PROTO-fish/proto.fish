// Micro Duck, the clumsy apprentice: a small yellow biped duck robot with a red scarf and,
// once he has earned it, a green elf hat. Built from primitives for now. The interface stays
// small so that a real model can replace it later:
//
//   createDuck() → { group, play(motion) → Promise, update(dt), head, beak, hat, setHat(on) }
//
// The real Micro Duck (web/assets/microduck.glb, through models.js) is loaded at once and swapped
// in when ready; his gags are played with his joints. The primitive duck stays as the fallback
// when the model cannot be loaded. `head` is an anchor at the centre of the head, in the same
// units for both ducks: the hat lives there. `beak` is where he holds the mystery letter.
//
// play() animates the body only (the factory moves `group` around the scene). Motions:
// idle, walk, wave, slide, fall, hang, hide, ride, climb, wiggle, jump, cheer, quack, sing, and on the ice
// skate, spin, windmill, teeter, belly, bow (setSkates(on) puts his ice skates on); the gag names of the
// contract are accepted as aliases (waddle, slide_in, fall_in_bag, pull_lever,
// parcel). Looping motions (idle, walk, slide, hang, hide, ride, climb) keep going until the
// next play() and resolve after one cycle; the others resolve when they end, back to idle.
// sing: the choir (chorale/); sing(state) gives what the beak and head do now, { open (0..1, the
// beak, already at the note's level: on the real duck the lower shell of his head opens, hinged at
// the back), reach (0..1, how high in his part), beat (0..1, a nod on the
// beat), sway (-1..1), plus optional acting cues from performance.js }, or null.

import * as THREE from "three";
import { mat, mesh, group, G, white, addFace, blinker, addRim, contactShadow, roundedBox } from "./mats.js";
import { loadDuck, setJoint } from "./models.js";
import { christmasHat } from "./hats.js";

// The mystery letter of the Story, held in his beak by its top edge: a small card, its face (the
// duck-foot seal) turned up towards the cameras, which look down on him, and hanging below his eye,
// in front of his scarf. `grip`: how much of it is inside the beak.
/**
 * Whether a part of the real duck's head (its box, in the model's frame) is his beak: the lower
 * shell and its chin plate, as wide as the head and below its middle. The upper shell, the face
 * with the eye and the parts inside are not.
 */
export function isJaw(box, head) {
  const w = head.max.x - head.min.x, h = head.max.y - head.min.y;
  return box.max.x - box.min.x > 0.8 * w && box.max.y < head.min.y + 0.55 * h;
}
const JAW_OPEN = 0.3; // radians, the beak wide open

export const BEAK_LETTER = { w: 0.74, h: 0.52, d: 0.02, tilt: -0.62, roll: 0.12, grip: 0.05 };
/** Puts `obj` (a box of BEAK_LETTER's size, or any child) in his beak: it follows every head move. */
export function holdInBeak(duck, obj) {
  const { h, tilt, roll, grip } = BEAK_LETTER;
  duck.beak.add(obj);
  obj.rotation.set(tilt, 0, roll);
  // its top edge in the beak: the centre hangs half a card below, along the card's own down
  obj.position.set(0, -(h / 2 - grip), 0).applyEuler(obj.rotation);
  return obj;
}

const REAL_SCALE = 10.2; // the real duck is 0.264 m tall: about 2.7 units, to read well on a big screen

const ALIAS = {
  waddle: "walk",
  slide_in: "slide",
  fall_in_bag: "fall",
  pull_lever: "hang",
  parcel: "hang",
};
const LOOPS = new Set(["idle", "walk", "slide", "hang", "hide", "ride", "climb", "skate", "spin", "windmill", "teeter", "belly", "sing"]);
const DURATION = { idle: 1000, walk: 700, slide: 600, hang: 600, hide: 600, ride: 1000, climb: 600, wave: 1500, fall: 900, wiggle: 1400, jump: 650, cheer: 1300, quack: 900, sing: 1000, skate: 1100, spin: 500, windmill: 900, teeter: 400, belly: 400, bow: 1300 };
// the primitive duck has no skating motions: the nearest of its own
const PRIMITIVE = { skate: "slide", spin: "wiggle", windmill: "hang", teeter: "hang", belly: "fall", bow: "wave" };

// Concert pose, shared by the real robot and the fallback. The jaw stays on the audio envelope;
// only the lifted chin and cloth have inertia. Crouch is in robot metres, angles in radians.
function concertPose(P, v, dt) {
  const open = v?.open ?? 0, reach = v?.reach ?? 0, beat = v?.beat ?? 0, sway = v?.sway ?? 0;
  const bow = v?.bow ?? 0, breath = v?.breath ?? 0, poise = v?.poise ?? 0;
  const act = v?.reduced ? 0.42 : 1;
  const lift = THREE.MathUtils.damp(P.liftedChin, act * (0.12 + 0.17 * reach) * open, 16, dt);
  P.liftedChin = lift;
  P.open = open;
  P.pitch = 0.30 * bow + 0.024 * beat - 0.052 * breath - 0.045 * poise;
  P.roll = 0.044 * sway;
  P.turn = 0.021 * sway;
  P.crouch = 0.0045 * beat + 0.010 * bow + 0.0025 * Math.abs(sway);
  P.nod = -lift + 0.29 * beat + 0.24 * bow - 0.12 * breath - 0.096 * poise;
  P.neck = -0.38 * lift + 0.046 * beat + 0.05 * bow + 0.15 * breath + 0.06 * poise;
  P.yaw = (v?.look ?? 0) + 0.066 * sway;
  P.hroll = -0.16 * sway + 0.13 * (v?.tilt ?? 0);
  P.wing = 0.24 * breath + 0.16 * poise + 0.18 * bow + 0.11 * act * open;
  // The head moves first; when it stops, the hat and scarf catch up and pass through rest.
  const pitch = P.pitch + P.neck + P.nod, roll = P.roll + P.hroll;
  P.clothPitch = THREE.MathUtils.damp(P.clothPitch, pitch, 8, dt);
  P.clothRoll = THREE.MathUtils.damp(P.clothRoll, roll, 7, dt);
  P.trailPitch = v?.reduced ? 0 : THREE.MathUtils.clamp(P.clothPitch - pitch, -0.27, 0.27);
  P.trailRoll = v?.reduced ? 0 : THREE.MathUtils.clamp(P.clothRoll - roll, -0.14, 0.14);
}

// `opts`, for the other ducks of the finale (flock.js): { model (a model or its promise, instead of
// loading one), paint (the primitive duck's colour), scarf (its colour), seed (of the idle brain) }.
export function createDuck(opts = {}) {
  const root = new THREE.Group();
  root.name = "micro-duck";
  const shadow = contactShadow(root, 1.5, 1.3, 0.6);
  const hop = group(root);
  const body = group(hop, { p: [0, 0.62, 0] });
  const yellow = mat(opts.paint ?? "#ffd21e", { roughness: 0.45 });
  const orange = mat("#ff9a1e", { roughness: 0.5 });
  const grey = mat("#8d97a6", { metalness: 0.35, roughness: 0.35 });

  mesh(G.sphere(20), yellow, { p: [0, 0.32, 0], s: [0.42, 0.42, 0.38], parent: body });
  // belly panel with a light: a robot after all
  mesh(G.rbox(0.2), grey, { p: [0, 0.26, 0.33], s: [0.3, 0.24, 0.06], parent: body });
  const light = mesh(G.sphere(8), mat("#ff4a4a", { emissive: "#ff2020", emissiveIntensity: 1.2 }), { p: [0, 0.28, 0.37], s: 0.045, parent: body, shadow: false });
  const head = group(body, { p: [0, 0.86, 0.02] });
  const crown = group(head, { name: "duck-crown" });
  mesh(G.sphere(20), yellow, { s: 0.33, parent: head });
  const face = addFace(head, 0.33, { eyeY: 0.18, spread: 0.36, eyeSize: 0.16, smile: 0.0001, cheeks: true });
  face.smile.visible = false;
  const beak = group(head, { p: [0, -0.04, 0.3] });
  // where he holds something in his beak, in the crown's frame (the real duck moves it to his own)
  const holdAt = group(crown, { p: [0, -0.06, 0.38], name: "duck-beak" });
  mesh(G.sphere(12), orange, { p: [0, 0.02, 0.06], s: [0.17, 0.05, 0.14], parent: beak });
  const jaw = mesh(G.sphere(12), orange, { p: [0, -0.04, 0.04], s: [0.14, 0.04, 0.11], parent: beak });
  let voice = null;
  const song = { open: 0, liftedChin: 0, pitch: 0, roll: 0, turn: 0, crouch: 0,
    nod: 0, neck: 0, yaw: 0, hroll: 0, wing: 0, clothPitch: 0, clothRoll: 0, trailPitch: 0, trailRoll: 0,
    lift: [0, 0], fwd: [0, 0], foot: [0, 0] };
  // elf hat: a soft green Christmas hat flopping to the side, a white fur band, a pompom
  const HAT_REST = { p: new THREE.Vector3(0, 0.22, -0.02), r: new THREE.Euler(-0.25, 0, 0.12) };
  const { group: hat, tip, pom } = christmasHat(crown, { color: "#2fa35a", r: 0.25, h: 0.62, bend: 0.62, p: HAT_REST.p.toArray(), rot: [HAT_REST.r.x, HAT_REST.r.y, HAT_REST.r.z] });
  const POM = pom.position.clone();
  // scarf, red with a white stripe on its tail
  const scarf = mat(opts.scarf ?? "#e5343a", { roughness: 0.75, rim: true });
  mesh(G.torus(0.35, Math.PI * 2, 16), scarf, { p: [0, 0.68, 0], s: [0.27, 0.27, 0.3], r: [Math.PI / 2, 0, 0], parent: body });
  const tail = mesh(G.rbox(0.2), scarf, { p: [0.14, 0.5, 0.24], s: [0.1, 0.3, 0.05], r: [0.2, 0, 0.3], parent: body });
  mesh(G.box(), white(), { p: [0, -0.3, 0.1], s: [1.02, 0.18, 1.1], parent: tail, shadow: false });
  // wings
  const wings = [-1, 1].map((side) => {
    const pivot = group(body, { p: [side * 0.38, 0.45, 0] });
    mesh(G.sphere(12), mat("#f5c400", { roughness: 0.45 }), { p: [side * 0.06, -0.15, 0], s: [0.08, 0.22, 0.17], parent: pivot });
    return { pivot, side };
  });
  // legs (robot legs, orange feet)
  const legs = [-1, 1].map((side) => {
    const pivot = group(hop, { p: [side * 0.16, 0.68, 0] });
    mesh(G.cyl(8), grey, { p: [0, -0.3, 0], s: [0.045, 0.6, 0.045], parent: pivot });
    mesh(G.sphere(8), grey, { p: [0, -0.3, 0], s: 0.07, parent: pivot });
    mesh(G.sphere(10), orange, { p: [0, -0.62, 0.08], s: [0.12, 0.04, 0.18], parent: pivot });
    return pivot;
  });
  root.traverse((o) => {
    if (o.isMesh && o !== light) o.castShadow = true;
  });

  const blink = blinker(face.eyes);
  let mode = "idle", e = 0, resolveCurrent = null, timer = 0;

  function pose(m, t) {
    // defaults
    hop.position.y = 0;
    hop.rotation.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.position.y = 0.62;
    head.rotation.set(0, 0, 0, "XYZ");
    jaw.position.y = -0.04;
    wings[0].pivot.rotation.set(0, 0, 0);
    wings[1].pivot.rotation.set(0, 0, 0);
    legs[0].rotation.set(0, 0, 0);
    legs[1].rotation.set(0, 0, 0);
    hop.scale.setScalar(1);
    const w = (i, z, x = 0) => {
      wings[i].pivot.rotation.z = wings[i].side * z;
      wings[i].pivot.rotation.x = x;
    };
    switch (m) {
      case "idle": {
        const b = Math.sin(t * 2.4);
        body.position.y = 0.62 + b * 0.012;
        head.rotation.z = Math.sin(t * 0.8) * 0.08;
        w(0, 0.12 + b * 0.04);
        w(1, 0.12 + b * 0.04);
        break;
      }
      case "walk": {
        const s = Math.sin(t * 11);
        legs[0].rotation.x = s * 0.55;
        legs[1].rotation.x = -s * 0.55;
        hop.rotation.z = s * 0.14;
        hop.position.y = Math.abs(Math.cos(t * 11)) * 0.05;
        w(0, 0.5 + s * 0.2);
        w(1, 0.5 - s * 0.2);
        head.rotation.z = -s * 0.08;
        break;
      }
      case "slide": {
        body.rotation.x = 0.25;
        body.position.y = 0.5;
        legs[0].rotation.x = -0.4;
        legs[1].rotation.x = 0.3;
        hop.position.y = -0.08;
        w(0, 1.3 + Math.sin(t * 9) * 0.3);
        w(1, 1.3 - Math.sin(t * 9) * 0.3);
        hop.rotation.z = Math.sin(t * 5) * 0.12;
        jaw.position.y = -0.08;
        break;
      }
      case "fall": {
        const k = Math.min(1, t / 0.45);
        hop.rotation.x = k * 1.5;
        hop.position.y = Math.sin(Math.min(1, t / 0.45) * Math.PI) * 0.3;
        legs[0].rotation.x = -0.6 + Math.sin(t * 25) * 0.6 * k;
        legs[1].rotation.x = -0.6 - Math.sin(t * 25) * 0.6 * k;
        w(0, 1.6);
        w(1, 1.6);
        jaw.position.y = -0.09;
        break;
      }
      case "hang": {
        w(0, 2.9);
        w(1, 2.9);
        legs[0].rotation.x = Math.sin(t * 12) * 0.6;
        legs[1].rotation.x = -Math.sin(t * 12) * 0.6;
        hop.rotation.z = Math.sin(t * 4) * 0.1;
        jaw.position.y = -0.08;
        break;
      }
      case "hide": {
        body.position.y = 0.4;
        w(0, 0.1);
        w(1, 0.1);
        head.rotation.y = Math.sin(t * 2) * 0.5;
        break;
      }
      case "ride": {
        legs[0].rotation.x = -1.3;
        legs[1].rotation.x = -1.3;
        hop.position.y = -0.3;
        w(0, 0.3);
        w(1, 2.4 + Math.sin(t * 9) * 0.35);
        head.rotation.z = Math.sin(t * 1.5) * 0.1;
        break;
      }
      case "wave": {
        const up = Math.min(1, t * 4, (1.5 - t) * 4);
        w(1, 0.12 + up * (2.3 + Math.sin(t * 16) * 0.35));
        w(0, 0.12);
        head.rotation.z = up * 0.15;
        jaw.position.y = -0.04 - up * 0.04;
        break;
      }
      case "wiggle": {
        const env = Math.sin(Math.min(1, t / 1.4) * Math.PI);
        hop.rotation.z = Math.sin(t * 30) * 0.2 * env;
        hop.scale.set(1 + Math.sin(t * 22) * 0.05 * env, 1 - Math.sin(t * 22) * 0.05 * env, 1);
        w(0, 1 + Math.sin(t * 20) * 0.5);
        w(1, 1 - Math.sin(t * 20) * 0.5);
        break;
      }
      case "jump": {
        const k = Math.min(1, t / 0.65);
        hop.position.y = Math.sin(k * Math.PI) * 0.6;
        hop.scale.set(1, 1 + Math.sin(k * Math.PI) * 0.08, 1);
        w(0, 1.2 * Math.sin(k * Math.PI));
        w(1, 1.2 * Math.sin(k * Math.PI));
        legs[0].rotation.x = legs[1].rotation.x = -0.4 * Math.sin(k * Math.PI);
        break;
      }
      case "climb": {
        const s = Math.sin(t * 10);
        w(0, 2.6 + s * 0.35);
        w(1, 2.6 - s * 0.35);
        legs[0].rotation.x = -0.5 + s * 0.6;
        legs[1].rotation.x = -0.5 - s * 0.6;
        hop.rotation.z = s * 0.08;
        jaw.position.y = -0.07;
        break;
      }
      case "quack": {
        const env = Math.sin(Math.min(1, t / 0.9) * Math.PI);
        head.rotation.x = -0.45 * env;
        jaw.position.y = -0.04 - 0.07 * env * (0.6 + 0.4 * Math.abs(Math.sin(t * 18)));
        hop.position.y = env * 0.12;
        w(0, 0.3 + env * (1.2 + Math.sin(t * 22) * 0.3));
        w(1, 0.3 + env * (1.2 - Math.sin(t * 22) * 0.3));
        break;
      }
      case "cheer": {
        hop.position.y = Math.abs(Math.sin(t * 7)) * 0.35;
        w(0, 2.6 + Math.sin(t * 18) * 0.25);
        w(1, 2.6 - Math.sin(t * 18) * 0.25);
        jaw.position.y = -0.09;
        break;
      }
      case "sing": {
        // Body shifts over the legs, not the other way round. No hopping to mark time.
        body.position.y -= song.crouch * REAL_SCALE * 0.65;
        body.rotation.set(song.pitch, song.turn, song.roll);
        head.rotation.set(song.nod + 0.35 * song.neck, song.yaw, song.hroll, "YXZ");
        jaw.position.y -= 0.08 * song.open;
        w(0, 0.12 + song.wing + 1.4 * song.roll, 0.26 * song.pitch);
        w(1, 0.12 + song.wing - 1.4 * song.roll, 0.26 * song.pitch);
        break;
      }
    }
    tail.rotation.x = m === "sing" ? 0.2 + 0.35 * song.trailPitch : 0.2;
    tail.rotation.z = m === "sing" ? 0.3 + song.trailRoll : 0.3 + Math.sin(t * 2.5) * 0.1;
  }

  function update(dt) {
    e += dt;
    clock += dt;
    // the shadow stays on the ground under him, smaller when he is up in the air
    shadow.visible = Math.abs(root.rotation.x) < 0.5;
    const up = real ? real.lift() : 0;
    shadow.scale.set(1.5 - up * 0.6, 1.3 - up * 0.5, 1);
    if (mode === "sing") concertPose(song, voice, dt);
    if (real) real.pose(mode, e, clock);
    else {
      blink.update(dt);
      pose(PRIMITIVE[mode] ?? mode, e);
      light.material.emissiveIntensity = 0.8 + Math.sin(e * 4) * 0.4;
    }
    const concert = mode === "sing";
    tip.rotation.x = concert ? 0.52 * song.trailPitch : 0;
    tip.rotation.z = concert ? 0.62 * song.trailRoll : Math.sin(clock * 3) * 0.08;
    pom.position.x = POM.x + (concert ? -0.08 * song.trailRoll : Math.sin(clock * 3) * 0.015);
  }

  function play(name) {
    const m = ALIAS[name] ?? (DURATION[name] ? name : "walk");
    if (resolveCurrent) resolveCurrent();
    clearTimeout(timer);
    mode = m;
    e = 0;
    if (m === "sing") song.liftedChin = song.clothPitch = song.clothRoll = 0;
    return new Promise((resolve) => {
      resolveCurrent = resolve;
      timer = setTimeout(() => {
        if (resolveCurrent !== resolve) return;
        resolveCurrent = null;
        if (!LOOPS.has(m)) {
          mode = "idle";
          e = 0;
        }
        resolve();
      }, DURATION[m]);
    });
  }

  pose("idle", 0);
  let clock = 0, real = null;
  (opts.model ? Promise.resolve(opts.model) : loadDuck())
    .then((model) => {
      if (!model) return;
      real = realDuck(model, crown, scarf, holdAt, opts.seed, song);
      real.setSkates(skatesOn);
      root.add(real.group);
      hop.visible = false;
      real.pose(mode, e, clock);
    })
    .catch((err) => console.warn("[factory] Micro Duck model:", err)); // the primitive duck stays

  let skatesOn = false;
  function setSkates(on) {
    skatesOn = !!on;
    real?.setSkates(skatesOn);
  }

  function setHat(on) {
    hat.visible = !!on;
    hat.position.copy(HAT_REST.p);
    hat.rotation.copy(HAT_REST.r);
    hat.scale.setScalar(1);
  }

  return {
    group: root, play, update, hat, hatRest: HAT_REST, setHat, setSkates, beak: holdAt,
    sing(state) {
      voice = state ?? null;
    },
    get mode() {
      return mode;
    },
    head: crown,
    get height() {
      return real ? real.height : 1.75;
    },
    get model() {
      return real?.model ?? null;
    },
    get soles() {
      return real?.soles;
    },
  };
}

// ---- the real Micro Duck -------------------------------------------------------------------------
// Joint signs, measured on the model: hip_pitch, knee and ankle turn about ±x (left and right
// mirrored), so the legs are driven in "about +x" angles: hx > 0 swings the thigh back, kx > 0 the
// shin back, and the ankle keeps the foot flat. Head: head_pitch > 0 nods down, neck_pitch > 0
// leans back, head_yaw > 0 turns to his left (+x), head_roll > 0 tilts his head to his left.
function realDuck(model, crown, scarfMat, holdAt, seed = 0, song) {
  const S = REAL_SCALE;
  const J = model.joints;
  const root = new THREE.Group();
  root.name = "micro-duck-real";
  const hop = new THREE.Group();
  root.add(hop);
  const body = new THREE.Group();
  hop.add(body);
  // warmer colours than the plain printed parts: greys become cream and warm charcoal, with a rim
  // light, so that he reads as the star against the decor
  const warm = new Map();
  const hsl = {};
  model.group.traverse((o) => {
    if (!o.isMesh || model.painted) return; // a painted model keeps its own materials
    o.castShadow = true;
    const m0 = o.material;
    if (!warm.has(m0)) {
      const m = m0.clone();
      m.color.getHSL(hsl);
      if (hsl.s < 0.18) {
        const l = hsl.l;
        m.color.set(l > 0.6 ? "#f4e6cf" : l > 0.4 ? "#c9b69c" : l > 0.22 ? "#6e5f55" : "#3a302c");
      } else m.color.offsetHSL(0, 0.08, 0.02);
      m.roughness = 0.5;
      addRim(m, 0.9);
      warm.set(m0, m);
    }
    o.material = warm.get(m0);
  });

  // anchors in model space (metres), measured before the model is scaled
  model.group.updateMatrixWorld(true);
  const q = new THREE.Quaternion();
  const anchor = (node, at, scale) => {
    const g = new THREE.Group();
    g.position.copy(node.worldToLocal(at.clone()));
    g.quaternion.copy(node.getWorldQuaternion(q).invert());
    g.scale.setScalar(scale);
    node.add(g);
    return g;
  };
  const ownBox = (node) => {
    const b = new THREE.Box3();
    for (const c of node.children) if (c.isMesh) b.expandByObject(c);
    return b;
  };
  const headBox = new THREE.Box3().setFromObject(J.head_roll);
  const headCentre = headBox.getCenter(new THREE.Vector3());
  // the crown (hat, letter) in the primitive duck's units, a bit larger for the box head
  const crownAt = anchor(J.head_roll, headCentre, 1.0 / S);
  crownAt.add(crown);
  crown.position.set(0, 0, 0);
  // his beak: the head is a rounded box (±0.47 wide, ±0.3 high, ±0.63 deep in the crown's frame)
  // with one round eye in the middle of its front (y −0.12…0.19); the seam of its lower shell, at
  // the front under the eye, is his mouth. Measured on the GLB, as the hat's top of the head.
  holdAt.position.set(0, -0.2, 0.55);
  // the beak that sings: the lower shell (and its chin plate), on a hinge at the back of the seam
  const jawParts = J.head_roll.children.filter((c) => c.isMesh && (c.userData.flock ? c.userData.flock === "jaw" : isJaw(new THREE.Box3().setFromObject(c), headBox)));
  let jaw = null;
  if (jawParts.length) {
    const jb = new THREE.Box3();
    for (const c of jawParts) jb.expandByObject(c);
    const hinge = anchor(J.head_roll, new THREE.Vector3(headCentre.x, jb.max.y - 0.004, jb.min.z + 0.006), 1);
    for (const c of jawParts) hinge.attach(c);
    // a pink tongue in the lower shell: the open beak reads as a mouth, not as the servos inside
    const d = jb.max.z - jb.min.z, w = jb.max.x - jb.min.x;
    mesh(roundedBox(w * 0.7, 0.008, d * 0.55, 0.004), mat("#e0607a", { roughness: 0.55 }), { p: [0, -0.007, d * 0.55], parent: hinge, shadow: false });
    jaw = { hinge, rest: hinge.quaternion.clone(), q: new THREE.Quaternion(), x: new THREE.Vector3(1, 0, 0) };
  }
  // 0 shut, 1 wide open: the front drops (about the model's x, his left)
  function beak(k) {
    if (!jaw) return;
    jaw.hinge.quaternion.copy(jaw.rest).multiply(jaw.q.setFromAxisAngle(jaw.x, JAW_OPEN * Math.max(0, Math.min(1, k))));
  }
  // a red scarf round the bottom of the neck, its tail flying behind
  const neck = ownBox(J.neck_pitch);
  const nc = neck.getCenter(new THREE.Vector3());
  const scarf = anchor(J.neck_pitch, new THREE.Vector3(nc.x, neck.min.y + 0.012, nc.z), 1);
  const nr = Math.max(neck.max.x - neck.min.x, neck.max.z - neck.min.z) / 2 + 0.008;
  mesh(G.torus(0.42, Math.PI * 2, 16), scarfMat, { s: [nr, nr, nr * 1.2], r: [Math.PI / 2, 0, 0], parent: scarf });
  const tail = group(scarf, { p: [nr * 0.5, -0.004, -nr * 0.9], r: [0.5, 0, 0.35] });
  mesh(G.rbox(0.2), scarfMat, { p: [0, -0.02, 0], s: [0.016, 0.045, 0.006], parent: tail });
  mesh(G.box(), white(), { p: [0, -0.034, 0], s: [0.0165, 0.007, 0.0065], parent: tail, shadow: false });

  // ice skates: a white boot round each foot, a sole, a shiny blade with a curled toe (metres)
  const bootM = new THREE.MeshPhysicalMaterial({ color: "#fbfaf6", roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  addRim(bootM, 0.6);
  const bladeM = mat("#f2f6ff", { metalness: 1, roughness: 0.1, emissive: "#8fa8d0", emissiveIntensity: 0.35 });
  const cuffM = mat("#d8343a", { roughness: 0.55 });
  const laceM = mat("#e5343a", { roughness: 0.6 });
  const soleM = mat("#3a302c", { roughness: 0.6 });
  const BLADE = 0.022;
  const soles = [];
  const skates = ["left_ankle", "right_ankle"].map((name) => {
    const b = ownBox(J[name]);
    const c = b.getCenter(new THREE.Vector3());
    const w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z;
    const g = anchor(J[name], new THREE.Vector3(c.x, b.min.y, c.z), 1);
    // The skate mount is at the sole centre even when the skate mesh is hidden.
    soles.push({ anchor: g, width: w * S, depth: d * S, blade: BLADE * S });
    const bh = h * 0.95 + 0.008;
    mesh(roundedBox(w * 1.16, bh, d * 1.1, Math.min(w, d) * 0.22), bootM, { p: [0, bh / 2 - 0.002, 0], parent: g });
    mesh(roundedBox(w * 1.2, 0.012, d * 0.62, 0.005), cuffM, { p: [0, bh + 0.001, -d * 0.16], parent: g });
    for (let i = 0; i < 3; i++) mesh(G.box(), laceM, { p: [0, bh * (0.45 + i * 0.2), d * 0.56 - i * 0.01], s: [w * 0.75, 0.0035, 0.004], r: [-0.5, 0, 0], parent: g, shadow: false });
    mesh(G.box(), soleM, { p: [0, -0.003, 0], s: [w * 1.12, 0.004, d * 1.08], parent: g });
    mesh(G.box(), bladeM, { p: [0, -BLADE + 0.004, -d * 0.04], s: [0.005, 0.008, d * 1.3], parent: g });
    for (const z of [-0.34, 0.3]) mesh(G.box(), bladeM, { p: [0, -BLADE / 2 - 0.001, z * d], s: [0.007, BLADE - 0.008, 0.012], parent: g });
    mesh(G.torus(0.14, Math.PI * 0.8, 12), bladeM, { p: [0, -BLADE + 0.014, d * 0.6], s: 0.012, r: [0, Math.PI / 2, -Math.PI * 0.45], parent: g });
    g.visible = false;
    return g;
  });

  body.add(model.group);
  body.scale.setScalar(S);
  function setSkates(on) {
    for (const g of skates) g.visible = on;
    model.group.position.y = on ? BLADE : 0;
  }
  const height = model.height * S;

  const sj = (name, v) => setJoint(model, name, v);
  function leg(side, hx, kx, roll = 0, foot = 0, yaw = 0) {
    const p = side > 0 ? "left_" : "right_";
    sj(p + "hip_pitch", side * hx);
    sj(p + "knee", -side * kx);
    sj(p + "ankle", side * (foot - hx - kx));
    sj(p + "hip_roll", side * roll);
    sj(p + "hip_yaw", side * yaw);
  }
  function look(nod = 0, yaw = 0, roll = 0, neck = 0) {
    sj("neck_pitch", neck);
    sj("head_pitch", nod);
    sj("head_yaw", yaw);
    sj("head_roll", roll);
  }

  // ---- standing with both feet planted, for the idle ---------------------------------------------------
  // The trunk rolls, pitches and turns about the middle of the hips and sinks by `crouch` (metres);
  // each leg is solved so that its foot stays flat where it stands (the legs have no ankle roll, so
  // a roll keeps them vertical and bends one knee more: the real robot's weight shift).
  const L = legGeometry(model, root, ownBox);
  const piv = new THREE.Vector3(), pq = new THREE.Quaternion(), pe = new THREE.Euler(0, 0, 0, "YXZ");
  const clampJ = (v, a) => Math.max(-a, Math.min(a, v));
  function stand(P) {
    const toeRise = P.toe ? L.tiptoe(P.toe) : null;
    const crouch = P.crouch - (toeRise ? toeRise.y : 0);
    pe.set(P.pitch, P.turn, P.roll);
    pq.setFromEuler(pe);
    hop.quaternion.copy(pq);
    piv.set(0, (L.hipY + model.group.position.y) * S, L.hipZ * S);
    hop.position.copy(piv).applyQuaternion(pq).negate().add(piv);
    hop.position.y -= crouch * S;
    for (const side of [1, -1]) {
      const i = side > 0 ? 0 : 1;
      const drop = crouch - side * L.hipX * Math.sin(P.roll);
      const dy = drop + P.lift[i] + (toeRise ? toeRise.y : 0);
      const dz = P.fwd[i] + (toeRise ? toeRise.z : 0) + side * L.hipX * Math.sin(P.turn);
      // into the trunk's pitched frame
      const c = Math.cos(-P.pitch), s = Math.sin(-P.pitch);
      const wy = L.P0y + dy, wz = L.P0z + dz;
      const { hx, kx } = L.solve(wy * c - wz * s, wy * s + wz * c);
      leg(side, clampJ(hx, 1.2), clampJ(kx, 1.4), clampJ(-P.roll * side, 0.36), (P.toe || 0) + P.foot[i] - P.pitch, clampJ(P.turn * side, 0.42));
    }
    look(clampJ(P.nod, 0.8), clampJ(P.yaw, 1.45), clampJ(P.hroll, 0.42), Math.max(-0.6, Math.min(0.9, P.neck)));
  }
  const brain = idleBrain(seed);
  const aimAt = new THREE.Vector3();
  // where "the action" (the middle of the stage) and the camera are, as a head yaw and pitch
  function aim(kind) {
    const stage = root.parent?.parent;
    if (!stage) return null;
    aimAt.set(0, kind === "camera" ? 5.5 : 2.0, kind === "camera" ? 12.5 : 0);
    stage.localToWorld(aimAt);
    root.worldToLocal(aimAt);
    return { yaw: Math.atan2(aimAt.x, aimAt.z), pitch: Math.atan2(aimAt.y - height * 0.8, Math.hypot(aimAt.x, aimAt.z)) };
  }

  function pose(m, t, clock) {
    beak(0);
    hop.position.set(0, 0, 0);
    hop.rotation.set(0, 0, 0);
    hop.scale.setScalar(1);
    // the scarf tail sways at rest, and flies in the wind on the sleigh
    if (m === "ride") tail.rotation.set(1.3 + Math.sin(clock * 17) * 0.28, Math.sin(clock * 9) * 0.2, 0.35 + Math.sin(clock * 12) * 0.25);
    else if (m === "sing") tail.rotation.set(0.5 + 0.56 * song.trailPitch, 0.38 * song.trailRoll, 0.35 + 0.80 * song.trailRoll);
    else tail.rotation.set(0.5 + Math.sin(clock * 5) * 0.15, 0, 0.35 + Math.sin(clock * 3.3) * 0.1);
    switch (m) {
      case "idle": {
        // never quite still: small behaviours picked at random, feet planted (idleBrain below)
        stand(brain.pose(t, skates[0].visible, aim));
        break;
      }
      case "walk": {
        const ph = t * 11, s = Math.sin(ph), c = Math.cos(ph);
        leg(1, -0.38 * s, 0.6 * Math.max(0, c), 0.08);
        leg(-1, 0.38 * s, 0.6 * Math.max(0, -c), 0.08);
        hop.rotation.z = s * 0.16; // the waddle
        hop.position.y = Math.abs(c) * 0.07;
        look(-0.1, -s * 0.12, -s * 0.22);
        break;
      }
      case "slide": {
        leg(1, 0.35, 0.55, 0.25);
        leg(-1, 0.35, 0.55, 0.25);
        hop.position.y = -0.18;
        hop.rotation.x = -0.18;
        hop.rotation.z = Math.sin(t * 5) * 0.14;
        look(-0.25, Math.sin(t * 3) * 0.2, Math.sin(t * 6) * 0.2, 0.1);
        break;
      }
      case "fall": {
        const k = Math.min(1, t / 0.45);
        hop.rotation.x = k * 1.5;
        hop.position.y = Math.sin(k * Math.PI) * 0.3;
        leg(1, -0.5 + Math.sin(t * 25) * 0.6 * k, 0.4, 0.3);
        leg(-1, -0.5 - Math.sin(t * 25) * 0.6 * k, 0.4, 0.3);
        look(-0.6 * k, 0, Math.sin(t * 20) * 0.2, 0.4 * k);
        break;
      }
      case "hang": {
        leg(1, Math.sin(t * 12) * 0.6, 0.5 + Math.sin(t * 12) * 0.3, 0.15);
        leg(-1, -Math.sin(t * 12) * 0.6, 0.5 - Math.sin(t * 12) * 0.3, 0.15);
        hop.rotation.z = Math.sin(t * 4) * 0.12;
        look(-0.3, Math.sin(t * 3) * 0.3, Math.sin(t * 4) * 0.2, 0.1);
        break;
      }
      case "hide": {
        leg(1, 0.5, 0.9, 0.2);
        leg(-1, 0.5, 0.9, 0.2);
        hop.position.y = -0.35;
        look(0.15, Math.sin(t * 2) * 0.7, 0);
        break;
      }
      case "ride": {
        leg(1, -1.2, 1.25, 0.1);
        leg(-1, -1.2, 1.25, 0.1);
        hop.position.y = -0.45;
        look(-0.15 + Math.sin(t * 3) * 0.08, Math.sin(t * 1.3) * 0.3, Math.sin(t * 1.5) * 0.15);
        break;
      }
      case "climb": {
        const s = Math.sin(t * 10);
        leg(1, -0.5 + s * 0.5, 0.8 + s * 0.4, 0.15);
        leg(-1, -0.5 - s * 0.5, 0.8 - s * 0.4, 0.15);
        hop.rotation.z = s * 0.1;
        look(-0.28, s * 0.1, s * 0.12, 0.05);
        break;
      }
      case "wave": {
        // no wings on the real one: he waves a foot, head tilted, very proud
        const up = Math.min(1, t * 4, (1.5 - t) * 4);
        leg(1, -0.7 * up, 0.25 * up, 0.25 * up, Math.sin(t * 16) * 0.5 * up);
        leg(-1, 0, 0.05, -0.05 * up);
        hop.rotation.z = -0.14 * up;
        look(-0.15 * up, 0.2 * up, -0.35 * up + Math.sin(t * 8) * 0.08 * up);
        break;
      }
      case "wiggle": {
        const env = Math.sin(Math.min(1, t / 1.4) * Math.PI);
        hop.rotation.z = Math.sin(t * 30) * 0.2 * env;
        hop.scale.set(1 + Math.sin(t * 22) * 0.05 * env, 1 - Math.sin(t * 22) * 0.05 * env, 1);
        leg(1, Math.sin(t * 20) * 0.3 * env, 0.3, 0.2 * env);
        leg(-1, -Math.sin(t * 20) * 0.3 * env, 0.3, 0.2 * env);
        look(0, Math.sin(t * 14) * 0.5 * env, Math.sin(t * 9) * 0.3 * env);
        break;
      }
      case "jump": {
        const k = Math.min(1, t / 0.65), a = Math.sin(k * Math.PI);
        const crouch = k < 0.2 ? Math.sin((k / 0.2) * Math.PI) : 0;
        hop.position.y = a * 0.6 - crouch * 0.15;
        leg(1, 0.4 * a + 0.3 * crouch, 0.3 * a + 0.6 * crouch, 0.2 * a);
        leg(-1, 0.4 * a + 0.3 * crouch, 0.3 * a + 0.6 * crouch, 0.2 * a);
        look(-0.2 * a, 0, 0, 0.05 * a);
        break;
      }
      case "cheer": {
        const b = Math.abs(Math.sin(t * 7));
        hop.position.y = b * 0.4;
        leg(1, 0.2 * b, 0.4 * (1 - b), 0.35 * b);
        leg(-1, 0.2 * b, 0.4 * (1 - b), 0.35 * b);
        hop.rotation.z = Math.sin(t * 7) * 0.08;
        look(-0.22, Math.sin(t * 3.5) * 0.3, Math.sin(t * 7) * 0.3, 0.05);
        break;
      }
      // ---- on the ice -------------------------------------------------------------------------
      case "skate": {
        // long strides: one foot pushes out to the side, the other glides; leaning in, chin up
        const ph = t * 5.7, s = Math.sin(ph);
        const pushL = Math.max(0, s), pushR = Math.max(0, -s);
        leg(1, 0.25 * pushL, 0.2 + 0.25 * pushR, 0.32 * pushL);
        leg(-1, 0.25 * pushR, 0.2 + 0.25 * pushL, 0.32 * pushR);
        hop.position.y = -0.06;
        hop.rotation.x = 0.1;
        hop.rotation.z = -s * 0.13;
        look(-0.22, s * 0.2, s * 0.14, -0.05);
        break;
      }
      case "spin": {
        // the pirouette: a crouch, then up on one blade, the other leg out behind, chin high
        const up = Math.min(1, t / 0.3);
        const crouch = t < 0.3 ? Math.sin((t / 0.3) * Math.PI) : 0;
        leg(1, -0.05 * up + 0.3 * crouch, 0.05 + 0.6 * crouch, 0.05);
        leg(-1, 0.95 * up, 0.25 * up + 0.6 * crouch, 0.35 * up);
        hop.position.y = -0.2 * crouch + 0.04 * up;
        hop.rotation.x = 0.28 * up;
        hop.rotation.z = Math.sin(t * 9) * 0.05 * up;
        look(-0.35 * up, 0, 0.15 * up, -0.1 * up);
        break;
      }
      case "windmill": {
        // off balance: the legs pedal in the air, the body rocks, the head shakes
        const a = t * 15, rock = Math.sin(t * 7);
        leg(1, 0.75 * Math.sin(a), 0.5 + 0.4 * Math.cos(a), 0.4);
        leg(-1, -0.75 * Math.sin(a), 0.5 - 0.4 * Math.cos(a), 0.4);
        hop.position.y = 0.08 + Math.abs(Math.sin(a)) * 0.08;
        hop.rotation.x = rock * 0.35;
        hop.rotation.z = Math.sin(t * 9.5) * 0.28;
        look(-0.2 + rock * 0.2, Math.sin(t * 17) * 0.55, Math.sin(t * 13) * 0.35, rock * 0.2);
        break;
      }
      case "teeter": {
        // the held beat before the fall: leaning far back on one blade, frozen, a tiny tremble
        const k = Math.min(1, t / 0.12), tr = Math.sin(t * 60) * 0.015;
        leg(1, -0.9 * k, 0.35 * k, 0.2);
        leg(-1, 0.1, 0.15, 0.1);
        hop.rotation.x = -0.42 * k + tr;
        hop.rotation.z = 0.12 * k;
        look(-0.1, 0.55 * k, 0.25 * k + tr, -0.1);
        break;
      }
      case "belly": {
        // flat on his belly: the fall forward, a squash on the ice, then the slide, feet up
        const k = Math.min(1, t / 0.22), sq = t > 0.22 && t < 0.5 ? Math.sin(((t - 0.22) / 0.28) * Math.PI) : 0;
        hop.rotation.x = 1.5 * k * k;
        hop.position.y = 0.3 * k + Math.sin(k * Math.PI) * 0.35;
        hop.scale.set(1 + sq * 0.14, 1 - sq * 0.2, 1 + sq * 0.08);
        leg(1, 0.7 * k + Math.sin(t * 6) * 0.12 * k, 0.7 * k, 0.25);
        leg(-1, 0.7 * k - Math.sin(t * 6) * 0.12 * k, 0.7 * k, 0.25);
        look(-0.25 * k, Math.sin(t * 3) * 0.15, Math.sin(t * 4) * 0.1, 0.75 * k);
        break;
      }
      case "bow": {
        // a deep bow, one blade behind, very proud of himself
        const up = Math.min(1, t * 3.5, (1.3 - t) * 3.5);
        hop.rotation.x = 0.5 * up;
        leg(1, -0.2 * up, 0.35 * up, 0.05);
        leg(-1, 0.75 * up, 0.3 * up, 0.15 * up);
        look(0.55 * up, 0, -0.12 * up, 0.1 * up);
        break;
      }
      case "sing": {
        // The real robot has no wings. Its knees give with the phrase and both feet stay down,
        // including through the bow (the separate skating bow intentionally lifts one blade).
        stand(song);
        beak(song.open);
        break;
      }
      case "quack": {
        const env = Math.sin(Math.min(1, t / 0.9) * Math.PI);
        const shake = Math.sin(t * 40) * env;
        hop.position.y = env * 0.14;
        hop.scale.set(1 - env * 0.04, 1 + env * 0.06, 1 - env * 0.04);
        leg(1, 0, 0.15 * (1 - env), 0.1 * env);
        leg(-1, 0, 0.15 * (1 - env), 0.1 * env);
        look(-0.38 * env, shake * 0.08, shake * 0.14, 0.12 * env);
        beak(env * (0.6 + 0.4 * Math.abs(Math.sin(t * 18)))); // two quick snaps
        break;
      }
    }
  }

  return { group: root, pose, height, model, soles, setSkates, lift: () => Math.max(0, Math.min(1, hop.position.y / 0.6)) };
}

// ---- the legs of the real Micro Duck, measured on the model at rest -------------------------------------
// In the model frame (metres, y up, facing +z): the hips' pivots, and a two-bone solver in the
// sagittal plane (angles measured as atan2(z, y), so a turn about +x adds to them) that gives the
// hip pitch and the knee (the "about +x" angles of leg()) putting the ankle at (y, z) from the hip.
function legGeometry(model, root, ownBox) {
  const J = model.joints;
  root.updateMatrixWorld(true);
  const at = (node) => model.group.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
  const hip = at(J.left_hip_pitch), knee = at(J.left_knee), ankle = at(J.left_ankle), roll = at(J.left_hip_roll);
  const foot = ownBox(J.left_ankle).applyMatrix4(new THREE.Matrix4().copy(model.group.matrixWorld).invert());
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ty = knee.y - hip.y, tz = knee.z - hip.z, sy = ankle.y - knee.y, sz = ankle.z - knee.z;
  const l1 = Math.hypot(ty, tz), l2 = Math.hypot(sy, sz);
  const aT0 = Math.atan2(tz, ty), aS0 = Math.atan2(sz, sy);
  const P0y = ankle.y - hip.y, P0z = ankle.z - hip.z;
  const bend = Math.sign(wrap(aT0 - Math.atan2(P0z, P0y))) || 1; // which way the knee folds
  // from the toe tip to the ankle: on tiptoe the foot turns about the toe
  const vy = ankle.y - foot.min.y, vz = ankle.z - foot.max.z;
  return {
    hipX: Math.abs(roll.x), hipY: hip.y, hipZ: hip.z, P0y, P0z,
    solve(y, z) {
      const d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - 1e-4, Math.hypot(y, z)));
      const b = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
      const aT = Math.atan2(z, y) + bend * b;
      const aS = Math.atan2(z - l1 * Math.sin(aT), y - l1 * Math.cos(aT));
      const hx = wrap(aT - aT0);
      return { hx, kx: wrap(aS - aS0) - hx };
    },
    // how far the ankle rises (y) and moves (z) when the heel lifts by `a` (toes down)
    tiptoe(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return { y: vy * c - vz * s - vy, z: vy * s + vz * c - vz };
    },
  };
}

// ---- Micro Duck's idle brain -----------------------------------------------------------------------------
// He is never quite still: after a pause he picks one small behaviour at random (never the same
// twice in a row), plays it, pauses again for 1.2 to 3.4 s, and so on. Every behaviour starts and
// ends at rest, so they blend in and out; any other motion takes over at once, and the next idle
// starts again from rest. Deterministic: its own seeded random, on the duck's own clock.
//
// Drawn from how the real Micro Duck moves under its policies (the motion only, no code or data):
// the standing policy's body commands (a roll as a weight shift, a small crouch, the trunk tilted a
// few degrees) and its head commands held for two to five seconds; the walk's short steps (a foot
// in the air for 0.12 to 0.3 s, about 2 cm high, with a waddle); the quack dance's beat timeline (a
// sway that peaks on each beat with half-beat ramps, a head dip on the beat or every other beat, a
// small dip of the body, head roll following the sway) and its still pauses between dances.
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const bell = (x) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x));
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
// smooth steps through [[time, value], ...]
function keys(u, k) {
  if (u <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (u <= k[i][0]) {
      const [t0, v0] = k[i - 1], [t1, v1] = k[i];
      return v0 + (v1 - v0) * sm((u - t0) / (t1 - t0));
    }
  }
  return k[k.length - 1][1];
}
const TAU = Math.PI * 2;

// Each behaviour: weight, and make(rnd, aim) → { D (seconds), run(u, P) } adding to the pose P:
// roll (> 0 leans to his right), pitch (> 0 forward), turn (the trunk, > 0 to his left), crouch
// and lift (metres, on the real robot's scale), fwd (a foot forward), toe (on tiptoe), and the
// head: nod (> 0 down), yaw (> 0 to his left), hroll (> 0 to his left), neck (> 0 back).
const IDLE = {
  // the weight goes onto one foot, then the other, the head tilting with it
  shift: { w: 3, make(rnd) {
    const sd = rnd() < 0.5 ? 1 : -1, A = 0.06 + rnd() * 0.04, D = 2.8 + rnd() * 1.2;
    return { D, run(u, P) {
      const k = keys(u, [[0, 0], [0.7, 1], [D * 0.42, 1], [D * 0.62, -0.75], [D - 0.55, -0.75], [D, 0]]);
      P.roll += sd * A * k;
      P.hroll -= sd * 0.12 * k;
      P.yaw += sd * 0.1 * k;
      P.crouch += 0.004 * Math.abs(k);
    } };
  } },
  // two to four small steps in place, a little waddle with each
  steps: { w: 3, make(rnd) {
    const n = 2 + Math.floor(rnd() * 3), T = 0.55 + rnd() * 0.15, first = rnd() < 0.5 ? 1 : -1, D = n * T;
    return { D, run(u, P) {
      const k = Math.min(n - 1, Math.floor(u / T)), ph = u / T - k;
      const st = k % 2 ? -first : first; // the stance foot: 1 left, -1 right
      const lean = bell(ph), lift = bell((ph - 0.18) / 0.64), sw = st > 0 ? 1 : 0;
      P.roll -= st * 0.065 * lean;
      P.turn -= st * 0.05 * lean;
      P.hroll += st * 0.07 * lean;
      P.crouch += 0.003 * lean;
      P.lift[sw] += 0.017 * lift;
      P.fwd[sw] += 0.003 * lift;
      P.foot[sw] -= 0.1 * lift;
      P.nod += 0.05 * lift;
    } };
  } },
  // looks to one side, a curious tilt, then the other side
  look: { w: 3, make(rnd) {
    const sd = rnd() < 0.5 ? 1 : -1, Y = 0.6 + rnd() * 0.4, D = 3.6 + rnd() * 1.2;
    return { D, run(u, P) {
      const y = keys(u, [[0, 0], [0.6, sd * Y], [1.7, sd * Y], [2.3, -sd * Y * 0.7], [D - 0.7, -sd * Y * 0.7], [D, 0]]);
      P.yaw += y;
      P.turn += y * 0.18;
      P.hroll += keys(u, [[0.8, 0], [1.1, sd * 0.32], [1.6, sd * 0.32], [1.95, 0]]);
      P.nod -= 0.05 * Math.abs(y);
    } };
  } },
  // looks at the action (the middle of the stage), then back at the children, with a little nod
  action: { w: 3, make(rnd, aim) {
    const a = aim?.("action"), c = aim?.("camera");
    if (!a || !c) return null;
    const ay = clip(a.yaw, -1.75, 1.75), cy = clip(c.yaw, -0.9, 0.9);
    const ap = clip(a.pitch, -0.3, 0.35), cp = clip(c.pitch, -0.3, 0.35), D = 4.4 + rnd() * 0.8;
    return { D, run(u, P) {
      const y = keys(u, [[0, 0], [0.7, ay], [2.3, ay], [2.9, cy], [D - 0.6, cy], [D, 0]]);
      const p = keys(u, [[0, 0], [0.7, ap], [2.3, ap], [2.9, cp], [D - 0.6, cp], [D, 0]]);
      const body = clip(y * 0.25, -0.36, 0.36);
      P.turn += body;
      P.yaw += y - body;
      P.nod += -p + 0.14 * bell((u - 3.0) / 0.45);
    } };
  } },
  // a few quick bounces at the knees, head bobbing
  bob: { w: 1.5, make(rnd) {
    const n = 2 + Math.floor(rnd() * 2), T = 0.42, D = n * T;
    return { D, run(u, P) {
      const d = 0.5 - 0.5 * Math.cos((TAU * u) / T);
      P.crouch += 0.012 * d;
      P.nod += 0.12 * d;
      P.neck += 0.05 * d;
      P.hroll += 0.08 * Math.sin((Math.PI * u) / T) * sm(u / 0.2) * sm((D - u) / 0.2);
    } };
  } },
  // the quack: the head thrust forward, chin up, two quick snaps of the beak
  quack: { w: 1.5, make() {
    const D = 1.4;
    return { D, run(u, P) {
      const k = keys(u, [[0, 0], [0.25, 1], [0.95, 1], [D, 0]]);
      const q = u > 0.3 && u < 0.9 ? Math.max(0, Math.sin((TAU * (u - 0.3)) / 0.3)) : 0;
      P.neck -= 0.35 * k;
      P.nod += -0.3 * k + 0.16 * q;
      P.pitch += 0.05 * k;
      P.crouch -= 0.003 * k;
    } };
  } },
  // a quick shake, as if snow fell on his head
  shake: { w: 1, make() {
    const D = 1.1;
    return { D, run(u, P) {
      const k = sm(u / 0.12) * (1 - u / D) ** 1.2, w = Math.sin(u * TAU * 7);
      P.hroll += 0.32 * w * k;
      P.yaw += 0.18 * Math.sin(u * TAU * 7 + 1.2) * k;
      P.roll += 0.03 * w * k;
      P.nod += 0.08 * k;
    } };
  } },
  // a stretch on tiptoe, chin up (not on skates)
  stretch: { w: 1, noSkates: true, make() {
    const D = 2.6;
    return { D, run(u, P) {
      const k = keys(u, [[0, 0], [0.7, 1], [1.6, 1], [D, 0]]);
      P.toe += 0.3 * k;
      P.neck += 0.28 * k;
      P.nod -= 0.35 * k;
      P.pitch -= 0.04 * k;
    } };
  } },
  // a happy wiggle of the tail end
  wiggle: { w: 1.5, make() {
    const D = 1.3;
    return { D, run(u, P) {
      const k = sm(u / 0.25) * sm((D - u) / 0.25), w = Math.sin(u * TAU * 3.2);
      P.roll += 0.05 * w * k;
      P.turn += 0.1 * Math.cos(u * TAU * 3.2) * k;
      P.hroll -= 0.12 * w * k;
      P.crouch += 0.006 * k;
    } };
  } },
  // a few beats of the quack dance: sway on the beat, head dip, the free foot tapping
  dance: { w: 1, make(rnd) {
    const T = 0.42 + rnd() * 0.16, n = rnd() < 0.5 ? 4 : 6, sd = rnd() < 0.5 ? 1 : -1;
    const every = rnd() < 0.5 ? 1 : 2, hy = (rnd() - 0.5) * 0.5, D = n * T;
    return { D, run(u, P) {
      const e = clip(u / (T / 2), 0, 1) * clip((D - u) / (T / 2), 0, 1);
      const sway = Math.cos((Math.PI * u) / T) * sd, ph = (u / T) % 1;
      const pulse = Math.floor(u / T + 0.5) % every ? 0 : (0.5 + 0.5 * Math.cos(TAU * ph)) ** 2;
      P.roll += 0.1 * sway * e;
      P.hroll -= 0.18 * sway * e;
      P.yaw += hy * e;
      P.crouch += 0.01 * pulse * e;
      P.nod += 0.28 * pulse * e;
      P.neck += 0.12 * pulse * e;
      P.lift[sway > 0 ? 0 : 1] += 0.012 * Math.abs(sway) ** 3 * e;
    } };
  } },
};

function idleBrain(seed0 = 0) {
  let seed = 7 + seed0, runs = 0, cur = null, nextAt = 0, prevT = Infinity, lastKind = null;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const P = { lift: [0, 0], fwd: [0, 0], foot: [0, 0] };
  function pick(t, onSkates, aim) {
    const list = Object.entries(IDLE).filter(([k, b]) => k !== lastKind && !(onSkates && b.noSkates));
    let r = rnd() * list.reduce((a, [, b]) => a + b.w, 0);
    for (const [k, b] of list) {
      if ((r -= b.w) > 0) continue;
      const m = b.make(rnd, aim);
      if (!m) return null;
      lastKind = k;
      return { ...m, t0: t };
    }
    return null;
  }
  return {
    // t: seconds since the idle started (a smaller t than last time is a new idle)
    pose(t, onSkates, aim) {
      if (t < prevT) {
        runs++;
        seed = 7 + seed0 + runs * 101;
        cur = null;
        nextAt = 0.6 + rnd() * 1.2;
      }
      prevT = t;
      // always: a slow breath and the head drifting a little
      const k = sm(t / 0.6);
      P.roll = P.pitch = P.turn = P.toe = P.neck = 0;
      P.lift[0] = P.lift[1] = P.fwd[0] = P.fwd[1] = P.foot[0] = P.foot[1] = 0;
      P.crouch = 0.0025 * (0.5 - 0.5 * Math.cos(t * 2.2));
      P.yaw = (0.12 * Math.sin(t * 0.37) + 0.05 * Math.sin(t * 0.93 + 1)) * k;
      P.nod = 0.04 * Math.sin(t * 0.61) * k;
      P.hroll = 0.05 * Math.sin(t * 0.45 + 2) * k;
      if (cur && t >= cur.t0 + cur.D) {
        cur = null;
        nextAt = t + 1.2 + rnd() * 2.2;
      }
      if (!cur && t >= nextAt) {
        cur = pick(t, onSkates, aim);
        if (!cur) nextAt = t + 1;
      }
      if (cur) cur.run(t - cur.t0, P);
      return P;
    },
  };
}
