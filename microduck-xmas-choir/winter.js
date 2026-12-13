import * as THREE from "three";
import { canvasTexture } from "./factory/textures.js";

// Seeded value noise. Use the same wind-scoured edge for the stone colour and its relief.
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (x) => Math.min(1, Math.max(0, x));
function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}

// The close part of the street gets one continuous map, not a repeating snowy stamp.
// Bake the little reflections into a separate emissive map so no extra lights are needed.
export function pavement({ w, z0, z1 }, bulbs) {
  const W = 2048, H = 384;
  const texture = (color) => {
    const t = new THREE.DataTexture(new Uint8ClampedArray(W * H * 4), W, H);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const map = texture(true), relief = texture(false), light = texture(true);
  const stone = map.image.data, surface = relief.image.data, glow = light.image.data;
  for (let j = 0; j < H; j++) {
    const z = mix(z1, z0, j / (H - 1));
    const edge = Math.min(z - z0, z1 - z);
    for (let i = 0; i < W; i++) {
      const x = w * (i / W - 0.5), p = (j * W + i) * 4;
      const grain = hash(i, j) - 0.5, chips = noise(x * 13, z * 14) - 0.5;
      const v = (z + chips * 0.032 + noise(x * 1.8, z) * 0.05) / 0.48;
      const row = Math.floor(v), u = (x + chips * 0.02) / 0.74 + row * 0.5 + hash(row, 2) * 0.2;
      const col = Math.floor(u), tint = hash(col, row);
      // Rounded, slightly mismatched granite setts with a worn crown and recessed mortar.
      const dx = Math.abs(u - col - 0.5) * 0.74 - 0.27, dy = Math.abs(v - row - 0.5) * 0.48 - 0.14;
      const dist = Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy));
      const crown = smooth(clamp((0.095 - dist) / 0.085));
      const drift = noise(x * 1.3, z * 2.3) + chips * 0.32 + grain * 0.13;
      const frost = smooth(clamp((drift + 0.26 * (1 - crown) + Math.max(0, 1.15 - edge * 1.45) - 0.85) * 5));
      const base = 58 + crown * (42 + tint * 30) + chips * 12 + grain * 10;
      const powder = 222 + drift * 12 + grain * 14;
      stone[p] = mix(base * 0.86, powder - 12, frost);
      stone[p + 1] = mix(base * 0.96, powder - 3, frost);
      stone[p + 2] = mix(base * 1.14, powder + 13, frost);
      surface[p] = mix(36 + crown * 118 + chips * 18, 175 + drift * 30, frost);
      surface[p + 1] = mix(108 + 48 * tint, 245, frost);
      stone[p + 3] = surface[p + 3] = glow[p + 3] = 255;
    }
  }
  for (const { p, color } of bulbs) {
    if (p.z < 8.45) continue; // the footlights along the riser
    const cx = (p.x / w + 0.5) * W, tint = new THREE.Color(color).convertLinearToSRGB();
    for (let j = 0; j < H; j++) {
      const d = mix(z1, z0, j / (H - 1)) - p.z;
      if (d < 0 || d > 2.8) continue;
      const spread = 5 + d * 6, centre = cx + hash(j, 17) * 5 - 2.5;
      for (let i = Math.floor(cx - 48); i < cx + 48; i++) {
        const k = (j * W + i) * 4, u = (i - centre) / spread;
        const glint = (0.25 + 0.75 * hash(j, Math.floor(cx))) * (1 - surface[k + 1] / 280);
        const value = 245 * Math.exp(-d * 1.35) * (0.45 * Math.exp(-0.15 * u * u) + glint * Math.exp(-u * u));
        glow[k] += tint.r * value;
        glow[k + 1] += tint.g * value;
        glow[k + 2] += tint.b * value;
      }
    }
  }
  return new THREE.MeshStandardMaterial({ map, bumpMap: relief, bumpScale: 0.045, roughnessMap: relief,
    emissiveMap: light, emissive: 0xffffff });
}

// A fine crystalline surface instead of the large flat patches visible in portrait.
export function powder() {
  const map = canvasTexture(512, 512, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = (j * w + i) * 4;
      const grain = hash(i, j);
      const drift = noise(i / 96, j / 50) * 14 + noise(i / 17, j / 9) * 6;
      const value = 207 + drift + grain * 15 + (grain > 0.991 ? 32 : 0);
      image.data[p] = value;
      image.data[p + 1] = value + 8;
      image.data[p + 2] = value + 25;
      image.data[p + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, { repeat: [21, 21] });
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.93, bumpMap: map, bumpScale: 0.009 });
}

// A continuous wind-sculpted bank softens the straight granite kerb.
export function snowBank(width, z) {
  const geo = new THREE.PlaneGeometry(width, 1, 320, 12);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), t = 2 * pos.getZ(i), drift = noise(x * 0.87, z);
    pos.setZ(i, z + t * (0.54 + drift * 0.8));
    pos.setY(i, (0.21 + drift * 0.14 + 0.03 * noise(x * 4, t)) * (1 - t * t) ** 2 - 0.015);
  }
  geo.computeVertexNormals();
  const bank = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xf1f6ff, roughness: 0.97 }));
  bank.receiveShadow = true;
  return bank;
}

// One draw call. Keep near flakes soft, light the middle distance around the lanterns,
// and let the same slow gust pass through the whole square.
export function snowfall() {
  const geo = new THREE.BufferGeometry();
  const points = new Float32Array(3400 * 3);
  for (let i = 0; i < points.length; i += 3) {
    points[i] = hash(i, 1) * 40 - 20;
    points[i + 1] = hash(i, 2) * 18;
    points[i + 2] = hash(i, 3) * 35 - 15;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { seconds: { value: 0 }, height: { value: 0 } },
    vertexShader: `
      uniform float seconds, height;
      varying vec3 tint;
      varying float alpha, blur;
      void main() {
        vec3 p = position;
        float seed = fract(position.x * 17.73 + position.z * 5.19);
        p.y = mod(p.y - seconds * (0.55 + seed * 0.88), 18.0);
        p.x += 0.62*sin(seconds*0.52 + p.z*0.19) + 0.23*sin(seconds*1.6 + seed*64.0);
        p.z += 0.21*cos(seconds*1.2 + seed*31.0);
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        float depth = max(0.01,-mv.z);
        blur = 1.0 - smoothstep(2.0,9.0,depth);
        vec3 lamp = vec3(abs(p.x),p.y,p.z)-vec3(5.6,4.55,0.6);
        float warm = exp(-0.15*dot(lamp,lamp));
        tint = mix(vec3(0.83,0.91,1.0), vec3(1.0,0.8,0.46), warm);
        alpha = (0.42 + 0.36*seed + 0.28*warm) * (1.0-0.8*blur) * smoothstep(1.2,3.8,depth)
              * (1.0-smoothstep(21.0,34.0,depth)) * smoothstep(0.0,0.5,p.y);
        gl_PointSize = clamp(height * projectionMatrix[1][1] * (0.018 + seed*0.029 + 0.055*blur) / depth, 1.2, 36.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float alpha, blur;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(tint, alpha * (1.0-smoothstep(0.19*(1.0-blur), 0.5, r)));
      }`,
  });
  const flakes = new THREE.Points(geo, material);
  flakes.frustumCulled = false;
  flakes.renderOrder = 6;
  return flakes;
}
