// The choir page's stage (#161): a warm snowy square at night, from the game's own decor builders.
// Behind the choir, three village cottages (houses.js) with lit windows, wreaths and a string of
// lights on each roof, a garland between two lanterns; on the left the big Christmas tree with its
// baubles, lights, star and presents; on the right a snowman and more presents; firs and mounds
// all round. The choir stands at choir.js's choirSpots() marks, on a low wooden
// riser of two steps, snow on its ends and a fir swag along its front.
// The stage returns { update(dt), floorAt(x, z) (the riser's top under a duck, 0 off it), glows
// ([{ p, color, size }]: every lit window and lantern, for concert-look.js's halos), bulbs (their
// instanced mesh), paving (the road material, for animated reflection intensity) }.

import * as THREE from "three";
import { G, mat, mesh } from "./factory/mats.js";
import { buildDecoHouse, houseSeed } from "./factory/houses.js";
import { buildForest, buildMounds, buildLampPost, buildSnowman, buildGarland, buildPresent, firGeometry, glowSprite, smokeStep } from "./factory/props.js";
import { sealGeometry } from "./factory/seals.js";
import { canvasTexture } from "./factory/textures.js";
import { pavement, powder, snowBank } from "./winter.js";

// warm whites, a little red and gold: a quiet village, not a fairground
const BULBS = ["#ffd9a0", "#fff1c8", "#ff6a4a", "#ffd9a0", "#ffc23a", "#fff1c8"];
const TREE_BULBS = ["#ffd9a0", "#ff5a4a", "#ffc23a", "#fff1c8", "#ff9a5a"];
const WINDOW = mat("#ffd890", { emissive: "#ffa840", emissiveIntensity: 1.6 }); // houses.js's lit glass, the same cached material

// The choir's riser: two low steps of planks, the back one higher; the
// soloist steps down off its front, onto the street.
const RISER = { x: 7.6, z0: 4.8, zMid: 6.75, z1: 8.45, lo: 0.3, hi: 0.6, ramp: 0.22 };
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** The top of the riser at (x, z): the ducks stand on it (concert-look.js), a soft step at each edge. */
export function floorAt(x, z) {
  const R = RISER, e = R.ramp;
  const inX = 1 - smooth(R.x - e, R.x + e, Math.abs(x));
  const front = (1 - smooth(R.z1 - e, R.z1 + e, z)) * smooth(R.z0 - e, R.z0 + e, z);
  const back = 1 - smooth(R.zMid - e, R.zMid + e, z);
  return inX * front * (R.lo + (R.hi - R.lo) * back);
}

function buildRiser(scene, bulbs) {
  const R = RISER;
  // planks: warm, worn, a dusting of snow in the joints and at the far edge
  const planks = canvasTexture(512, 256, (g, W, H) => {
    const n = 8, h = H / n;
    for (let i = 0; i < n; i++) {
      const k = 0.86 + ((i * 37) % 11) / 40;
      g.fillStyle = `rgb(${Math.round(120 * k)},${Math.round(76 * k)},${Math.round(48 * k)})`;
      g.fillRect(0, i * h, W, h);
      g.strokeStyle = "rgba(60,32,16,0.18)";
      g.lineWidth = 1.2;
      for (let j = 0; j < 4; j++) {
        const y = i * h + 4 + j * (h / 4.2);
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(W * 0.3, y + 3, W * 0.65, y - 3, W, y + 1);
        g.stroke();
      }
      g.fillStyle = "rgba(40,20,10,0.55)";
      g.fillRect(0, i * h, W, 2);
      g.fillRect(((i * 173) % W) + 40, i * h, 2, h);
    }
    for (let i = 0; i < 90; i++) {
      const y = Math.random() * H, x = Math.random() * W;
      g.fillStyle = `rgba(248,250,255,${0.2 + Math.random() * 0.4})`;
      g.beginPath();
      g.ellipse(x, Math.round(y / h) * h + (Math.random() - 0.5) * 3, 2 + Math.random() * 7, 1 + Math.random() * 1.2, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  const top = (w, d) => {
    const t = planks.clone();
    t.repeat.set(w / 4, d / 2);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, color: "#ffd2a8" });
  };
  const fascia = mat("#6a4128", { roughness: 0.8 });
  const trim = mat("#4a2c1a", { roughness: 0.7 });
  const snowM = mat("#f6f8ff", { roughness: 0.95 });
  const step = (z0, z1, h) => {
    const w = R.x * 2, d = z1 - z0;
    const box = new THREE.Mesh(G.box(), top(w, d));
    box.scale.set(w, h, d);
    box.position.set(0, h / 2, (z0 + z1) / 2);
    box.castShadow = box.receiveShadow = true;
    scene.add(box);
    // a darker board along its front, a lip of trim on top of it
    mesh(G.box(), fascia, { p: [0, h / 2 - 0.01, z1 + 0.012], s: [w + 0.02, h - 0.02, 0.03], parent: scene, receive: true, shadow: false });
    mesh(G.box(), trim, { p: [0, h - 0.02, z1 + 0.03], s: [w + 0.08, 0.05, 0.07], parent: scene, shadow: false });
  };
  step(R.z0, R.zMid, R.hi);
  step(R.zMid, R.z1, R.lo);
  // snow: soft drifts on the ends of each step and banked at its foot
  const drift = (x, y, z, sx, sy, sz) => mesh(G.sphere(16), snowM, { p: [x, y, z], s: [sx, sy, sz], parent: scene, shadow: false, receive: true });
  for (const sx of [-1, 1]) {
    drift(sx * (R.x - 0.45), R.hi, (R.z0 + R.zMid) / 2, 0.75, 0.16, 0.85);
    drift(sx * (R.x - 0.35), R.lo, R.z1 - 0.6, 0.6, 0.13, 0.5);
    drift(sx * (R.x + 0.1), 0, R.z1 - 0.3, 0.7, 0.32, 0.9);
    drift(sx * (R.x + 0.05), 0, R.z0 + 1.2, 0.6, 0.42, 1.4);
  }
  // a fir swag along the front of the low step: scallops between little bows, warm bulbs in it
  const fir = mat("#1d4d33", { roughness: 0.9, flatShading: true });
  const n = 6, z = R.z1 + 0.09, w = R.x * 2 - 0.4;
  for (let i = 0; i < n; i++) {
    const a = new THREE.Vector3(-w / 2 + (w * i) / n, R.lo - 0.03, z), b = new THREE.Vector3(-w / 2 + (w * (i + 1)) / n, R.lo - 0.03, z);
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.16;
    mid.z += 0.05;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    mesh(new THREE.TubeGeometry(curve, 14, 0.055, 6), fir, { parent: scene, shadow: false });
    for (let j = 1; j < 4; j++) {
      const p = curve.getPoint(j / 4);
      p.y -= 0.06;
      p.z += 0.03;
      bulbs.push({ p, color: j === 2 ? "#ffc23a" : "#ffe2b0", r: 0.045 });
    }
  }
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + (w * i) / n;
    mesh(G.sphere(10), mat("#b8232c", { roughness: 0.5 }), { p: [x, R.lo - 0.03, z + 0.03], s: [0.08, 0.06, 0.05], parent: scene, shadow: false });
    for (const s of [-1, 1]) mesh(G.sphere(8), mat("#b8232c", { roughness: 0.5 }), { p: [x + s * 0.08, R.lo - 0.02, z + 0.02], s: [0.08, 0.04, 0.03], r: [0, 0, s * 0.4], parent: scene, shadow: false });
  }
}


export function buildChoirStage(scene) {
  const bulbs = []; // { p, color, r }
  const smoke = [];
  const glows = []; // { p, color, size }: the lit windows and lanterns

  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 64), powder());
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // the street the choir stands on: cobbles under a dusting of snow, a granite curb on each side
  const STREET = { z0: 3.8, z1: 11.6, w: 44 };
  buildRiser(scene, bulbs);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(STREET.w, STREET.z1 - STREET.z0), pavement(STREET, bulbs));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.004, (STREET.z0 + STREET.z1) / 2);
  road.receiveShadow = true;
  scene.add(road);
  const curbM = mat("#9a96a4", { roughness: 0.85 });
  for (const z of [STREET.z0, STREET.z1]) {
    const c = new THREE.Mesh(G.box(), curbM);
    c.scale.set(STREET.w, 0.14, 0.32);
    c.position.set(0, 0.07, z);
    c.receiveShadow = true;
    scene.add(c, snowBank(STREET.w, z));
  }

  // the cottages, a little turned toward the middle, a string of lights along each roof
  for (const [x, z, w, ry, seed] of [[-10, -9, 4.2, 0.3, 3], [0, -12, 5.2, 0, 11], [10, -9, 4.2, -0.3, 7]]) {
    const h = buildDecoHouse({ w, seed: houseSeed(seed, seed * 3) });
    h.position.set(x, 0, z);
    h.rotation.y = ry;
    h.scale.setScalar(1.2);
    scene.add(h);
    h.updateMatrixWorld(true);
    smoke.push(h.userData.smoke);
    h.traverse((o) => {
      if (o.isMesh && o.material === WINDOW) glows.push({ p: o.getWorldPosition(new THREE.Vector3()), color: "#ffb35a", size: 2.6 });
    });
    const edge = h.userData.edge;
    const seg = edge.slice(1).map((p, i) => p.distanceTo(edge[i]));
    const total = seg.reduce((a, b) => a + b, 0), n = Math.round(total / 0.5);
    for (let i = 0; i <= n; i++) {
      let k = (i / n) * total, j = 0;
      while (j < seg.length - 1 && k > seg[j]) k -= seg[j++];
      const p = edge[j].clone().lerp(edge[j + 1], Math.min(1, k / seg[j])).applyMatrix4(h.matrixWorld);
      bulbs.push({ p, color: BULBS[i % BULBS.length], r: 0.12 });
    }
    // the windows' warm light on the snow in front
    const glow = new THREE.PointLight("#ffa452", 22, 16, 1.5);
    glow.position.set(x, 3, z + 6);
    scene.add(glow);
  }

  WINDOW.emissiveIntensity = 2.3;

  // the big tree: a fir, a spiral of lights, baubles, the star, presents at its foot
  const firGeo = firGeometry(), firMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const tree = (x, z, K) => {
    const t = new THREE.Mesh(firGeo, firMat);
    t.position.set(x, 0, z);
    t.scale.setScalar(K);
    scene.add(t);
    for (let i = 0; i < 70; i++) {
      const f = i / 70, a = f * Math.PI * 2 * 4.5;
      const y = (1.4 + f * 5.6) * K, r = (2.25 - f * 1.95) * K;
      bulbs.push({ p: new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r), color: TREE_BULBS[i % 5], r: 0.1 * K });
    }
    const ball = ["#e5343a", "#ffc21e", "#3a78c8", "#e8e8f0"];
    for (let i = 0; i < 26; i++) {
      const f = (i + 0.5) / 26, a = i * 2.4;
      const y = (1.6 + f * 5) * K, r = (2.1 - f * 1.85) * K;
      const b = new THREE.Mesh(G.sphere(14), mat(ball[i % 4], { roughness: 0.25, metalness: 0.2 }));
      b.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      b.scale.setScalar(0.16 * K);
      scene.add(b);
    }
    const star = sealGeometry("star", 1.2, 0.3).clone();
    star.center();
    const s = new THREE.Mesh(star, mat("#ffd21e", { metalness: 0.4, roughness: 0.3, emissive: "#ffb000", emissiveIntensity: 1.6 }));
    s.position.set(x, 7.9 * K, z);
    s.scale.setScalar(0.65 * K);
    scene.add(s);
    const halo = glowSprite("#ffd27a", 3.2 * K, 0.6);
    halo.position.copy(s.position);
    scene.add(halo);
  };
  tree(-10.5, 1.5, 0.95);

  const presents = (x, z, n, k0) => {
    for (let i = 0; i < n; i++) {
      const a = i * 1.7 + k0;
      const p = buildPresent(1 + ((i + k0) % 3), i + k0);
      p.position.set(x + Math.cos(a) * (1 + (i % 2) * 0.9), p.userData.size / 2, z + Math.sin(a) * 0.9);
      p.rotation.y = a;
      scene.add(p);
    }
  };
  presents(-9.6, 4, 6, 0);
  presents(9.4, 5, 4, 2);

  buildSnowman(scene, [11.2, 0, 1.5], "#e5343a").rotation.y = -0.5;
  for (const [x, z] of [[-13.5, 6.5], [13.5, 6.5], [-5.6, 0.6], [5.6, 0.6]]) {
    buildLampPost(scene, [x, 0, z]);
    glows.push({ p: new THREE.Vector3(x, 4.55, z), color: "#ffb050", size: 3.4 });
  }
  // the garland between the lanterns: deep fir, warm white bulbs
  const garland = buildGarland(scene, [-5.6, 5.0, 0.6], [5.6, 5.0, 0.6], 1.1, 20);
  garland.tube.material = mat("#1d4d33", { roughness: 0.9, flatShading: true });
  garland.tube.geometry.dispose();
  garland.tube.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-5.6, 5.0, 0.6), new THREE.Vector3(0, 3.9, 0.6), new THREE.Vector3(5.6, 5.0, 0.6)), 30, 0.16, 7);
  garland.bulbs.material = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const bulbPose = new THREE.Matrix4();
  for (let i = 0; i < garland.bulbs.count; i++) {
    const color = i % 4 === 1 ? "#ffc23a" : i % 4 === 3 ? "#ff6a4a" : "#ffe2b0";
    garland.bulbs.setColorAt(i, new THREE.Color(color).multiplyScalar(2.2));
    garland.bulbs.getMatrixAt(i, bulbPose);
    glows.push({ p: new THREE.Vector3().setFromMatrixPosition(bulbPose), color, size: 1.25, alpha: 0.26 });
  }
  garland.bulbs.instanceColor.needsUpdate = true;
  // warm pools of light on the snow, under the lanterns and in front of the windows
  const pool = canvasTexture(128, 128, (g, W) => {
    const r = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.4, "rgba(255,255,255,0.45)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, W, W);
  });
  const poolM = new THREE.MeshBasicMaterial({ map: pool, color: "#ff9a48", transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const [x, z, r] of [[-13.5, 6.5, 3.4], [13.5, 6.5, 3.4], [-5.6, 0.9, 3.2], [5.6, 0.9, 3.2], [-9.2, -5.2, 4.2], [0, -7.6, 5], [9.2, -5.2, 4.2]]) {
    const m = new THREE.Mesh(G.plane(), poolM);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.03, z);
    m.scale.set(r * 2, r * 2, 1);
    m.renderOrder = 2;
    scene.add(m);
  }


  buildForest(scene, [
    [-22, -10, 1.6], [-17, -14, 1.9], [-8, -16, 2.1], [4, -17, 2.3], [14, -14, 1.8], [21, -9, 1.7],
    [-25, 2, 1.4], [24, 1, 1.5], [-20, 10, 1.1], [21, 11, 1.2], [-30, -4, 2.0], [30, -6, 2.2],
  ]);
  buildMounds(scene, [[-17, 6, 1.4], [17, 7, 1.6], [-6, -12, 2], [8, -12, 1.8], [-15, 15, 1.2], [15, 16, 1.3]]);

  // every bulb: one instanced mesh, its own warm colour, brighter than white so that it glows
  const lights = new THREE.InstancedMesh(G.sphere(8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), bulbs.length);
  const d = new THREE.Object3D();
  bulbs.forEach((b, i) => {
    d.position.copy(b.p);
    d.scale.setScalar(b.r);
    d.updateMatrix();
    lights.setMatrixAt(i, d.matrix);
    if (b.p.z > RISER.z1) glows.push({ ...b, size: 0.65, alpha: 0.26 });
    lights.setColorAt(i, new THREE.Color(b.color).multiplyScalar(2.4));
  });
  scene.add(lights);

  return {
    floorAt,
    glows,
    bulbs: lights,
    paving: road.material,
    update(dt) {
      for (const s of smoke) if (Array.isArray(s)) smokeStep(s, dt);
    },
  };
}
