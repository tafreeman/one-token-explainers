/* Studio finish for the 3D stages (shared/spine-stage-pool.js and one-token/scene-host.js).
   The scene pass is pixel-identical to the direct render: it goes into a multisampled half-float
   target flagged isXRRenderTarget, which three r160 tone-maps and sRGB-encodes exactly like the
   canvas, so transparent decals still blend in display space and the warmed shader programs are reused.
   On top of that image the composite adds:
   - ambient occlusion from the resolved depth buffer (half resolution, 12 taps, blurred), which gives
     the pale exhibits contact shadows and crevices;
   - a glow keyed to the token's saturated orange, so pale surfaces never bloom;
   - a fixed dither grain (static, so render-on-demand stays stable). No vignette: it dirties the pale hall.
   Classic UMD script: works over HTTP, offline file://, and node --test (pure helpers only). */
(function (root) {
  'use strict';

  const TIERS = Object.freeze({
    high: Object.freeze({ samples: 4, ao: true, aoRadius: 0.55, aoStrength: 0.95, aoFade: 60, glow: 0.7, glowMips: 4, grain: 0.01 }),
    medium: Object.freeze({ samples: 4, ao: true, aoRadius: 0.45, aoStrength: 0.75, aoFade: 50, glow: 0.55, glowMips: 3, grain: 0.008 })
  });
  const MAX_MIPS = 4;
  const AO_TAPS = 12;

  /* Which finish runs. 'off' keeps today's direct render (software renderers, low tier, ?finish=off). */
  function resolveTier({ quality = 'high', software = false, param = null } = {}) {
    if (param === 'off') return 'off';
    if (param === 'high' || param === 'medium') return param;
    if (software || quality === 'low') return 'off';
    return quality === 'medium' ? 'medium' : 'high';
  }

  const FS_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  // Display-space key for the token orange (#FF4A1C): bright, saturated, red-dominant, low green.
  const GLOW_FRAG = `uniform sampler2D tSrc; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  float key = smoothstep(0.55, 0.8, sat) * smoothstep(0.62, 0.9, c.r) * (1.0 - smoothstep(0.42, 0.62, c.g / max(c.r, 1e-4)));
  gl_FragColor = vec4(c * key, 1.0);
}`;

  const BLUR_FRAG = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec4 s = texture2D(tSrc, vUv) * 0.2270270270;
  s += (texture2D(tSrc, vUv + uDir * 1.3846153846) + texture2D(tSrc, vUv - uDir * 1.3846153846)) * 0.3162162162;
  s += (texture2D(tSrc, vUv + uDir * 3.2307692308) + texture2D(tSrc, vUv - uDir * 3.2307692308)) * 0.0702702703;
  gl_FragColor = s;
}`;

  // Depth-only ambient occlusion: view position from the depth buffer, normal from its derivatives,
  // a golden-angle spiral of taps whose screen radius shrinks with distance (a fixed world radius).
  const AO_FRAG = `uniform sampler2D tDepth; uniform mat4 uProjInv; uniform vec2 uTexel; uniform float uRadius; uniform float uProjScale; uniform float uFade;
varying vec2 vUv;
vec3 viewPos(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).x;  // explicit LOD: no implicit derivatives inside the tap loop
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(vUv);
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  float radiusPx = clamp(uRadius * uProjScale / max(-p.z, 1e-3), 2.0, 48.0);
  float spin = hash(gl_FragCoord.xy) * 6.2831853;
  float occ = 0.0;
  for (int i = 0; i < ${AO_TAPS}; i++) {
    float t = (float(i) + 0.5) / ${AO_TAPS}.0;
    float a = float(i) * 2.3999632 + spin;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * t * radiusPx * uTexel;
    vec3 v = viewPos(uv) - p;
    float dist2 = dot(v, v);
    float range = 1.0 - smoothstep(uRadius * uRadius * 0.6, uRadius * uRadius * 2.5, dist2);
    occ += max(dot(v, n) - (0.04 * uRadius + 0.0015 * -p.z), 0.0) / (dist2 + 0.03 * uRadius) * range;
  }
  float ao = clamp(1.0 - occ * uRadius * 0.9 / ${AO_TAPS}.0, 0.0, 1.0);
  // Distant, grazing surfaces (the far floor under the fog) give false occlusion: fade AO out with depth.
  ao = mix(ao, 1.0, smoothstep(uFade, uFade * 1.8, -p.z));
  gl_FragColor = vec4(vec3(ao), 1.0);
}`;

  const COMPOSITE_FRAG = `uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tG0; uniform sampler2D tG1; uniform sampler2D tG2; uniform sampler2D tG3;
uniform float uAO; uniform float uGlow; uniform vec4 uGlowW; uniform float uGrain;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  if (uAO > 0.0) col *= mix(1.0, texture2D(tAO, vUv).r, uAO);
  if (uGlow > 0.0) {
    vec3 g = texture2D(tG0, vUv).rgb * uGlowW.x + texture2D(tG1, vUv).rgb * uGlowW.y
      + texture2D(tG2, vUv).rgb * uGlowW.z + texture2D(tG3, vUv).rgb * uGlowW.w;
    col = 1.0 - (1.0 - col) * (1.0 - clamp(g * uGlow, 0.0, 1.0));
  }
  col += (hash(gl_FragCoord.xy) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`;

  function create(THREE, renderer) {
    if (!THREE || !renderer || !renderer.capabilities?.isWebGL2) return null;
    const ext = renderer.extensions;
    if (!(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'))) return null;

    const flat = { type: THREE.HalfFloatType, depthBuffer: false };
    let sceneTarget = null;
    let width = 0, height = 0, samples = -1;
    const aoTarget = new THREE.WebGLRenderTarget(1, 1, flat);
    const aoBlur = new THREE.WebGLRenderTarget(1, 1, flat);
    const glowSrc = new THREE.WebGLRenderTarget(1, 1, flat);
    const mipA = [], mipB = [];
    for (let i = 0; i < MAX_MIPS; i++) {
      mipA.push(new THREE.WebGLRenderTarget(1, 1, flat));
      mipB.push(new THREE.WebGLRenderTarget(1, 1, flat));
    }
    const bufferSize = new THREE.Vector2();
    const encodedClear = new THREE.Color(), prevClear = new THREE.Color(), prevFog = new THREE.Color();
    let prevClearAlpha = 1;

    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const quadMesh = new THREE.Mesh(quad);
    quadMesh.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quadMesh);
    const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false
    });
    const glowMat = pass(GLOW_FRAG, { tSrc: { value: null } });
    const blurMat = pass(BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    const aoMat = pass(AO_FRAG, {
      tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() },
      uRadius: { value: 0.5 }, uProjScale: { value: 1 }, uFade: { value: 24 }
    });
    const compositeMat = pass(COMPOSITE_FRAG, {
      tScene: { value: null }, tAO: { value: null }, tG0: { value: null }, tG1: { value: null }, tG2: { value: null }, tG3: { value: null },
      uAO: { value: 0 }, uGlow: { value: 0 }, uGlowW: { value: new THREE.Vector4(1.0, 0.85, 0.7, 0.55) },
      uGrain: { value: 0 }
    });

    // Compiling a whole scene's shaders on its first frame froze the page for over half a second. Where the browser
    // can compile in the background, the first request only starts that; the caller draws once it has finished.
    // three's own wait never ends if a material is disposed meanwhile, so it is given a limit.
    const WARM_LIMIT_MS = 2000;
    const warmed = new WeakMap(); // scene -> true once compiled, or the promise that says when
    function warmUp(scene, camera) {
      const known = warmed.get(scene);
      if (known) return known === true ? null : known;
      if (!renderer.compileAsync || !renderer.extensions.has('KHR_parallel_shader_compile')) { warmed.set(scene, true); return null; }
      const done = () => { warmed.set(scene, true); };
      const limit = new Promise((resolve) => { setTimeout(resolve, WARM_LIMIT_MS); });
      const wait = Promise.race([renderer.compileAsync(scene, camera), limit]).then(done, done); // a failed compile is reported by the draw itself
      warmed.set(scene, wait);
      return wait;
    }

    function draw(material, target) {
      quadMesh.material = material;
      renderer.setRenderTarget(target);
      renderer.render(quadScene, quadCamera);
    }

    function ensureTargets(w, h, wantSamples) {
      if (sceneTarget && w === width && h === height && wantSamples === samples) return;
      sceneTarget?.depthTexture?.dispose();
      sceneTarget?.dispose();
      sceneTarget = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType, samples: wantSamples, depthBuffer: true,
        depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
      });
      // Render like the canvas: three r160 tone-maps and encodes to texture.colorSpace for XR targets.
      sceneTarget.isXRRenderTarget = true;
      sceneTarget.texture.colorSpace = THREE.SRGBColorSpace;
      width = w; height = h; samples = wantSamples;
      const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
      aoTarget.setSize(hw, hh); aoBlur.setSize(hw, hh); glowSrc.setSize(hw, hh);
      for (let i = 0; i < MAX_MIPS; i++) {
        const mw = Math.max(1, w >> (i + 2)), mh = Math.max(1, h >> (i + 2));
        mipA[i].setSize(mw, mh); mipB[i].setSize(mw, mh);
      }
    }

    function blurPair(src, via, dst, scale = 1) {
      blurMat.uniforms.tSrc.value = src.texture;
      blurMat.uniforms.uDir.value.set(scale / via.width, 0);
      draw(blurMat, via);
      blurMat.uniforms.tSrc.value = via.texture;
      blurMat.uniforms.uDir.value.set(0, scale / dst.height);
      draw(blurMat, dst);
    }

    /* opts: { tier, toneMapping, exposure }. Returns the scene pass's draw stats, or { pending } while its shaders compile. */
    function render(scene, camera, opts = {}) {
      const cfg = TIERS[opts.tier] || TIERS.high;
      renderer.getDrawingBufferSize(bufferSize);
      const w = Math.max(1, Math.floor(bufferSize.x)), h = Math.max(1, Math.floor(bufferSize.y));
      ensureTargets(w, h, cfg.samples);

      const prevToneMapping = renderer.toneMapping;
      const prevExposure = renderer.toneMappingExposure;
      const prevTarget = renderer.getRenderTarget();
      if (opts.toneMapping != null) renderer.toneMapping = opts.toneMapping;
      if (opts.exposure != null) renderer.toneMappingExposure = opts.exposure;
      // three passes the clear colour and the fog colour (applied after the sRGB encode) in linear space
      // whenever a render target is bound, even one that encodes to sRGB. That darkened the backdrop and
      // the fogged distance to beige, so hand both over display-encoded for this pass.
      const background = scene.background;
      const swapBackground = Boolean(background?.isColor);
      if (swapBackground) {
        renderer.getClearColor(prevClear);
        prevClearAlpha = renderer.getClearAlpha();
        renderer.setClearColor(encodedClear.copy(background).convertLinearToSRGB(), 1);
        scene.background = null;
      }
      const fogColor = scene.fog?.color;
      if (fogColor) { prevFog.copy(fogColor); fogColor.convertLinearToSRGB(); }
      renderer.setRenderTarget(sceneTarget);
      const pending = warmUp(scene, camera);
      if (!pending) renderer.render(scene, camera);
      if (fogColor) fogColor.copy(prevFog);
      if (swapBackground) {
        scene.background = background;
        renderer.setClearColor(prevClear, prevClearAlpha);
      }
      const stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      renderer.toneMapping = prevToneMapping;
      renderer.toneMappingExposure = prevExposure;
      if (pending) { renderer.setRenderTarget(prevTarget); return { pending }; }

      const u = compositeMat.uniforms;
      u.uAO.value = 0;
      if (cfg.ao && camera?.isPerspectiveCamera) {
        aoMat.uniforms.tDepth.value = sceneTarget.depthTexture;
        aoMat.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
        aoMat.uniforms.uTexel.value.set(1 / aoTarget.width, 1 / aoTarget.height);
        aoMat.uniforms.uRadius.value = cfg.aoRadius;
        aoMat.uniforms.uFade.value = cfg.aoFade;
        aoMat.uniforms.uProjScale.value = aoTarget.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        draw(aoMat, aoTarget);
        blurPair(aoTarget, aoBlur, aoTarget);
        u.tAO.value = aoTarget.texture;
        u.uAO.value = cfg.aoStrength;
      }

      glowMat.uniforms.tSrc.value = sceneTarget.texture;
      draw(glowMat, glowSrc);
      for (let i = 0; i < cfg.glowMips; i++) blurPair(i === 0 ? glowSrc : mipA[i - 1], mipB[i], mipA[i]);
      for (let i = cfg.glowMips; i < MAX_MIPS; i++) { renderer.setRenderTarget(mipA[i]); renderer.clear(true, false, false); }

      u.tScene.value = sceneTarget.texture;
      u.tG0.value = mipA[0].texture; u.tG1.value = mipA[1].texture; u.tG2.value = mipA[2].texture; u.tG3.value = mipA[3].texture;
      u.uGlow.value = cfg.glow;
      u.uGrain.value = cfg.grain;
      draw(compositeMat, prevTarget);
      return stats;
    }

    function dispose() {
      sceneTarget?.depthTexture?.dispose();
      sceneTarget?.dispose();
      sceneTarget = null;
      for (const t of [aoTarget, aoBlur, glowSrc, ...mipA, ...mipB]) t.dispose();
      quad.dispose(); glowMat.dispose(); blurMat.dispose(); aoMat.dispose(); compositeMat.dispose();
    }

    return { render, dispose };
  }

  const api = Object.freeze({ TIERS, resolveTier, create });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.StageFinish = api;
})(typeof window === 'undefined' ? null : window);
