// The final image: the scene is drawn into an HDR target, the brightest lights (windows, lamps,
// fairy lights) bleed into a soft glow (a small dual-filter bloom at a quarter of the
// size and below), then one pass adds the glow, a gentle warm grade and a vignette, tone maps
// (ACES) and writes sRGB. About five cheap passes; drawn straight to the screen when the target
// cannot be made.

import * as THREE from "three";

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function pass(fragmentShader, uniforms, o = {}) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
}

export function createPost(renderer, { strength = 0.6, threshold = 1.5, knee = 0.5, vignette = 0.34 } = {}) {
  const gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2 && !(gl instanceof WebGL2RenderingContext)) return null;
  const hdr = { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false };
  const scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const levels = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, hdr));
  const ups = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, hdr));

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const qScene = new THREE.Scene();
  qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // bright pass and first downsample (13 taps, Karis-free but soft)
  const bright = pass(/* glsl */ `
    uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold, uKnee;
    varying vec2 vUv;
    vec3 pick(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
    void main() {
      vec3 c = pick(vec2(0.0)) * 0.25 + (pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.1875;
      float l = max(c.r, max(c.g, c.b));
      float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
      soft = soft * soft / (4.0 * uKnee + 1e-4);
      float w = max(soft, l - uThreshold) / max(l, 1e-4);
      gl_FragColor = vec4(min(c * w, vec3(24.0)), 1.0);
    }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: threshold }, uKnee: { value: knee } });

  const down = pass(/* glsl */ `
    uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
      c += texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(1.0, -1.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(-1.0, 1.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(1.0, 1.0) * uTexel).rgb;
      gl_FragColor = vec4(c / 8.0, 1.0);
    }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });

  const up = pass(/* glsl */ `
    uniform sampler2D tSrc, tAdd; uniform vec2 uTexel; varying vec2 vUv;
    void main() {
      vec3 c = vec3(0.0);
      c += texture2D(tSrc, vUv + vec2(-2.0, 0.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(2.0, 0.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(0.0, -2.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(0.0, 2.0) * uTexel).rgb;
      c += texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb * 2.0;
      c += texture2D(tSrc, vUv + vec2(1.0, -1.0) * uTexel).rgb * 2.0;
      c += texture2D(tSrc, vUv + vec2(-1.0, 1.0) * uTexel).rgb * 2.0;
      c += texture2D(tSrc, vUv + vec2(1.0, 1.0) * uTexel).rgb * 2.0;
      gl_FragColor = vec4(c / 12.0 + texture2D(tAdd, vUv).rgb, 1.0);
    }`, { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } });

  const final = pass(/* glsl */ `
    uniform sampler2D tScene, tBloom; uniform float uStrength, uVignette, uAspect, uWarm;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uStrength;
      // a gentle grade: warm highlights, cool deep shadows
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(0.94, 0.97, 1.06), vec3(1.04, 1.0, 0.95), smoothstep(0.02, 0.6, l) * uWarm + (1.0 - uWarm) * 0.5);
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      c *= 1.0 - uVignette * smoothstep(0.35, 1.05, length(d) * 1.12);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, {
    tScene: { value: null }, tBloom: { value: null }, uStrength: { value: strength }, uVignette: { value: vignette },
    uAspect: { value: 16 / 9 }, uWarm: { value: 1 },
  }, { toneMapped: true });

  let w = 0, h = 0;
  function setSize(width, height) {
    if (width === w && height === h) return;
    w = width;
    h = height;
    scene.setSize(w, h);
    let lw = Math.max(1, w >> 1), lh = Math.max(1, h >> 1);
    levels.forEach((rt) => {
      rt.setSize(lw, lh);
      lw = Math.max(1, lw >> 1);
      lh = Math.max(1, lh >> 1);
    });
    ups.forEach((rt, i) => rt.setSize(levels[i].width, levels[i].height));
    final.uniforms.uAspect.value = w / Math.max(1, h);
  }

  function draw(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(qScene, qCam);
  }

  function render(sceneObj, camera) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    setSize(size.x, size.y);
    renderer.setRenderTarget(scene);
    renderer.render(sceneObj, camera);
    // bright pass into level 0 (half size)
    bright.uniforms.tSrc.value = scene.texture;
    bright.uniforms.uTexel.value.set(1 / w, 1 / h);
    draw(bright, levels[0]);
    for (let i = 1; i < levels.length; i++) {
      down.uniforms.tSrc.value = levels[i - 1].texture;
      down.uniforms.uTexel.value.set(1 / levels[i - 1].width, 1 / levels[i - 1].height);
      draw(down, levels[i]);
    }
    // back up, adding each level
    let src = levels[levels.length - 1];
    for (let i = levels.length - 2; i >= 0; i--) {
      up.uniforms.tSrc.value = src.texture;
      up.uniforms.tAdd.value = levels[i].texture;
      up.uniforms.uTexel.value.set(0.5 / src.width, 0.5 / src.height);
      draw(up, ups[i]);
      src = ups[i];
    }
    final.uniforms.tScene.value = scene.texture;
    final.uniforms.tBloom.value = src.texture;
    draw(final, null);
  }

  function dispose() {
    scene.dispose();
    levels.forEach((rt) => rt.dispose());
    ups.forEach((rt) => rt.dispose());
    [bright, down, up, final].forEach((m) => m.dispose());
    quad.geometry.dispose();
  }

  return { render, dispose, uniforms: final.uniforms, bright: bright.uniforms };
}
