// The choir page's stage (#161): a warm snowy square at night, from the game's own decor builders.
// Behind the choir, three village cottages (houses.js) with lit windows, wreaths and a string of
// lights on each roof, a garland between two lanterns; on the left the big Christmas tree with its
// baubles, lights, star and presents; on the right a snowman and more presents; firs and mounds
// all round. The choir stands in the middle (choir.js: x -6.5..6.5, z 5.9..8.2).

import * as THREE from "three";
import { G, mat } from "./factory/mats.js";
import { buildDecoHouse, houseSeed } from "./factory/houses.js";
import { buildForest, buildMounds, buildLampPost, buildSnowman, buildGarland, buildPresent, firGeometry, glowSprite, smokeStep } from "./factory/props.js";
import { sealGeometry } from "./factory/seals.js";
import { snowTexture, canvasTexture } from "./factory/textures.js";

const BULBS = ["#ff4a4a", "#ffd21e", "#4ad86a", "#5aa8ff", "#fff1c8", "#ff8ad0"];

export function buildChoirStage(scene) {
  const bulbs = []; // { p, color, r }
  const smoke = [];

  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 64), new THREE.MeshStandardMaterial({ map: snowTexture(), color: "#f3f0ff", roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // the street the choir stands on: cobbles under a dusting of snow, a granite curb on each side
  const STREET = { z0: 3.8, z1: 11.6, w: 44 };
  const cobbles = canvasTexture(512, 512, (g, W, H) => {
    g.fillStyle = "#8a8490";
    g.fillRect(0, 0, W, H);
    const rows = 12, h = H / rows;
    for (let r = 0; r < rows; r++) {
      const shift = r % 2 ? h * 0.55 : 0;
      for (let x = -shift; x < W; x += h * 1.1) {
        const k = 0.86 + ((r * 31 + Math.round(x) * 7) % 13) / 60;
        g.fillStyle = `rgb(${Math.round(150 * k)},${Math.round(142 * k)},${Math.round(150 * k)})`;
        g.beginPath();
        g.roundRect(x + 3, r * h + 3, h * 1.1 - 6, h - 6, 10);
        g.fill();
      }
    }
    // the dusting of snow: soft white patches, more along the edges
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * H, edge = Math.min(y, H - y) / H;
      if (Math.random() < edge * 1.6) continue;
      g.fillStyle = `rgba(250,250,255,${0.25 + Math.random() * 0.5})`;
      g.beginPath();
      g.arc(Math.random() * W, y, 2 + Math.random() * 9, 0, Math.PI * 2);
      g.fill();
    }
  });
  cobbles.wrapS = cobbles.wrapT = THREE.RepeatWrapping;
  cobbles.repeat.set(STREET.w / 3, (STREET.z1 - STREET.z0) / 3);
  cobbles.anisotropy = 8;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(STREET.w, STREET.z1 - STREET.z0), new THREE.MeshStandardMaterial({ map: cobbles, color: "#f4f0fa", roughness: 0.9 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.004, (STREET.z0 + STREET.z1) / 2);
  road.receiveShadow = true;
  scene.add(road);
  const curbM = mat("#9a96a4", { roughness: 0.85 }), curbSnow = mat("#f6f7ff", { roughness: 0.95 });
  for (const z of [STREET.z0, STREET.z1]) {
    const c = new THREE.Mesh(G.box(), curbM);
    c.scale.set(STREET.w, 0.14, 0.32);
    c.position.set(0, 0.07, z);
    c.receiveShadow = true;
    const s = new THREE.Mesh(G.box(), curbSnow);
    s.scale.set(STREET.w, 0.05, 0.26);
    s.position.set(0, 0.16, z - 0.02);
    scene.add(c, s);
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
    const edge = h.userData.edge;
    const seg = edge.slice(1).map((p, i) => p.distanceTo(edge[i]));
    const total = seg.reduce((a, b) => a + b, 0), n = Math.round(total / 0.5);
    for (let i = 0; i <= n; i++) {
      let k = (i / n) * total, j = 0;
      while (j < seg.length - 1 && k > seg[j]) k -= seg[j++];
      const p = edge[j].clone().lerp(edge[j + 1], Math.min(1, k / seg[j])).applyMatrix4(h.matrixWorld);
      bulbs.push({ p, color: BULBS[i % BULBS.length], r: 0.17 });
    }
    // the windows' warm light on the snow in front
    const glow = new THREE.PointLight("#ffb062", 26, 16, 1.5);
    glow.position.set(x, 3, z + 6);
    scene.add(glow);
  }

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
      bulbs.push({ p: new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r), color: BULBS[i % 5], r: 0.13 * K });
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
  for (const [x, z] of [[-13.5, 6.5], [13.5, 6.5], [-5.6, 0.6], [5.6, 0.6]]) buildLampPost(scene, [x, 0, z]);
  buildGarland(scene, [-5.6, 5.0, 0.6], [5.6, 5.0, 0.6], 1.1, 20);
  

  buildForest(scene, [
    [-22, -10, 1.6], [-17, -14, 1.9], [-8, -16, 2.1], [4, -17, 2.3], [14, -14, 1.8], [21, -9, 1.7],
    [-25, 2, 1.4], [24, 1, 1.5], [-20, 10, 1.1], [21, 11, 1.2], [-30, -4, 2.0], [30, -6, 2.2],
  ]);
  buildMounds(scene, [[-17, 6, 1.4], [17, 7, 1.6], [-6, -12, 2], [8, -12, 1.8], [-15, 15, 1.2], [15, 16, 1.3]]);

  // every bulb: one instanced mesh, its own colour, a soft glow each
  const lights = new THREE.InstancedMesh(G.sphere(8), new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.4, roughness: 0.3 }), bulbs.length);
  const d = new THREE.Object3D();
  bulbs.forEach((b, i) => {
    d.position.copy(b.p);
    d.scale.setScalar(b.r);
    d.updateMatrix();
    lights.setMatrixAt(i, d.matrix);
    lights.setColorAt(i, new THREE.Color(b.color));
  });
  scene.add(lights);

  return {
    update(dt) {
      for (const s of smoke) if (Array.isArray(s)) smokeStep(s, dt);
    },
  };
}
