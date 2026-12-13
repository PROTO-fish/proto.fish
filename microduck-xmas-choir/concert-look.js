// The concert's look (#161): a Christmas miniature at dusk. A deep blue sky with a last warm glow
// on the horizon, blue haze between the village and the forest, a warm lantern key and a cool moon
// rim that sculpt the ducks, satin shells, soft halos on every lit window and lantern, out-of-focus
// lights far behind and close to the lens, a vignette; and a camera that breathes with the music.
//
// createConcertLook({ THREE, scene, renderer, camera, stage, key, ducks }), once the ducks are
// made, returns frame({ time, dt, cue, look }): call it each frame after the camera is back on its
// base position and looking at `look`. `cue` is null when nobody sings, else { seconds, beat, beatS,
// tutti, end, piece } (seconds and beats relative to the first note).
// Mobile: one extra directional light, one draw call for every halo and bokeh, one for the sky, one
// full-screen vignette; the environment map is made once, small.

import { RIM } from "./factory/mats.js";

const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const slew = (tau, dt) => 1 - Math.exp(-dt / tau);
// a small seeded random, the same lights on every visit
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// Project each articulated sole onto the boards, not a single blob between the legs.
// All feet share one draw call; the shadow fades as the foot leaves the surface.
function footShadows(THREE, scene, ducks) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const weight = new THREE.InstancedBufferAttribute(new Float32Array(ducks.length * 2), 1);
  geo.setAttribute("weight", weight);
  const shadows = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute float weight; varying float opacity; varying vec2 offset;
      void main() {
        opacity = weight; offset = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0);
      }`,
    fragmentShader: `varying float opacity; varying vec2 offset;
      void main() {
        float r = length(offset);
        gl_FragColor = vec4(0.035,0.015,0.025,opacity * (1.0-smoothstep(0.22,1.0,r)));
      }`,
  }), ducks.length * 2);
  shadows.frustumCulled = false;
  shadows.renderOrder = 3;
  scene.add(shadows);
  const pose = new THREE.Object3D();
  return () => {
    let n = 0;
    for (const f of ducks) {
      if (!f.duck.soles || !f.g.visible) continue;
      for (const { anchor, width, depth, blade } of f.duck.soles) {
        anchor.getWorldPosition(pose.position);
        const floor = f.g.position.y;
        const lift = pose.position.y - floor - (f.spec.skates ? blade * f.size : 0);
        pose.position.y = floor + 0.009;
        pose.rotation.set(-Math.PI / 2, f.g.rotation.y, 0, "YXZ");
        pose.scale.set(width * f.size * (f.spec.skates ? 1.2 : 2.1), depth * f.size * 1.95, 1);
        pose.updateMatrix();
        weight.setX(n, 0.94 * (1 - smooth(0, 0.25, lift)));
        shadows.setMatrixAt(n++, pose.matrix);
      }
    }
    shadows.count = n;
    shadows.instanceMatrix.needsUpdate = weight.needsUpdate = true;
  };
}

export function createConcertLook({ THREE, scene, renderer, camera, stage, key, ducks }) {
  const groundFeet = footShadows(THREE, scene, ducks);
  const C = (c) => new THREE.Color(c);
  const FOG = "#34437c", HORIZON = "#c78d8a", HIGH = "#0a1434";

  // ---- the grade: exposure, sky, haze ----------------------------------------------------------
  renderer.toneMappingExposure = 0.85;
  scene.background = C(HIGH);
  scene.fog = new THREE.Fog(FOG, 13, 62);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uFog: { value: C(FOG) }, uWarm: { value: C(HORIZON) }, uMid: { value: C("#25386e") }, uHigh: { value: C(HIGH) } },
      vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uFog, uWarm, uMid, uHigh; varying vec3 vDir;
        void main() {
          float e = vDir.y;
          vec3 c = mix(uFog, uWarm, smoothstep(-0.02, 0.05, e) * (1.0 - smoothstep(0.05, 0.2, e)));
          c = mix(c, uMid, smoothstep(0.1, 0.28, e));
          c = mix(c, uHigh, smoothstep(0.25, 0.7, e));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---- the light: a cool sky, the warm key of the lanterns, a moonlit rim from behind ----------
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  if (hemi) {
    hemi.color.set("#7487c8");
    hemi.groundColor.set("#4a3646");
    hemi.intensity = 0.55;
  }
  const keyBase = 1.6;
  key.color.set("#ffc27e");
  key.intensity = keyBase;
  key.position.set(-11, 10, 15);
  const rim = new THREE.DirectionalLight("#9cb8ff", 3);
  rim.position.set(5, 8, -9);
  rim.target.position.set(0, 0, 7);
  scene.add(rim, rim.target);
  RIM.color.value.set("#a8c0ff");
  RIM.strength.value = 1.0;

  // ---- satin shells: a small dusk environment, reflected softly by the ducks ------------------
  const env = (() => {
    const s = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 vDir; void main() {
          float e = vDir.y;
          vec3 c = mix(vec3(0.16, 0.12, 0.13), vec3(0.55, 0.42, 0.45), smoothstep(-0.3, 0.02, e));
          c = mix(c, vec3(0.18, 0.24, 0.48), smoothstep(0.02, 0.5, e));
          gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    s.add(dome);
    // the lanterns and windows in front and to the left: warm soft panels
    for (const [x, y, z, w, h, k] of [[-6, 2, 6, 3, 2, 3], [5, 1.5, 7, 2, 1.5, 2], [0, 1, -8, 6, 1.5, 1.4], [-8, 4, -3, 1.5, 1.5, 2]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C("#ffb060").multiplyScalar(k), side: THREE.DoubleSide }));
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      s.add(p);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(s, 0.02);
    pm.dispose();
    s.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
    return rt.texture;
  })();
  const done = new Set();
  const satin = (m) => {
    if (done.has(m) || !m.isMeshStandardMaterial || m.transparent) return;
    done.add(m);
    m.envMap = env;
    m.envMapIntensity = 0.7;
    // the printed shells (the materials with a rim) go from plastic to satin; felt and wool stay matte
    if (m.onBeforeCompile && m.roughness >= 0.4 && m.roughness <= 0.62) m.roughness = 0.34;
    m.needsUpdate = true;
  };
  let dressed = 0, nextDress = 0;
  const dress = (time) => {
    if (dressed === ducks.length || time < nextDress) return;
    nextDress = time + 0.5;
    dressed = 0;
    for (const f of ducks) {
      f.g.traverse((o) => {
        if (!o.isMesh || o.name === "contact") return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) satin(m);
      });
      if (f.duck.model) dressed++;
    }
  };

  // ---- halos and bokeh: one geometry of camera-facing quads ------------------------------------
  // kind 0: a halo round a light (world), 1: a far bokeh disc (world), 2: a near bokeh disc (view
  // space, in front of the lens), 3: a band of mist (world)
  const quads = [];
  const add = (kind, p, color, sx, sy, a) => quads.push({ kind, p, color: C(color), sx, sy: sy ?? sx, a });
  for (const g of stage.glows) add(0, g.p, g.color, g.size, g.size, g.alpha ?? 0.48);
  const r = rng(161);
  const warm = ["#ffa940", "#ffc670", "#ff8a30", "#ffd08a", "#ff9e48"];
  for (let i = 0; i < 46; i++) {
    const x = (r() - 0.5) * 90, z = -24 - r() * 22;
    add(1, new THREE.Vector3(x, 0.4 + r() * 5, z), r() < 0.08 ? "#7f9cff" : warm[i % warm.length], 0.8 + r() * 1.3, null, 0.06 + r() * 0.08);
  }
  // near the lens: x and y in fractions of the frame, size in fractions of its smaller side
  for (const [x, y, s, c] of [[-0.92, -0.62, 0.3, 0], [-0.78, -0.86, 0.18, 1], [0.9, -0.7, 0.34, 3], [0.74, -0.92, 0.2, 2], [-0.97, 0.12, 0.2, 4], [0.98, 0.05, 0.24, 1]])
    add(2, new THREE.Vector3(x, y, -4), warm[c], s, s, 0.08);
  for (const [x, y, z, w, h, a] of [[-14, 1.2, -6, 34, 3.2, 0.2], [12, 1.4, -8, 32, 3, 0.2], [0, 1.8, -19, 60, 5, 0.26], [0, 0.7, 1.5, 30, 1.6, 0.1]])
    add(3, new THREE.Vector3(x, y, z), "#8597d6", w, h, a);
  const n = quads.length;
  const at = (size) => new Float32Array(n * 4 * size);
  const centre = at(3), corner = at(2), col = at(3), shape = at(4);
  const index = [];
  quads.forEach((q, i) => {
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([cx, cy], k) => {
      const v = i * 4 + k;
      centre.set([q.p.x, q.p.y, q.p.z], v * 3);
      corner.set([cx * q.sx * 0.5, cy * q.sy * 0.5], v * 2);
      col.set([q.color.r, q.color.g, q.color.b], v * 3);
      shape.set([q.kind, q.a, r() * 6.283, cx * 0.5 + 0.5 + cy * 0], v * 4);
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(centre, 3));
  geo.setAttribute("corner", new THREE.BufferAttribute(corner, 2));
  geo.setAttribute("tint", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("shape", new THREE.BufferAttribute(shape, 4));
  geo.setIndex(index);
  const glowU = { uTime: { value: 0 }, uGlow: { value: 1 }, uShift: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) } };
  const glow = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: glowU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 corner; attribute vec3 tint; attribute vec4 shape;
        uniform float uTime, uGlow; uniform vec2 uShift, uHalf;
        varying vec2 vUv; varying vec3 vTint; varying float vKind, vA;
        void main() {
          vKind = shape.x; vTint = tint; vUv = sign(corner);
          float tw = 0.88 + 0.12 * sin(uTime * (0.7 + fract(shape.z) * 1.3) + shape.z * 7.0);
          vA = shape.y * tw * (shape.x < 0.5 ? uGlow : 1.0);
          vec4 mv;
          if (shape.x > 1.5 && shape.x < 2.5) {
            // near the lens: placed in view space, drifting slowly, a little parallax
            vec2 drift = uShift + vec2(sin(uTime * 0.13 + shape.z), cos(uTime * 0.11 + shape.z)) * 0.015;
            mv = vec4((position.xy + drift) * uHalf, position.z, 1.0);
            mv.xy += corner * min(uHalf.x, uHalf.y) * 2.0;
          } else {
            mv = modelViewMatrix * vec4(position, 1.0);
            mv.xy += corner;
          }
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vTint; varying float vKind, vA;
        void main() {
          float d = length(vUv);
          float a;
          if (vKind < 0.5) a = exp(-d * d * 7.0) + 0.35 * exp(-d * d * 40.0);      // halo
          else if (vKind < 2.5) a = (1.0 - smoothstep(0.5, 1.0, d)) * (0.85 + 0.15 * smoothstep(0.4, 0.85, d)); // bokeh: a soft disc
          else a = exp(-(vUv.x * vUv.x * 2.5 + vUv.y * vUv.y * 4.0)) * (1.0 - abs(vUv.x));  // mist
          if (a * vA < 0.002) discard;
          gl_FragColor = vec4(vTint * a * vA, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  glow.frustumCulled = false;
  glow.renderOrder = 5;
  scene.add(glow);

  // ---- the vignette: the edges of the frame sink into the blue -------------------------------
  const vignette = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uAspect: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform float uAspect; varying vec2 vUv; void main() {
        vec2 p = vUv * vec2(min(uAspect, 1.8) / 1.8 + 0.25, 1.0);
        float v = smoothstep(0.55, 1.45, length(p * vec2(0.85, 1.0)));
        float top = smoothstep(0.55, 1.0, vUv.y) * 0.25;
        gl_FragColor = vec4(0.02, 0.03, 0.09, clamp(v * 0.62 + top, 0.0, 0.7)); }`,
    }),
  );
  vignette.frustumCulled = false;
  vignette.renderOrder = 100;
  scene.add(vignette);

  const bulbs = stage.bulbs?.material;

  // ---- each frame -------------------------------------------------------------------------------
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const s = { w: 0, solo: 0, tutti: 0, pulse: 0 };
  // Crossfade the marks instead of sweeping a beam across the listening ducks.
  const marks = new Map();
  const disc = new THREE.PlaneGeometry(1, 1);
  function lightSoloists(ids, dt) {
    for (const f of ducks) {
      const active = ids?.includes(f.id);
      let mark = marks.get(f.id);
      if (!mark && active) {
        mark = new THREE.Mesh(disc, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { strength: { value: 0 } },
          vertexShader: `varying vec2 p; void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader: `varying vec2 p; uniform float strength; void main(){
            gl_FragColor=vec4(1.,.73,.34,strength*(1.-smoothstep(.18,1.,length(p))));}`,
        }));
        mark.rotation.x = -Math.PI / 2;
        mark.scale.set(1.3 + f.size, 1.5, 1);
        scene.add(mark);
        marks.set(f.id, mark);
      }
      if (!mark || (!active && !mark.visible)) continue;
      const u = mark.material.uniforms.strength;
      const strength = f.id === "micro" ? 0.38 : 0.18;
      u.value += ((active ? strength : 0) - u.value) * slew(0.25, dt);
      mark.visible = u.value > 0.001;
      mark.position.copy(f.g.position);
      mark.position.y += 0.007;
      mark.position.z -= 0.46 * f.size;
    }
  }
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), target = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return function frame({ time, dt, cue, look }) {
    dt = Math.min(0.1, Math.max(0, dt || 0));
    dress(time);
    // the ducks stand on the riser
    for (const f of ducks) f.g.position.y = stage.floorAt(f.g.position.x, f.g.position.z);
    groundFeet();
    lightSoloists(cue?.featured, dt);

    // Ease in on the first note and out by the end.
    let w = 0, solo = 0, tutti = 0, bar = 0, sway = 0, sec = 0, beatS = 0.5;
    if (cue) {
      sec = cue.seconds;
      beatS = cue.beatS || 0.5;
      w = smooth(0, 1.5, sec) * (1 - smooth(cue.end - 3, cue.end + 0.2, sec));
      solo = cue.tutti > 0 ? 1 - smooth(cue.tutti - 1.2, cue.tutti + 1.8, sec) : 0;
      tutti = cue.tutti > 0 ? smooth(cue.tutti - 0.4, cue.tutti + 1.2, sec) : 1;
      const b = cue.beat;
      bar = b < 0 ? 0 : Math.exp(-(b / 4 - Math.floor(b / 4)) * 4 * 1.6);
      sway = b < 0 ? 0 : Math.sin((Math.PI * b) / 2) * Math.min(1, b / 2);
    }
    s.w += (w - s.w) * slew(0.6, dt);
    s.solo += (solo * w - s.solo) * slew(0.5, dt);
    s.tutti += (tutti * w - s.tutti) * slew(0.4, dt);
    s.pulse += (bar * w - s.pulse) * slew(0.08, dt);

    // the camera: idle, a slow breath; singing, it leans in on the soloist, then opens out, a slow
    // arc over eight bars, the faintest push on each downbeat
    const k = still.matches ? 0 : 1, W = s.w, idle = (1 - W) * k;
    // In portrait, spend the solo on a close shot, then reveal all four sections on entry.
    const portrait = 1 - smooth(0.55, 1.35, camera.aspect);
    const zoom = 1 + k * s.solo * (0.06 + 0.84 * portrait);
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    const arc = Math.sin((2 * Math.PI * sec) / (beatS * 32));
    dir.subVectors(look, camera.position);
    const dist = dir.length();
    dir.normalize();
    side.crossVectors(dir, up).normalize();
    const dolly = k * (s.solo * 1.12 + W * 0.55 + s.pulse * 0.035) - idle * 0.15 * Math.sin(time * 0.05);
    camera.position.addScaledVector(dir, Math.min(dolly, dist * 0.3));
    camera.position.addScaledVector(side, k * W * 0.7 * arc + idle * 0.35 * Math.sin(time * 0.11));
    camera.position.y += k * (-0.35 * s.solo + 0.15 * W * Math.sin((2 * Math.PI * sec) / (beatS * 16) + 1)) + idle * 0.1 * Math.sin(time * 0.07 + 1);
    target.copy(look);
    target.addScaledVector(side, -k * W * 0.25 * arc + idle * 0.12 * Math.sin(time * 0.09));
    target.y -= 0.44 * s.solo * k;
    target.z += 1.2 * s.solo * k; // the soloist, a step ahead of the choir
    camera.lookAt(target);
    camera.rotateZ(k * 0.004 * sway * W);

    // the light breathes with the music: the key warms up as the choir comes in, the halos swell a
    // little on each bar, the lights twinkle
    key.intensity = keyBase * (1 + 0.1 * s.tutti);
    rim.intensity = 3 * (1 + 0.15 * s.solo);
    glowU.uTime.value = time;
    glowU.uGlow.value = 1 + 0.18 * s.tutti + 0.12 * s.pulse;
    glowU.uShift.value.set(-0.02 * k * W * arc, 0.01 * s.solo);
    const half = Math.tan((camera.fov * Math.PI) / 360) * 4 / camera.zoom;
    glowU.uHalf.value.set(half * camera.aspect, half);
    const brightness = 1 + 0.12 * s.pulse + 0.1 * s.tutti;
    if (bulbs) bulbs.color.setScalar(brightness);
    stage.paving.emissiveIntensity = brightness;
    vignette.material.uniforms.uAspect.value = camera.aspect;
  };
}
