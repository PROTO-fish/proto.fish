// The 3D world: renderer, camera, lights, fog, sky, falling snow and the render loop.
// The light and fog blend between the blue snowy night outside and the warm light inside the
// factory house, from the camera position (see `insideness`).

import * as THREE from "three";
import { skyTexture, moonTexture, glowTexture } from "./textures.js";
import { lerp, clamp, RIM } from "./mats.js";
import { createPost } from "./post.js";

// The house inside: x in [-BOX.hw, BOX.hw], y in [0, BOX.h], z in [BOX.back, BOX.front].
export const BOX = { hw: 18, h: 20, front: 12, back: -40 };

// Night outside: a cool moon key, a deep blue fill, a cool rim from behind; the warm light comes
// from the practicals (windows, lamps, the door). Inside: a warm key from the lamps above, a warm
// bounce from the wooden floor and a cool rim from the night windows.
const OUT = {
  bg: new THREE.Color("#0c1638"),
  fog: new THREE.Color("#1f2f62"),
  sky: new THREE.Color("#6f88d8"),
  ground: new THREE.Color("#1c2348"),
  hemi: 1.15,
  key: new THREE.Color("#bccbff"),
  keyI: 1.55,
  rim: new THREE.Color("#8eb2ff"),
  rimI: 1.4,
  near: 55,
  far: 230,
};
const IN = {
  bg: new THREE.Color("#1d120c"),
  fog: new THREE.Color("#3a2618"),
  sky: new THREE.Color("#ffd7a6"),
  ground: new THREE.Color("#5c3522"),
  hemi: 0.6,
  key: new THREE.Color("#ffd49c"),
  keyI: 1.7,
  rim: new THREE.Color("#9ab8ff"),
  rimI: 1.1,
  near: 34,
  far: 120,
};

export function insideness(p) {
  const kz = clamp((BOX.front + 1.5 - p.z) / 4);
  const ky = clamp((BOX.h + 4 - p.y) / 4);
  const kx = clamp((BOX.hw + 1 - Math.abs(p.x)) / 2);
  const kb = clamp((p.z - BOX.back + 1) / 2);
  return kz * ky * kx * kb;
}

function createSnow(count = 11000) {
  const size = new THREE.Vector3(120, 46, 120);
  const pos = new Float32Array(count * 3);
  const rnd = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random() * size.x;
    pos[i * 3 + 1] = Math.random() * size.y;
    pos[i * 3 + 2] = Math.random() * size.z;
    rnd[i * 2] = 0.6 + Math.random() * 0.8;
    rnd[i * 2 + 1] = Math.random() * Math.PI * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uSize: { value: size },
      uScale: { value: 400 },
      uBoxMin: { value: new THREE.Vector3(-BOX.hw - 0.5, -1, BOX.back - 0.5) },
      uBoxMax: { value: new THREE.Vector3(BOX.hw + 0.5, BOX.h + 0.5, BOX.front + 0.5) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aRnd;
      uniform float uTime, uScale;
      uniform vec3 uCenter, uSize, uBoxMin, uBoxMax;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y -= uTime * 1.6 * aRnd.x;
        p.x += sin(uTime * 0.6 + aRnd.y) * 1.2;
        p.z += cos(uTime * 0.45 + aRnd.y * 1.7) * 0.8;
        p = mod(p - uCenter + uSize * 0.5, uSize) - uSize * 0.5 + uCenter;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        bool inBox = all(greaterThan(p, uBoxMin)) && all(lessThan(p, uBoxMax));
        float d = -mv.z;
        vAlpha = inBox ? 0.0 : smoothstep(0.5, 3.0, d) * (1.0 - smoothstep(48.0, 60.0, d));
        gl_PointSize = inBox ? 0.0 : uScale * (0.07 + 0.07 * aRnd.x) / max(d, 0.1) + 1.8 * aRnd.x;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.15, r) * vAlpha;
        if (a < 0.02) discard;
        gl_FragColor = vec4(0.95, 0.97, 1.0, a * 0.8);
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  return pts;
}

// A soft studio for reflections (metals, gold, glass): a cool night above, a warm glow of lamps
// at the horizon, dark wood below.
function environment(renderer) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "#2a3c78");
  grd.addColorStop(0.42, "#6a6f96");
  grd.addColorStop(0.5, "#e0b27a");
  grd.addColorStop(0.58, "#5a3a28");
  grd.addColorStop(1, "#1c120c");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 128);
  for (const [x, y, r, col] of [[40, 40, 22, "rgba(255,214,150,0.9)"], [150, 34, 26, "rgba(255,226,170,0.85)"], [215, 52, 14, "rgba(190,210,255,0.8)"]]) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(t).texture;
  pmrem.dispose();
  t.dispose();
  return env;
}

function createSky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(400, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  g.add(dome);
  // stars
  const n = 900;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.08 + Math.random() * 1.3;
    const r = 380;
    pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
    pos[i * 3 + 1] = Math.sin(e) * r;
    pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(
    sg,
    new THREE.PointsMaterial({ color: "#fff8e0", size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  g.add(stars);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false }));
  moon.position.set(-150, 170, -300);
  moon.scale.setScalar(46);
  g.add(moon);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color: "#8ea6ff", fog: false, transparent: true, opacity: 0.4, depthWrite: false }),
  );
  halo.position.copy(moon.position);
  halo.scale.setScalar(150);
  g.add(halo);
  g.renderOrder = -10;
  return { group: g, moon };
}

export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = "factory-canvas";
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = OUT.bg.clone();
  scene.fog = new THREE.Fog(OUT.fog.clone(), OUT.near, OUT.far);

  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 900);
  camera.position.set(0, 6, 56);
  const look = new THREE.Vector3(0, 13, 0);
  camera.lookAt(look);

  const hemi = new THREE.HemisphereLight(OUT.sky.clone(), OUT.ground.clone(), OUT.hemi);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(OUT.key.clone(), OUT.keyI);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -20;
  sc.right = 20;
  sc.top = 20;
  sc.bottom = -20;
  sc.near = 4;
  sc.far = 80;
  key.shadow.bias = -0.00035;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  // a rim from behind and above: it draws the edges of the characters against the background
  const rim = new THREE.DirectionalLight(OUT.rim.clone(), OUT.rimI);
  scene.add(rim, rim.target);
  const post = createPost(renderer);
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.35;

  const sky = createSky();
  scene.add(sky.group);
  const snow = createSnow();
  scene.add(snow);

  const frame = new Set();
  const onFrame = (fn) => {
    frame.add(fn);
    return () => frame.delete(fn);
  };

  let inside = 0;
  const tmp = new THREE.Color();
  const dir = new THREE.Vector3(), side = new THREE.Vector3();
  function blendEnvironment() {
    const k = insideness(camera.position);
    inside = k;
    scene.background.copy(OUT.bg).lerp(IN.bg, k);
    scene.fog.color.copy(OUT.fog).lerp(IN.fog, k);
    scene.fog.near = lerp(OUT.near, IN.near, k);
    scene.fog.far = lerp(OUT.far, IN.far, k);
    hemi.color.copy(OUT.sky).lerp(IN.sky, k);
    hemi.groundColor.copy(OUT.ground).lerp(IN.ground, k);
    hemi.intensity = lerp(OUT.hemi, IN.hemi, k);
    key.color.copy(tmp.copy(OUT.key).lerp(IN.key, k));
    key.intensity = lerp(OUT.keyI, IN.keyI, k);
    rim.color.copy(tmp.copy(OUT.rim).lerp(IN.rim, k));
    rim.intensity = lerp(OUT.rimI, IN.rimI, k);
    RIM.color.value.copy(OUT.rim).lerp(IN.key, k);
    RIM.strength.value = lerp(0.75, 0.55, k);
    // the key light follows what the camera looks at, so its shadows stay sharp there; it comes
    // from the camera's left and above, the rim from behind the subject
    key.target.position.copy(look);
    dir.copy(look).sub(camera.position).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    side.set(-dir.z, 0, dir.x); // camera right
    key.position.copy(look).addScaledVector(side, lerp(-16, -9, k)).addScaledVector(dir, lerp(-18, -12, k)).setY(look.y + lerp(26, 22, k));
    rim.target.position.copy(look);
    rim.position.copy(look).addScaledVector(side, 6).addScaledVector(dir, 14).setY(look.y + 12);
    sky.group.position.copy(camera.position);
  }

  let width = 0, height = 0;
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    // keep the stages framed on narrower screens: widen the vertical field below 16:9
    const base = 50;
    camera.fov = camera.aspect < 16 / 9 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(base / 2)) * (16 / 9) / camera.aspect)) : base;
    camera.fov = Math.min(camera.fov, 75);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let last = performance.now();
  let raf = 0;
  let time = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    for (const fn of [...frame]) {
      try {
        fn(dt, time);
      } catch (e) {
        console.warn("[factory] frame", e);
        frame.delete(fn);
      }
    }
    camera.lookAt(look);
    blendEnvironment();
    snow.material.uniforms.uTime.value = time;
    snow.material.uniforms.uCenter.value.copy(camera.position);
    snow.material.uniforms.uScale.value = height * 0.5;
    if (post) post.render(scene, camera);
    else renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(loop);

  function dispose() {
    cancelAnimationFrame(raf);
    ro.disconnect();
    post?.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    renderer,
    scene,
    camera,
    look,
    onFrame,
    hemi,
    key,
    rim,
    post,
    sky,
    get inside() {
      return inside;
    },
    get time() {
      return time;
    },
    resize,
    dispose,
  };
}
