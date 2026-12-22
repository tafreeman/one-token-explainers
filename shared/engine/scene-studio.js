/* Studio scenes for the Story and Deep side stages: eight one-focus beats of one token's forward pass.
   Classic UMD script: window.ReaderStudio in the browser, module.exports in node (no THREE or DOM needed
   to require it; THREE arrives through create()).

   Every model count comes from OneTokenModelSpec and every word, ID and next token from OneTokenSpec at
   create() time. Anything invented (embedding values, attention weights, which experts fire, scores,
   block selection) is drawn beside an "illustrative ..." tag listed in BEATS[].tags.

   The scene is a pure function of (beat, localT) plus an eased camera; update() returns moving:true only
   while the camera glide, a zone cross-fade or the frost change is still settling. */
(function (root) {
  'use strict';

  const BEATS = Object.freeze([
    { id: 'embed', pin: 'ID picks one table row', tags: ['illustrative values'] },
    { id: 'attend', pin: 'look back at earlier tokens', tags: ['illustrative weights'] },
    { id: 'compressed', pin: 'compressed older context', tags: ['illustrative blocks'] },
    { id: 'residual', pin: 'parallel residual streams', tags: [] },
    { id: 'route', pin: 'router picks experts', tags: ['illustrative pick'] },
    { id: 'stack', pin: 'each layer adds back', tags: [] },
    { id: 'predict', pin: 'scores rank the next token', tags: ['illustrative scores'] },
    { id: 'frozen', pin: 'weights fixed, signal flows', tags: [] }
  ].map((b) => Object.freeze({ id: b.id, pin: b.pin, tags: Object.freeze(b.tags.slice()) })));

  /* the studio floor is the page's own background (state.bgHex); these are only the fallback when the host does not pass it */
  const SKIN_BG = { light: 0xf6f5ef, key: 0x141d28, bp: 0x0f3358 };
  const DARK_BG = 0x12151A, SCHEMATIC_BG = 0xF4F2EC;
  const bgLuma = (hex) => (((hex >> 16) & 255) * 0.2126 + ((hex >> 8) & 255) * 0.7152 + (hex & 255) * 0.0722) / 255;

  const BEAT_BY_ID = Object.freeze(Object.fromEntries(BEATS.map((b) => [b.id, b])));
  const ZONE_OF = Object.freeze({
    embed: 'embed', attend: 'attend', compressed: 'compressed', residual: 'residual',
    route: 'route', stack: 'tower', frozen: 'tower', predict: 'predict'
  });

  const SLIDE = 14;           // set pieces slide in from the side they sit on while the camera re-frames
  const FOV = 30;
  const D2R = Math.PI / 180;
  const TAN = Math.tan(FOV * D2R / 2);
  const LABEL_FONT = 44;      // canvas px the label chips are rasterised at
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const DIM = Object.freeze({ studio: 0.3, lite: 0.55, schematic: 0.26 });
  const LOOKS = Object.freeze(['studio', 'lite', 'schematic']);   // lite = the lit studio on a light page

  /* ---------------- pure helpers (unit tested) ---------------- */
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const fmt = (n) => Number(n).toLocaleString('en-US');

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 0x3d);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* mask[i][j] is true when token i may read token j: itself and earlier tokens only. */
  function causalMask(n) {
    return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => j <= i));
  }
  function causalLinks(focus) {
    const out = [];
    for (let j = 0; j <= focus; j++) out.push(j);
    return out;
  }

  /* `count` distinct ids in [0, total): a seeded partial Fisher-Yates, so the pick never repeats. */
  function pickExperts(seed, total, count) {
    const rnd = mulberry32(seed);
    const n = Math.max(0, Math.min(Math.floor(count), Math.floor(total)));
    const swapped = new Map();
    const out = [];
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(rnd() * (total - i));
      const vi = swapped.has(i) ? swapped.get(i) : i;
      const vj = swapped.has(j) ? swapped.get(j) : j;
      swapped.set(j, vi);
      swapped.set(i, vj);
      out.push(vj);
    }
    return out.sort((a, b) => a - b);
  }

  /* Illustrative attention weights for one token over itself and earlier tokens; they sum to 1. */
  function attnWeights(focus, seed) {
    const raw = [];
    for (let j = 0; j <= focus; j++) {
      let w = 0.12 + 0.4 * hash(j * 5.3 + seed * 0.37);
      w += 0.55 * Math.exp(-(focus - j) * 0.9);
      if (j === 0) w += 0.2;
      raw.push(w);
    }
    const sum = raw.reduce((a, b) => a + b, 0);
    return raw.map((w) => w / sum);
  }

  /* Illustrative scores, 0..1, strictly descending; index 0 is the winner and clears the field. */
  function vocabScores(count, seed) {
    const s = [];
    for (let k = 1; k < count; k++) s.push(0.55 * Math.pow(k, -0.85) * (0.82 + 0.3 * hash(k * 3.7 + seed)));
    s.sort((a, b) => b - a);
    return [1, ...s.map((v, i) => Math.min(v, 0.6 - i * 1e-6))];
  }

  function modelSpecApi() {
    if (root && root.OneTokenModelSpec) return root.OneTokenModelSpec;
    try { return require('../model-spec.js'); } catch (e) { return null; }
  }
  function tokenSpecApi() {
    if (root && root.OneTokenSpec) return root.OneTokenSpec;
    try { return require('../token-spec.js'); } catch (e) { return null; }
  }

  /* Prompt words, the focus index and the next token for whatever the host tracks. */
  function tokenInfo(input, api) {
    const t = api ? api.resolve(input) : { word: 'sat', spaced: ' sat', id: 3825, words: ['The', 'cat', 'sat'], focusIndex: 2, nextWord: ' on' };
    const f = Number.isInteger(t.focusIndex) ? t.focusIndex : 0;
    const words = Array.from(t.words || [t.word]);
    if (words[f] !== undefined && t.word && words[f].toLowerCase() !== String(t.word).toLowerCase()) words[f] = t.word;
    let future = words.slice(f + 1);
    if (!future.length) future = [String(t.nextWord || '…').trim() || '…'];
    return {
      word: t.word, spaced: t.spaced, id: t.id, idKnown: t.idKnown !== false, f, words: words.slice(0, f + 1), future,
      next: t.nextWord || '', key: [t.word, t.id, f].join('|')
    };
  }

  /* ---------------- shaders (ribbon lines, screen-space width) ---------------- */
  const RIB_VS = `
attribute vec3 aPrev; attribute vec3 aNext; attribute float aSide; attribute float aU; attribute float aW; attribute float aKind; attribute vec2 aD;
uniform vec2 uRes; uniform float uWidth;
varying float vSide; varying float vU; varying float vKind; varying vec2 vD;
void main(){
  mat4 pmv = projectionMatrix * modelViewMatrix;
  vec4 c = pmv * vec4(position, 1.0);
  vec4 a = pmv * vec4(aPrev, 1.0);
  vec4 b = pmv * vec4(aNext, 1.0);
  vec2 sa = (a.xy / max(a.w, 1e-4)) * uRes;
  vec2 sb = (b.xy / max(b.w, 1e-4)) * uRes;
  vec2 d = sb - sa; if (dot(d, d) < 1e-8) d = vec2(1.0, 0.0);
  d = normalize(d);
  vec2 n = vec2(-d.y, d.x);
  float k = aKind > 2.5 ? 1.0 : (aKind > 1.5 ? 0.6 : mix(0.8, 2.3, aW));
  c.xy += n * aSide * (uWidth * k / uRes) * c.w;
  gl_Position = c;
  vSide = aSide; vU = aU; vKind = aKind; vD = aD;
}`;
  const RIB_FS = `
uniform vec3 uArc; uniform vec3 uHot; uniform vec3 uMix; uniform vec3 uThread;
uniform float uReveal; uniform float uPulse; uniform float uAlpha; uniform float uGain;
varying float vSide; varying float vU; varying float vKind; varying vec2 vD;
void main(){
  float edge = 1.0 - smoothstep(0.35, 1.0, abs(vSide));
  float r = clamp((uReveal - vD.x) / max(vD.y - vD.x, 1e-3), 0.0, 1.0);
  if (r <= 0.0) discard;
  float vis = r > 0.999 ? 1.0 : 1.0 - smoothstep(r - 0.05, r + 0.001, vU);
  float head = r > 0.999 ? 0.0 : exp(-pow((vU - r) / 0.04, 2.0));
  vec3 col; float a;
  if (vKind < 0.5) { col = uArc; a = 0.9; }
  else if (vKind < 1.5) { col = uHot; a = 1.0; }
  else if (vKind < 2.5) { col = uMix; a = 0.6; }
  else { col = uThread; a = 0.55; }
  a = (a + head * 0.6) * (1.0 + 0.9 * exp(-pow((vU - uPulse) / 0.12, 2.0))) * vis * edge * uAlpha;
  gl_FragColor = vec4(col * uGain * (1.0 + head), clamp(a, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

  // The original side stage and the interactive tower use the same softboxes,
  // bevels and screen-space ribbon buffers. Each pool scene owns its resources.
  function geometryKit(T) {
    function softbox(renderer, palette = {}) {
      const col = (h, k) => new T.Color(h).multiplyScalar(k);
      const s = new T.Scene();
      s.add(new T.Mesh(new T.BoxGeometry(30, 16, 30), new T.MeshBasicMaterial({ color: palette.floor ?? 0x14171c, side: T.BackSide })));
      const panel = (w, h, pos, c, k) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: col(c, k), side: T.DoubleSide }));
        m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0, 0); s.add(m);
      };
      panel(12, 6, [-8, 7, 7], palette.key ?? 0xfff3e6, 3.6);
      panel(4, 9, [10, 3, 2], palette.rim ?? 0xbcd2ff, 2.6);
      panel(16, 1.2, [0, 6, -11], 0xffffff, 4.5);
      panel(6, 6, [0, 14, 0], 0xffffff, 2.2);
      panel(20, 4, [0, -7, 6], palette.hot ?? 0xff9a6a, 0.35);
      const pm = new T.PMREMGenerator(renderer);
      const target = pm.fromScene(s, 0.035);
      pm.dispose();
      s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      return target;
    }
    function roundedBox(w, h, d, r) {
      const s = new T.Shape(), x = -w / 2, y = -h / 2;
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      const b = Math.min(r * 0.6, d * 0.25);
      const geo = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 2, curveSegments: 3 });
      geo.center(); geo.computeVertexNormals();
      return geo;
    }
    function ribbonGeometry(paths) {
      let n = 0; for (const p of paths) n += p.pts.length * 2;
      const pos = new Float32Array(n * 3), prv = new Float32Array(n * 3), nxt = new Float32Array(n * 3);
      const side = new Float32Array(n), u = new Float32Array(n), w = new Float32Array(n), kind = new Float32Array(n), dd = new Float32Array(n * 2);
      const idx = []; let v = 0;
      for (const p of paths) {
        const m = p.pts.length, base = v;
        for (let k = 0; k < m; k++) {
          const P = p.pts[k], A = p.pts[Math.max(0, k - 1)], B = p.pts[Math.min(m - 1, k + 1)];
          for (const s of [-1, 1]) {
            pos.set([P.x, P.y, P.z], v * 3); prv.set([A.x, A.y, A.z], v * 3); nxt.set([B.x, B.y, B.z], v * 3);
            side[v] = s; u[v] = k / (m - 1); w[v] = p.w ?? 1; kind[v] = p.kind ?? 0;
            dd[v * 2] = p.d0 ?? 0; dd[v * 2 + 1] = p.d1 ?? 1; v++;
          }
        }
        for (let k = 0; k < m - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aPrev', new T.BufferAttribute(prv, 3));
      g.setAttribute('aNext', new T.BufferAttribute(nxt, 3)); g.setAttribute('aSide', new T.BufferAttribute(side, 1));
      g.setAttribute('aU', new T.BufferAttribute(u, 1)); g.setAttribute('aW', new T.BufferAttribute(w, 1));
      g.setAttribute('aKind', new T.BufferAttribute(kind, 1)); g.setAttribute('aD', new T.BufferAttribute(dd, 2));
      g.setIndex(idx);
      g.boundingSphere = new T.Sphere(new T.Vector3(), 60);
      return g;
    }
    return { roundedBox, ribbonGeometry, softbox };
  }

  /* ---------------- create ---------------- */
  function create(THREE, theme, renderer) {
    const T = THREE;
    const MS = modelSpecApi();
    if (!MS) throw new Error('scene-studio: OneTokenModelSpec must load first');
    const tokenApi = tokenSpecApi();
    const spec = Object.freeze({
      layers: MS.get('layers'), routed: MS.get('experts.routed'), active: MS.get('experts.active'),
      shared: MS.get('experts.shared'), streams: MS.get('streams'), width: MS.get('width'),
      vocab: MS.get('vocab'), window: MS.get('window')
    });
    const V3 = (x, y, z) => new T.Vector3(x, y, z);
    const col = (h, k = 1) => new T.Color(h).multiplyScalar(k);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(FOV, 1.4, 0.5, 600);
    const BG = { studio: new T.Color(DARK_BG), lite: new T.Color(SKIN_BG.light), schematic: new T.Color(SCHEMATIC_BG) };
    scene.background = BG.studio;   // set again per look in setLook
    const keyLight = new T.DirectionalLight(0xfff0de, 2.1), rimLight = new T.DirectionalLight(0x9db8ff, 1.0);
    keyLight.position.set(-6, 12, 9); rimLight.position.set(7, 5, -10);
    const lights = [keyLight, rimLight, new T.HemisphereLight(0x8fa0c0, 0x20242b, 0.8)];
    lights.forEach((l) => scene.add(l));

    /* softbox environment, built once on the first studio frame (schematic never samples it) */
    const { roundedBox, ribbonGeometry, softbox } = geometryKit(T);
    let env = null;
    function studioEnv() {
      if (!env && renderer && T.PMREMGenerator) env = softbox(renderer);
      return env?.texture || null;
    }

    /* ---- shared uniforms and placeholder materials ---- */
    const U = { res: { value: new T.Vector2(800, 500) }, width: { value: 2.2 } };
    const PLACE = new T.MeshBasicMaterial();
    const PLACE_LINE = new T.LineBasicMaterial();
    const BOX = new T.BoxGeometry(1, 1, 1);
    const SPHERE = new T.SphereGeometry(0.5, 20, 14);

    const TILE = roundedBox(0.94, 0.36, 0.62, 0.07);
    const TILE_BOX = new T.BoxGeometry(0.94, 0.36, 0.62);   // tiles are outlined as plain boxes: bevel facets only add noise
    const TILE_EDGES = new T.EdgesGeometry(TILE_BOX);

    /* ---- materials per look ---- */
    const basicFill = (c) => new T.MeshBasicMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    function ribbonMat(look, o) {
      const s = look === 'studio';
      return new T.ShaderMaterial({
        vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, side: T.DoubleSide,
        blending: s ? T.AdditiveBlending : T.NormalBlending,
        uniforms: {
          uRes: U.res, uWidth: U.width, uReveal: o.reveal, uPulse: o.pulse, uAlpha: { value: 1 }, uGain: { value: s ? 1.25 : 1 },
          uArc: { value: new T.Color(s ? 0x6f95ff : 0x1E4EC8) }, uHot: { value: new T.Color(s ? 0xFF5A26 : 0xE2421A) },
          uMix: { value: new T.Color(s ? 0x7d9bff : 0x1E4EC8) }, uThread: { value: new T.Color(s ? 0xd8d0c2 : 0x16181A) }
        }
      });
    }
    function makeMat(kind, look, o) {
      const s = look === 'studio', lite = look === 'lite', lit = look !== 'schematic';
      const c = s ? (o.s ?? 0x434c5a) : lite ? (o.l ?? o.s ?? 0x434c5a) : (o.p ?? 0xFBFAF6);
      const glassC = lite && o.l === undefined ? col(c, 0.8) : new T.Color(c);   // pale glass needs to sit deeper on a cream page
      switch (kind) {
        case 'solid': return lit
          ? new T.MeshPhysicalMaterial({ color: c, metalness: 0.1, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.16, envMapIntensity: lite ? 1.0 : 1.3 })
          : basicFill(c);
        case 'glass': return lit
          ? Object.assign(new T.MeshPhysicalMaterial({ color: glassC, metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: lite ? 1.1 : 1.5 }), { depthWrite: false })
          : Object.assign(basicFill(c), { depthWrite: false });
        case 'hot': return lit
          ? new T.MeshPhysicalMaterial({ color: 0xff6a3a, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, emissive: new T.Color(0xFF4A1C), emissiveIntensity: lite ? 0.6 : 1.0, envMapIntensity: 1 })
          : basicFill(0xFF4A1C);
        case 'glow': return new T.MeshBasicMaterial({ color: s ? col(0xFF4A1C, 2.4) : lite ? col(0xFF4A1C, 1.1) : new T.Color(0xFF4A1C) });
        case 'tex': return new T.MeshBasicMaterial({ map: o.map[look] || o.map.schematic });
        case 'edge': case 'rim': return s
          ? new T.LineBasicMaterial({ color: col(0x9fb6ff, 0.5), blending: T.AdditiveBlending, depthWrite: false })
          : new T.LineBasicMaterial({ color: lite ? 0x1a2233 : 0x16181A });
        case 'ribbon': return ribbonMat(look, o);
        default: throw new Error('scene-studio: unknown material kind ' + kind);
      }
    }

    /* ---- zones: one set piece per concept, laid along x; fades are per zone, dimming per role ---- */
    const zones = [];
    const ZBY = {};
    let curLook = 'studio', lookApplied = false;
    function newZone(name) {
      const group = new T.Group();
      const z = { name, idx: zones.length, group, objs: [], entries: [], labels: [], fade: 0, reveal: { value: 1 }, pulse: { value: -1 }, ox: 0, anchor: V3(0, 0, 0), tok: V3(0, 0, 0), ribbon: null };
      group.visible = false;
      scene.add(group); zones.push(z); ZBY[name] = z;
      return z;
    }
    function applyObj(obj) {
      const m = obj.userData.looks[curLook];
      if (m) obj.material = m;
      obj.userData.lookOn = Boolean(m);
      obj.visible = obj.userData.lookOn && !obj.userData.hide;
    }
    function setVis(obj, on) {
      obj.userData.hide = !on;
      obj.visible = Boolean(obj.userData.lookOn) && on;
    }
    /* role 'f' stays at full strength; role 'c' is the context the focus is dimmed against */
    function put(z, obj, kind, role, o = {}) {
      const looks = {};
      for (const look of LOOKS) {
        const m = makeMat(kind, look, o);
        if (!m) { looks[look] = null; continue; }
        m.transparent = true;   // fixed up front: flipping it later would rebuild the shader program
        const base = o.a ?? (kind === 'rim' ? (look === 'studio' ? 0.35 : 0.45) : (kind === 'edge' ? (look === 'studio' ? 0.4 : look === 'lite' ? 0.7 : 1) : 1));
        z.entries.push({ mat: m, base, dw: m.depthWrite, role, k: 1, uni: Boolean(m.isShaderMaterial) });
        looks[look] = m;
      }
      obj.userData.looks = looks;
      if (!obj.parent) z.group.add(obj);
      z.objs.push(obj);
      applyObj(obj);
      return obj;
    }

    /* Instanced boxes with their ink edges kept in step, so animated sets outline correctly in schematic. */
    const M4 = new T.Matrix4(), Q0 = new T.Quaternion(), PV = new T.Vector3(), SV = new T.Vector3();
    const WHITE = new T.Color(1, 1, 1), TMPC = new T.Color();
    const edgeCache = new Map();
    function edgeBase(geo, key, ang) {
      if (!edgeCache.has(key)) edgeCache.set(key, new T.EdgesGeometry(key === 'tile' ? TILE_BOX : geo, ang).attributes.position.array.slice());
      return edgeCache.get(key);
    }
    function makeSet(z, geo, key, max, kind, role, o = {}, edgeKind = 'edge') {
      const mesh = new T.InstancedMesh(geo, PLACE, max);
      mesh.count = 0; mesh.frustumCulled = false;
      if (o.colors) mesh.setColorAt(0, WHITE);
      const base = edgeBase(geo, key, key === 'box' ? 1 : 40);
      const arr = new Float32Array(max * base.length);
      const eg = new T.BufferGeometry();
      eg.setAttribute('position', new T.BufferAttribute(arr, 3));
      eg.setDrawRange(0, 0);
      const lines = new T.LineSegments(eg, PLACE_LINE);
      lines.frustumCulled = false;
      put(z, mesh, kind, role, o);
      put(z, lines, edgeKind, role);
      const nv = base.length / 3;
      return {
        mesh, lines, count: 0,
        set(i, x, y, zz, sx, sy, sz, color) {
          M4.compose(PV.set(x, y, zz), Q0, SV.set(sx, sy, sz));
          mesh.setMatrixAt(i, M4);
          const off = i * base.length;
          for (let q = 0; q < base.length; q += 3) {
            arr[off + q] = base[q] * sx + x; arr[off + q + 1] = base[q + 1] * sy + y; arr[off + q + 2] = base[q + 2] * sz + zz;
          }
          if (color !== undefined) mesh.setColorAt(i, color);
        },
        commit(n) {
          this.count = n; mesh.count = n;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          eg.attributes.position.needsUpdate = true;
          eg.setDrawRange(0, n * nv);
        }
      };
    }

    function rectLines(x0, y0, x1, y1, zz) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([x0, y0, zz, x1, y0, zz, x1, y0, zz, x1, y1, zz, x1, y1, zz, x0, y1, zz, x0, y1, zz, x0, y0, zz], 3));
      return new T.LineSegments(g, PLACE_LINE);
    }
    function tile(z, hot, role = 'f') {
      const m = new T.Mesh(TILE, PLACE);
      const e = new T.LineSegments(TILE_EDGES, PLACE_LINE);
      m.add(e);
      put(z, m, hot ? 'hot' : 'glass', role, hot ? {} : { s: 0xdfe5ee, p: 0xFBFAF6 });
      put(z, e, 'edge', role);
      return m;
    }
    function textured(z, w, h, role, map, rep) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), PLACE);
      if (rep) for (const m of Object.values(map)) m.repeat.set(w * rep, h * rep);
      return put(z, m, 'tex', role, { map });
    }
    function dataTex(w, h, fn, repeat, smooth) {
      const d = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(fn(x, y), (y * w + x) * 4);
      const t = new T.DataTexture(d, w, h, T.RGBAFormat);
      t.colorSpace = T.SRGBColorSpace;
      t.magFilter = smooth ? T.LinearFilter : T.NearestFilter; t.minFilter = smooth ? T.LinearFilter : T.NearestFilter;
      if (repeat) { t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping; }
      t.needsUpdate = true;
      return t;
    }
    function curve(a, c, b, n = 26) {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, u = 1 - t;
        out.push(V3(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, u * u * a.z + 2 * u * t * c.z + t * t * b.z));
      }
      return out;
    }

    /* ---- ribbons ---- */
    /* kinds: 0 attention-blue, 1 token-orange, 2 thin mix, 3 thread. d0..d1 is the slice of uReveal the path draws in. */
    function setPaths(z, paths) {
      if (!z.ribbon) {
        z.ribbon = new T.Mesh(new T.BufferGeometry(), PLACE);
        z.ribbon.frustumCulled = false; z.ribbon.renderOrder = 3;
        put(z, z.ribbon, 'ribbon', 'f', { reveal: z.reveal, pulse: z.pulse });
      }
      z.ribbon.geometry.dispose();
      z.ribbon.geometry = ribbonGeometry(paths);
      setVis(z.ribbon, paths.length > 0);
    }

    /* ---- labels: canvas chips as screen-sized sprites ---- */
    const labelOn = typeof document !== 'undefined';
    function chip(text, look, tag, hot) {
      const F = LABEL_FONT, font = `${tag ? 'italic 600' : '600'} ${F}px ${FONT}`;
      const c = document.createElement('canvas');
      const g = c.getContext('2d');
      g.font = font;
      const w = Math.ceil(g.measureText(text).width + F * 1.1), h = Math.round(F * 1.65);
      c.width = w; c.height = h;
      g.font = font;
      const s = look === 'studio', r = h * 0.28, x0 = 2, y0 = 2, x1 = w - 2, y1 = h - 2;
      g.beginPath();
      g.moveTo(x0 + r, y0); g.arcTo(x1, y0, x1, y1, r); g.arcTo(x1, y1, x0, y1, r); g.arcTo(x0, y1, x0, y0, r); g.arcTo(x0, y0, x1, y0, r); g.closePath();
      g.fillStyle = s ? 'rgba(8,10,14,0.94)' : 'rgba(251,250,246,0.97)'; g.fill();
      g.lineWidth = hot ? 5 : 3;
      g.strokeStyle = hot ? '#FF4A1C' : tag ? (s ? '#FFB35C' : '#855D14') : (s ? 'rgba(255,255,255,0.42)' : 'rgba(22,24,26,0.7)');
      if (tag) g.setLineDash([10, 7]);
      g.stroke();
      g.fillStyle = tag ? (s ? '#FFC987' : '#6b4a10') : (s ? '#F6F8FB' : '#101214');
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 1);
      return c;
    }
    function addLabel(z, text, pos, o = {}) {
      const L = { z, text: '', pos: V3(pos[0], pos[1], pos[2]), pri: o.pri ?? 0, tag: Boolean(o.tag), hot: Boolean(o.hot), cx: o.cx ?? 0.5, cy: o.cy ?? 0.5, on: true, ar: 4, ch: 1, spr: null, mats: {}, entries: [] };
      if (!labelOn) return L;
      L.spr = new T.Sprite(PLACE);
      L.spr.renderOrder = 50; L.spr.position.copy(L.pos); L.spr.center.set(L.cx, L.cy);
      for (const look of LOOKS) {
        const m = new T.SpriteMaterial({ sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true });
        L.mats[look] = m;
        const e = { mat: m, base: o.role === 'c' ? 0.82 : 1, dw: false, role: 'f', k: 1, uni: false };   // context chips stay readable: lighter, never dimmed to the context level
        L.entries.push(e); z.entries.push(e);
      }
      L.spr.userData.looks = L.mats;
      z.group.add(L.spr); z.objs.push(L.spr); z.labels.push(L);
      setText(L, text);
      applyObj(L.spr);
      return L;
    }
    function setText(L, text) {
      if (!L.spr || text === L.text) return;
      L.text = text;
      for (const look of LOOKS) {
        const canvas = chip(text, look, L.tag, L.hot);
        const m = L.mats[look];
        m.map?.dispose();
        m.map = new T.CanvasTexture(canvas);
        m.map.colorSpace = T.SRGBColorSpace; m.map.generateMipmaps = false; m.map.minFilter = T.LinearFilter;
        m.needsUpdate = true;
        L.ar = canvas.width / canvas.height; L.ch = canvas.height;
      }
      L.dirty = true;
    }
    function moveLabel(L, x, y, zz) { L.pos.set(x, y, zz); L.spr?.position.copy(L.pos); }
    function showLabel(L, on, alpha = 1) {
      L.on = on;
      for (const e of L.entries) e.k = alpha;
    }

    /* ---------------- zone builders ---------------- */
    const tagText = (id) => BEAT_BY_ID[id].tags[0];

    /* Rule for every builder: the picture is complete at localT 0. localT only adds emphasis (a travelling
       pulse on the links, a bead that climbs, a copy that slides); nothing appears because of it. */
    function buildEmbed() {
      const z = newZone('embed');
      const TW = 8.6, TH = 3.6, TX = 1.2, TY = 2.2, SY = -3.2, N = 32;
      const cells = {
        studio: dataTex(64, 28, (x, y) => { const v = 118 + 70 * hash(x * 1.7 + y * 9.3) + 12 * Math.sin(y * 1.1); return [v * 0.8, v * 0.95, Math.min(255, v * 1.3), 255]; }),
        lite: dataTex(64, 28, (x, y) => { const v = 150 + 70 * hash(x * 1.7 + y * 9.3) + 12 * Math.sin(y * 1.1); return [v * 0.52, v * 0.68, Math.min(255, v * 1.02), 255]; }),
        schematic: dataTex(64, 28, (x, y) => { const v = 196 + 38 * hash(x * 1.7 + y * 9.3); return [v, v, v - 4, 255]; })
      };
      textured(z, TW, TH, 'f', cells).position.set(TX, TY, -0.08);
      put(z, rectLines(TX - TW / 2, TY - TH / 2, TX + TW / 2, TY + TH / 2, -0.07), 'rim', 'c');
      const slot = new T.Mesh(BOX, PLACE); slot.scale.set(TW + 0.3, 3.0, 0.08); slot.position.set(TX, SY, -0.12);
      put(z, slot, 'solid', 'c', { s: 0x262c36, p: 0xECEAE3 });
      put(z, rectLines(TX - TW / 2 - 0.15, SY - 1.5, TX + TW / 2 + 0.15, SY + 1.5, -0.07), 'rim', 'c');
      const mark = new T.Mesh(BOX, PLACE); mark.scale.set(TW, 0.08, 0.06); put(z, mark, 'glow', 'f');
      const row = new T.Mesh(BOX, PLACE); put(z, row, 'glow', 'f');
      const tk = tile(z, true); tk.scale.setScalar(1.5); tk.position.set(-4.35, TY, 0.1);
      const strip = makeSet(z, BOX, 'box', N, 'hot', 'f');
      const hv = Array.from({ length: N }, (_, i) => (hash(i * 3.1 + 2) > 0.5 ? 1 : -1) * (0.45 + 0.95 * hash(i * 1.9 + 7)));
      for (let i = 0; i < N; i++) strip.set(i, TX - TW / 2 + (i + 0.5) * TW / N, SY + hv[i] / 2, 0.1, TW / N * 0.78, Math.abs(hv[i]), 0.2);
      strip.commit(N);
      const lblChip = addLabel(z, '', [-4.35, TY - 0.7, 0.1], { cy: 1 });
      addLabel(z, `embedding table · ${fmt(spec.vocab)} × ${fmt(spec.width)}`, [TX - TW / 2, TY - TH / 2 - 0.55, 0], { cx: 0, cy: 1 });
      addLabel(z, `a vector of ${fmt(spec.width)} numbers`, [TX - TW / 2, SY - 1.62, 0], { cx: 0, cy: 1 });
      addLabel(z, tagText('embed'), [TX + TW / 2, TY + TH / 2 + 0.12, 0], { cx: 1, cy: 0, tag: true });
      let yRow = TY;
      z.layout = (t) => {
        yRow = clamp(TY + TH / 2 - (t.id / spec.vocab) * TH - 0.06, TY - TH / 2 + 0.06, TY + TH / 2 - 0.06);
        setText(lblChip, t.idKnown ? `“${t.spaced}” · ID ${t.id}` : `“${t.spaced}”`);
        setPaths(z, [{ pts: curve(V3(-3.55, TY, 0.1), V3(-3.3, (TY + yRow) / 2, 0.2), V3(TX - TW / 2, yRow, 0.1)), kind: 1, w: 1 }]);
        mark.position.set(TX, yRow, 0);
        z.tok.set(-4.35, TY, 0.1);
        z.anchor.set(TX - TW / 2 + 0.3, TY + TH / 2 + 0.45, 0.1);   // just above the table so the pin never sits on its edge
      };
      z.pose = (tm, beat, token, directed) => {
        const slide = directed ? ease(span(tm, .29, .81)) : ease(span(tm, 0.1, 0.9));
        row.position.set(TX, yRow + (SY - yRow) * slide, 0.1 + 0.5 * slide);
        z.subject = row.position;
        row.scale.set(TW, 0.1 * (1 - slide) + 1e-3, 0.12);
        setVis(row, slide > 0.02 && slide < 0.98);
        z.pulse.value = tm;
      };
      z.view = () => ({ min: [-5.7, -5.9, -0.5], max: [5.9, TY + TH / 2 + 3.4, 0.7], az: -7, el: 9, margin: 1.06 });
      return z;
    }

    function buildAttend() {
      const z = newZone('attend');
      const ROW = -2.0, MAXN = 9;
      const earlier = makeSet(z, TILE, 'tile', MAXN, 'glass', 'f', { s: 0xdfe5ee, p: 0xFBFAF6 });
      const later = makeSet(z, TILE, 'tile', MAXN, 'glass', 'c', { s: 0xdfe5ee, p: 0xFBFAF6, a: 0.7 });
      const me = tile(z, true);
      const hatch = {
        studio: dataTex(64, 64, (x, y) => ((x + y) % 24 < 8 ? [196, 210, 240, 190] : [11, 13, 17, 120]), true, true),
        schematic: dataTex(64, 64, (x, y) => ((x + y) % 24 < 8 ? [22, 24, 26, 150] : [251, 250, 246, 140]), true, true)
      };
      const mask = textured(z, 1, 1, 'f', hatch);
      const words = Array.from({ length: MAXN }, () => addLabel(z, '', [0, 0, 0], { cy: 1 }));
      const maskLabel = addLabel(z, 'later tokens hidden', [0, 0, 0], { cy: 0 });
      const tagLabel = addLabel(z, tagText('attend'), [0, 0, 0], { cx: 1, cy: 1, tag: true });
      let n = 0, f = 0, P = 1.55, TS = 1.25, TOP = 0;
      z.layout = (t) => {
        f = t.f; n = t.words.length + t.future.length;
        P = Math.min(1.55, 8.4 / n); TS = P / 1.24; TOP = ROW + 0.18 * TS + 0.06;
        me.scale.setScalar(TS);
        const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * P);
        const all = t.words.concat(t.future);
        let e = 0, l = 0;
        for (let i = 0; i < n; i++) {
          if (i < f) earlier.set(e++, xs[i], ROW, 0, TS, TS, TS);
          else if (i > f) later.set(l++, xs[i], ROW, 0, TS, TS, TS);
        }
        earlier.commit(e); later.commit(l);
        me.position.set(xs[f], ROW, 0.05);
        words.forEach((L, i) => {
          if (i >= n) { showLabel(L, false); return; }
          showLabel(L, true, i > f ? 0.8 : 1); setText(L, all[i]); moveLabel(L, xs[i], ROW - 0.5 - (i % 2) * 1.45, 0.3);   // odd words drop a row so neighbours never overlap
        });
        const lx0 = xs[Math.min(n - 1, f + 1)] - P / 2, lx1 = xs[n - 1] + P / 2, mw = lx1 - lx0;
        mask.scale.set(mw, 1.15, 1); mask.position.set((lx0 + lx1) / 2, ROW, 0.45);
        for (const m of Object.values(hatch)) m.repeat.set(mw, 1.15);
        moveLabel(maskLabel, (lx0 + lx1) / 2, ROW + 1.25, 0.3);
        moveLabel(tagLabel, lx1, ROW - 3.5, 0.3);
        const wts = attnWeights(f, t.id), wmax = Math.max(...wts);
        const paths = [];
        for (let j = f; j >= 0; j--) {
          const s = f - j;
          const a = V3(xs[f] - 0.22, TOP, 0.1), b = V3(xs[j], TOP, 0.1);
          paths.push({ pts: curve(a, V3((a.x + b.x) / 2, TOP + (0.9 + s) * 1.6, 0.15 + 0.16 * s), b), kind: 0, w: wts[j] / wmax });
        }
        paths[0].pts = Array.from({ length: 33 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
          return V3(xs[f] + 0.42 + 0.3 * Math.cos(a), TOP + 0.34 + 0.34 * Math.sin(a), 0.1);
        });
        setPaths(z, paths);
        const peak = TOP + 0.72 + 0.8 * f;
        z.tok.set(xs[f], ROW, 0.05);
        z.anchor.set((xs[0] + xs[f] - 0.22) / 2, peak + 0.4, 0.2);
        z.bounds = { x0: xs[0] - 1.0, x1: xs[n - 1] + 1.0, y1: peak + 3.9 };
      };
      z.pose = (tm) => { z.pulse.value = tm; };
      z.view = () => ({ min: [z.bounds.x0, ROW - 4.9, -0.5], max: [z.bounds.x1, Math.max(z.bounds.y1, ROW + 3.4), 0.9], az: -8, el: 10, margin: 1.07 });
      return z;
    }

    function tracePulses(z, paths) {
      const markers = paths.map(() => {
        const dot = put(z, new T.Mesh(SPHERE, PLACE), 'glow', 'f');
        dot.scale.setScalar(.23);
        setVis(dot, false);
        return dot;
      });
      return (phase, active) => {
        for (let i = 0; i < markers.length; i++) {
          const p = paths[i].pts, dot = markers[i];
          const u = phase(i);
          setVis(dot, active && u > 0 && u < 1);
          if (!dot.visible) continue;
          const a = u * (p.length - 1), k = Math.floor(a);
          dot.position.copy(p[k]).lerp(p[k + 1], a - k);
        }
      };
    }

    function buildCompressed() {
      const z = newZone('compressed');
      const OLD = 24, G = 3, H = 8, NC = OLD / G, NH = OLD / H, ROW = -2.6, LC = 0.3, LH = 3.1, XR = 4.7, WP = 0.95;
      const old = makeSet(z, BOX, 'box', OLD, 'glass', 'f', { s: 0x8fa0c0, p: 0xE9E6DD, a: 0.75 });
      const win = makeSet(z, TILE, 'tile', 9, 'glass', 'f', { s: 0xdfe5ee, p: 0xFBFAF6 });
      const me = tile(z, true);
      const csa = makeSet(z, BOX, 'box', NC, 'glass', 'f', { s: 0xffffff, l: 0xffffff, p: 0xffffff, colors: true });
      const hca = makeSet(z, BOX, 'box', NH, 'glass', 'f', { s: 0x7a62d6, p: 0xE6DFF7 });
      const bracket = new T.Mesh(BOX, PLACE); put(z, bracket, 'glow', 'f');
      const lblWin = addLabel(z, `last ${spec.window} tokens, exact`, [0, 0, 0], { cx: 1, cy: 1 });
      const lblOld = addLabel(z, 'older context', [0, 0, 0], { cx: 0, cy: 0 });
      const lblC = addLabel(z, 'indexer-selected blocks', [0, 0, 0], { cx: 0, cy: 0 });
      const lblH = addLabel(z, 'tighter summaries', [0, 0, 0], { cx: 0, cy: 0 });
      const tag = addLabel(z, tagText('compressed'), [0, 0, 0], { cx: 0, cy: 1, tag: true });
      const chosen = new Set();
      const blue = { studio: 0x5d84e6, lite: 0x3f63c8, schematic: 0xDCE6FA }, warm = { studio: 0xff7a4d, lite: 0xff6a3a, schematic: 0xFFC9B3 };
      const tmp = new T.Color();
      let geom = null;
      z.recolor = () => {
        if (!geom) return;
        for (let b = 0; b < NC; b++) {
          csa.set(b, geom.x0 + (b * G + G / 2) * geom.pitch, LC, -0.3, geom.pitch * G - 0.06, 1.0, 0.5, tmp.setHex((chosen.has(b) ? warm : blue)[curLook]));
        }
        csa.commit(NC);
      };
      z.layout = (t) => {
        const nw = t.words.length;
        const xws = XR - (nw - 1) * WP - WP / 2 - 0.15, x0 = -8.4, x1 = xws - 0.55, pitch = (x1 - x0) / OLD;
        for (let i = 0; i < nw; i++) win.set(i, XR - (nw - 1 - i) * WP, ROW, 0, 0.82, 0.82, 0.82);
        win.commit(nw);
        me.scale.setScalar(0.82); me.position.set(XR, ROW, 0.05);
        chosen.clear();
        pickExperts(t.id, NC, 2).forEach((c) => chosen.add(c));
        geom = { x0, pitch };
        for (let i = 0; i < OLD; i++) old.set(i, x0 + (i + 0.5) * pitch, ROW + 0.1, 0, pitch * 0.8, 0.9, 0.5);
        old.commit(OLD);
        for (let h = 0; h < NH; h++) hca.set(h, x0 + (h * H + H / 2) * pitch, LH, -0.6, pitch * H - 0.1, 1.0, 0.5);
        hca.commit(NH);
        z.recolor();
        const w0 = xws, w1 = XR + WP / 2 + 0.1;
        bracket.position.set((w0 + w1) / 2, ROW - 0.62, 0.05); bracket.scale.set(w1 - w0, 0.06, 0.06);
        moveLabel(lblWin, w1, ROW - 0.74, 0.3);
        moveLabel(lblOld, x0, ROW + 0.75, 0.3);
        moveLabel(lblC, x0, LC + 0.75, 0.3); moveLabel(lblH, x0, LH + 0.75, 0.3);
        moveLabel(tag, x0, ROW - 0.55, 0.3);
        const paths = [], top = ROW + 0.3, from = V3(XR, top, 0.1);
        for (const b of chosen) {
          const bx = x0 + (b * G + G / 2) * pitch;
          paths.push({ pts: curve(from, V3((XR + bx) / 2 + 0.6, (top + LC) / 2 + 0.2, 0.6), V3(bx, LC - 0.5, 0.1)), kind: 1, w: 1 });
        }
        for (let h = 0; h < NH; h++) {
          const bx = x0 + (h * H + H / 2) * pitch;
          paths.push({ pts: curve(from, V3((XR + bx) / 2 + 1.6, (top + LH) / 2, -1.4), V3(bx, LH - 0.5, -0.5)), kind: 0, w: 0.7 });
        }
        setPaths(z, paths);
        if (!z.pulses) z.pulses = tracePulses(z, paths);
        else z.paths.splice(0, z.paths.length, ...paths);
        z.paths ??= paths;
        const targets = paths.slice(0, chosen.size).map(path => path.pts.at(-1));
        z.targets = { start: from, first: targets[0], last: targets.at(-1), summary: paths[chosen.size + 1].pts.at(-1) };
        z.tok.set(XR, ROW, 0.05);
        z.anchor.set(x1 + 0.8, LH + 0.6, -0.6);   // right of the lane's own label, with headroom above for the pin
      };
      z.pose = (tm, beat, token, directed) => {
        z.pulse.value = tm;
        z.pulses(i => i < chosen.size ? span(tm, .2 + i*.04, .54 + i*.04)
          : span(tm, .48 + (i-chosen.size)*.04, .76 + (i-chosen.size)*.04), directed);
      };
      z.view = () => ({ min: [geom.x0 - 0.4, -5.0, -1.0], max: [XR + 1.0, 7.3, 0.8], az: -8, el: 11, margin: 1.06 });
      return z;
    }

    function buildResidual() {
      const z = newZone('residual');
      const S = spec.streams, LP = 1.15, XC = -1.6, YB = -3.6, YT = 3.8, BX = 4.5, BY = 1.35;
      const lx = (s) => XC + (s - (S - 1) / 2) * LP;
      const lanes = makeSet(z, BOX, 'box', S, 'glass', 'f', { s: 0x9fb2d8, p: 0xE4E2DA, a: 0.85 });
      for (let s = 0; s < S; s++) lanes.set(s, lx(s), 0, -0.1, 0.44, YT - YB + 0.8, 0.14);
      lanes.commit(S);
      const block = new T.Mesh(BOX, PLACE); block.scale.set(2.9, 2.2, 1.0); block.position.set(BX, BY, 0);
      put(z, block, 'solid', 'f', { s: 0x5b6b86, p: 0xFBFAF6 });
      const be = new T.LineSegments(new T.EdgesGeometry(BOX), PLACE_LINE); be.scale.copy(block.scale); be.position.copy(block.position); put(z, be, 'edge', 'f');
      const beads = makeSet(z, SPHERE, 'sphere', S, 'glow', 'f');
      const plus = makeSet(z, BOX, 'box', S, 'hot', 'f');
      for (let s = 0; s < S; s++) plus.set(s, lx(s) + 0.16, 2.1, 0.12, 0.26, 0.26, 0.22);
      plus.commit(S);
      const paths = [];
      for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
        paths.push({ pts: curve(V3(lx(a), -2.5, 0.1), V3((lx(a) + lx(b)) / 2, -1.55, 0.2), V3(lx(b), -0.6, 0.1)), kind: 2, w: 0.6 });
      }
      paths.push({ pts: curve(V3(lx(S - 1) + 0.25, -0.25, 0.1), V3(BX - 1, -0.25, 0.2), V3(BX - 1.45, BY - 0.3, 0.2)), kind: 0, w: 0.9 });
      for (let s = 0; s < S; s++) {
        paths.push({ pts: curve(V3(BX - 1.45, BY + 0.55, 0.2), V3((BX + lx(s)) / 2, 2.9 + 0.2 * s, 0.25), V3(lx(s) + 0.1, 2.1, 0.12)), kind: 1, w: 0.8 });
      }
      z.block = block.position;
      z.merge = V3(XC, 2.1, .12);
      const pulses = tracePulses(z, paths.slice(S * S));
      z.layout = () => { setPaths(z, paths); z.anchor.set(XC, YT + 0.5, 0.1); };
      addLabel(z, `${S} streams × ${fmt(spec.width)} numbers`, [lx(0) - 0.3, YB - 0.1, 0.3], { cx: 0, cy: 1 });
      addLabel(z, 'learned mixing', [lx(S - 1) + 0.6, -2.3, 0.3], { cx: 0, cy: 0.5 });
      addLabel(z, 'attention or experts', [BX, BY - 1.35, 0.3], { cx: 0.5, cy: 1, role: 'c' });
      addLabel(z, 'adds back', [BX - 1.0, BY + 1.25, 0.3], { cx: 0, cy: 0 });
      z.pose = (tm, beat, token, directed) => {
        pulses(i => i === 0 ? span(tm, .36, .55) : span(tm, .56, .77), directed);
        const y = YB + 0.5 + (YT - YB - 1.4) * ease(tm);
        for (let s = 0; s < S; s++) beads.set(s, lx(s), y, 0.12, 0.36, 0.36, 0.36);
        beads.commit(S);
        z.pulse.value = tm;
        z.tok.set(XC, y, 0.12);
      };
      z.view = () => ({ min: [lx(0) - 0.9, YB - 0.9, -0.6], max: [BX + 2.0, YT + 4.2, 0.8], az: -8, el: 8, margin: 1.05 });
      return z;
    }

    function buildRoute() {
      const z = newZone('route');
      const E = spec.routed, A = spec.active;
      const C = Math.ceil(Math.sqrt(E * 1.5)), R = Math.ceil(E / C), PITCH = 0.31, CS = PITCH * 0.76;
      const WX = 2.5, WY = 0.5;
      const wall = new T.Group(); wall.position.set(WX, WY, -0.6); wall.rotation.y = -0.2; wall.updateMatrix(); z.group.add(wall);
      const cells = makeSet(z, BOX, 'box', E, 'solid', 'c', { s: 0xffffff, p: 0xffffff, colors: true }, 'rim');
      const lit = makeSet(z, BOX, 'box', A, 'glow', 'f');
      for (const o of [cells.mesh, cells.lines, lit.mesh, lit.lines]) { z.group.remove(o); wall.add(o); }
      const cellPos = [];
      for (let k = 0; k < E; k++) cellPos.push([((k % C) - (C - 1) / 2) * PITCH, (Math.floor(k / C) - (R - 1) / 2) * PITCH]);
      const router = new T.Mesh(BOX, PLACE); router.scale.set(1.1, 1.6, 0.5); router.position.set(-2.7, 0.3, 0.3);
      put(z, router, 'solid', 'f', { s: 0x4a5464, p: 0xFBFAF6 });
      const re = new T.LineSegments(new T.EdgesGeometry(BOX), PLACE_LINE); re.scale.copy(router.scale); re.position.copy(router.position); put(z, re, 'edge', 'f');
      const sh = new T.Mesh(BOX, PLACE); sh.scale.set(1.0, 1.0, 0.4); sh.position.set(-2.7, -4.0, 0.3); put(z, sh, 'glow', 'f');
      const she = new T.LineSegments(new T.EdgesGeometry(BOX), PLACE_LINE); she.scale.copy(sh.scale); she.position.copy(sh.position); put(z, she, 'edge', 'f');
      const bead = new T.Mesh(SPHERE, PLACE); bead.scale.setScalar(0.5); bead.position.set(-5.4, 0.3, 0.3); put(z, bead, 'glow', 'f');
      addLabel(z, `${A} of ${E} routed experts`, [WX + (C * PITCH) / 2, WY - (R * PITCH) / 2 - 0.15, 0], { cx: 1, cy: 1 });
      addLabel(z, `${spec.shared} shared expert, always runs`, [-2.0, -4.0, 0.3], { cx: 0, cy: 0.5 });
      addLabel(z, tagText('route'), [-2.0, -4.65, 0.3], { cx: 0, cy: 1, tag: true });
      addLabel(z, 'router', [-2.7, -0.62, 0.3], { cy: 1 });
      let picks = [], score = [];
      const lo = { studio: new T.Color(0x2a303c), lite: new T.Color(0xc2c9d6), schematic: new T.Color(0xFBFAF6) }, hi = { studio: new T.Color(0x6f95ff), lite: new T.Color(0x5d84e6), schematic: new T.Color(0x9db8f0) };
      z.recolor = () => {
        if (!score.length) return;
        for (let k = 0; k < E; k++) {
          TMPC.copy(lo[curLook]).lerp(hi[curLook], score[k] * 0.4);
          cells.set(k, cellPos[k][0], cellPos[k][1], 0, CS, CS, 0.07, TMPC);
        }
        cells.commit(E);
      };
      z.layout = (t) => {
        picks = pickExperts(t.id, E, A);
        score = Array.from({ length: E }, (_, k) => hash(k * 1.37 + t.id * 0.011));
        z.recolor();
        picks.forEach((k, i) => lit.set(i, cellPos[k][0], cellPos[k][1], 0.08, CS * 2.1, CS * 2.1, 0.16));
        lit.commit(picks.length);
        const paths = [], start = V3(-2.1, 0.3, 0.3);
        picks.forEach((k, i) => {
          const e = V3(cellPos[k][0], cellPos[k][1], 0.2).applyMatrix4(wall.matrix);
          paths.push({ pts: curve(start, V3((start.x + e.x) / 2, (start.y + e.y) / 2 + 0.9 + 0.12 * i, 1.1), e), kind: 1, w: 0.8 });
        });
        paths.push({ pts: curve(V3(-2.7, -0.55, 0.3), V3(-2.7, -1.9, 0.3), V3(-2.7, -3.45, 0.3)), kind: 1, w: 1 });
        paths.push({ pts: curve(V3(-5.0, 0.3, 0.3), V3(-4.0, 0.3, 0.3), V3(-3.3, 0.3, 0.3)), kind: 1, w: 1 });
        setPaths(z, paths);
        z.tok.copy(bead.position);
        z.anchor.set(-3.4, 1.6, 0.3);
      };
      z.pose = (tm) => { z.pulse.value = tm; };
      z.view = () => ({ min: [-6.2, -6.0, -0.6], max: [6.5, 4.4, 1.0], az: -6, el: 7, margin: 1.05 });
      return z;
    }

    function buildTower() {
      const z = newZone('tower');
      const L = spec.layers, DY = 0.13, SLAB = 0.1, W = 6, D = 2.2, K = 14, RX = 3.95, H = (L - 1) * DY;
      const slabs = makeSet(z, BOX, 'box', L, 'solid', 'f', { s: 0xffffff, p: 0xffffff, colors: true }, 'rim');
      const cells = makeSet(z, BOX, 'box', L * K, 'solid', 'f', { s: 0xffffff, p: 0xffffff, colors: true }, 'rim');
      const rod = new T.Mesh(BOX, PLACE); rod.scale.set(0.3, H + 0.7, 0.3); rod.position.set(RX, H / 2, 0.9);
      put(z, rod, 'glass', 'f', { s: 0x9fb2d8, p: 0xE4E2DA, a: 0.8 });
      const rail = new T.Mesh(BOX, PLACE); rail.scale.set(0.1, H, 0.1); rail.position.set(RX, H / 2, 0.9); put(z, rail, 'glow', 'f');
      const fill = new T.Mesh(BOX, PLACE); put(z, fill, 'glow', 'f');
      const stubs = makeSet(z, BOX, 'box', L, 'hot', 'f', {}, 'rim');
      const flow = makeSet(z, SPHERE, 'sphere', 5, 'glow', 'f');
      const bead = new T.Mesh(SPHERE, PLACE); bead.scale.setScalar(0.5); put(z, bead, 'glow', 'f');
      const lock = new T.Group(); lock.position.set(-5.2, H / 2, 0.3); lock.visible = false; z.group.add(lock);
      const lockBody = new T.Mesh(BOX, PLACE); lockBody.scale.set(1.5, 1.2, 0.5); lockBody.position.y = -0.3;
      const lockArc = new T.Mesh(new T.TorusGeometry(0.46, 0.11, 8, 20, Math.PI), PLACE); lockArc.position.y = 0.3;
      const lbe = new T.LineSegments(new T.EdgesGeometry(BOX), PLACE_LINE); lbe.scale.copy(lockBody.scale); lbe.position.copy(lockBody.position);
      put(z, lockBody, 'solid', 'f', { s: 0xcfe3ff, l: 0x7f95b8, p: 0xE4E2DA }); lock.add(lockBody);
      put(z, lockArc, 'solid', 'f', { s: 0xcfe3ff, l: 0x7f95b8, p: 0x5E6268 }); lock.add(lockArc);
      put(z, lbe, 'edge', 'f'); lock.add(lbe);
      const lblA = addLabel(z, `${L} distinct layers`, [-3.3, H * 0.62, 1.1], { cx: 1, cy: 0.5 });
      const lblB = addLabel(z, 'added back after every layer', [RX + 0.2, H * 0.22, 1.0], { cx: 1, cy: 0.5 });
      const lblC = addLabel(z, 'weights fixed', [-5.2, H / 2 + 1.25, 0.3], { cx: 0.5, cy: 0 });
      z.lock = lock.position;
      z.frost = 0; z.frostGoal = 0;
      const ice = { studio: new T.Color(0x9bb8d8), lite: new T.Color(0x9bb8d8), schematic: new T.Color(0xdde8f5) };
      const pal = { studio: [0x4f7cff, 0x2fbfa3, 0xe0a83e, 0x9b7bff], lite: [0x4f7cff, 0x2fbfa3, 0xe0a83e, 0x9b7bff], schematic: [0x1E4EC8, 0x1C6B4C, 0x855D14, 0x6a4cc4] };
      const c1 = new T.Color(), c2 = new T.Color();
      z.recolor = () => {
        const fr = z.frost, s = curLook !== 'schematic';
        for (let l = 0; l < L; l++) {
          const v = 0.7 + 0.3 * hash(l * 2.3);
          c1.setHex(s ? 0x2b3039 : 0xFBFAF6).offsetHSL(0.012 * Math.sin(l * 0.9), 0, (s ? 0.05 : -0.02) * (hash(l * 7.7) - 0.4)).multiplyScalar(v + 0.3);
          c1.lerp(ice[curLook], fr * 0.75);
          slabs.set(l, 0, l * DY, 0, W, SLAB, D, c1);
          for (let k = 0; k < K; k++) {
            const wk = 0.12 + 0.2 * hash(l * 17.1 + k * 3.3);
            c2.setHex(pal[curLook][Math.floor(hash(l * 31.7 + k * 1.9) * 4)]).lerp(ice[curLook], fr);
            cells.set(l * K + k, -2.6 + k * 0.4, l * DY, D / 2 + 0.03, wk, SLAB * 0.62, 0.07, c2);
          }
        }
        slabs.commit(L); cells.commit(L * K);
        lock.scale.setScalar(Math.max(1e-3, fr)); lock.visible = fr > 0.02;
        showLabel(lblC, fr > 0.5, fr); showLabel(lblA, fr < 0.5, 1 - fr);
      };
      z.layout = () => { z.recolor(); z.lastKey = ''; };
      z.pose = (tm, beat, token, directed) => {
        const frozen = beat === 'frozen';
        const key = z.frost + '|' + curLook;
        if (z.lastKey !== key) { z.recolor(); z.lastKey = key; }
        const y = frozen ? 0 : ease(tm) * H;
        bead.position.set(RX, y, 0.9); setVis(bead, !frozen);
        fill.position.set(RX, y / 2, 0.9); fill.scale.set(0.26, Math.max(y, 1e-3), 0.26); setVis(fill, !frozen && y > 0.05);
        for (let l = 0; l < L; l++) {
          const dist = (y - l * DY) / DY;
          const pulse = frozen ? 0.6 : 0.55 + (dist >= 0 ? 0.45 * Math.exp(-dist / 3) : 0);
          stubs.set(l, W / 2 + 0.4, l * DY, 0.9, 0.8, 0.05 * pulse + 1e-3, 0.05 * pulse + 1e-3);
        }
        stubs.commit(L);
        for (let i = 0; i < 5; i++) flow.set(i, RX, ((tm + i / 5) % 1) * H, 0.9, 0.34, 0.34, 0.34);
        flow.commit(frozen ? 5 : 0);
        showLabel(lblB, true, 1);
        setText(lblB, frozen ? 'activations still flow through' : 'added back after every layer');
        z.tok.set(RX, frozen ? (directed ? tm : tm % 1) * H : y, 0.9);
        z.anchor.set(0, H + 0.25, D / 2);
      };
      z.view = (beat) => ({ min: [beat === 'frozen' ? -6.8 : -4.6, -0.5, -1.2], max: [5.6, H + 1.9, 1.4], az: -14, el: 18, margin: 1.04 });
      return z;
    }

    function buildPredict() {
      const z = newZone('predict');
      const NB = 56, BW = 0.115, PITCH = 0.155, BASE = -0.55, MAXH = 3.7, X0 = -((NB - 1) * PITCH) / 2 + 0.3, XE = X0 + (NB - 1) * PITCH;
      const head = new T.Mesh(BOX, PLACE); head.scale.set(NB * PITCH + 0.8, 0.22, 1.9); head.position.set(0.3, BASE - 0.2, 0);
      put(z, head, 'solid', 'c', { s: 0x4a5464, p: 0xECEAE3 });
      const he = new T.LineSegments(new T.EdgesGeometry(BOX), PLACE_LINE); he.scale.copy(head.scale); he.position.copy(head.position); put(z, he, 'edge', 'c');
      const bars = makeSet(z, BOX, 'box', NB, 'solid', 'f', { s: 0xffffff, p: 0xffffff, colors: true });
      const vec = makeSet(z, BOX, 'box', 18, 'hot', 'f');
      const halo = new T.Mesh(BOX, PLACE); put(z, halo, 'glow', 'f');
      // the small extra head behind the main one: a faint plate and a short row of bars
      const DY2 = BASE + 1.45, DZ = -2.4, DN = 14;
      const dhead = new T.Mesh(BOX, PLACE); dhead.scale.set(DN * 0.26 + 0.5, 0.14, 1.2); dhead.position.set(XE - 1.9, DY2 - 0.1, DZ);
      put(z, dhead, 'solid', 'c', { s: 0x4a5464, p: 0xECEAE3 });
      const dbars = makeSet(z, BOX, 'box', DN, 'solid', 'c', { s: 0xffffff, p: 0xffffff, colors: true });
      const lblWin = addLabel(z, '', [0, 0, 0.3], { cx: 1, cy: 0.5, hot: true });   // orange-ringed: it names the bar that wins
      addLabel(z, `${fmt(spec.vocab)} scores, one per token`, [XE, BASE - 0.55, 0.3], { cx: 1, cy: 1 });
      addLabel(z, tagText('predict'), [XE, BASE - 1.6, 0.3], { cx: 1, cy: 1, tag: true });
      // the cluster at lower left is the one vector the last layer hands the head; the head turns it into the scores
      addLabel(z, 'final vector into the head', [-5.1, -3.3, 0.3], { cx: 0, cy: 1 });
      addLabel(z, 'illustrative values', [-5.1, -4.25, 0.3], { cx: 0, cy: 1, tag: true });
      addLabel(z, 'draft head: token after next', [XE - 1.9, DY2 - 0.3, DZ], { cx: 0.5, cy: 1, role: 'c' });   // under its plate, clear of the pin
      let scores = [], wx = X0, wh = MAXH, dsc = [];
      z.recolor = () => {
        if (!scores.length) return;
        const s = curLook === 'studio', lt = curLook === 'lite';
        for (let r = 0; r < NB; r++) {
          const h = Math.max(1e-3, scores[r] * MAXH), x = X0 + r * PITCH, w = r === 0;
          bars.set(r, x, BASE + h / 2, 0, w ? BW * 1.3 : BW, h, w ? 0.3 : 0.2, TMPC.setHex(w ? 0xFF4A1C : (s ? 0x9db8ff : lt ? 0x3f63c8 : 0x5E6268)));
        }
        bars.commit(NB);
        for (let i = 0; i < DN; i++) {
          const h = 0.25 + 0.9 * dsc[i];
          dbars.set(i, XE - 1.9 + (i - (DN - 1) / 2) * 0.26, DY2 + h / 2, DZ, 0.18, h, 0.2, TMPC.setHex(i === 0 ? (s ? 0xffa27d : 0xE2421A) : (s ? 0x7d8fb8 : lt ? 0x6b7fb0 : 0x8a8f96)));
        }
        dbars.commit(DN);
      };
      z.layout = (t) => {
        scores = vocabScores(NB, t.id);
        dsc = vocabScores(DN, t.id + 5);
        wh = scores[0] * MAXH;
        setText(lblWin, `“${t.next || '…'}”`);
        moveLabel(lblWin, wx - 0.22, BASE + wh * 0.6, 0.3);   // left of the winner: nothing else lives there
        halo.position.set(wx, BASE + wh / 2, 0); halo.scale.set(BW * 1.3 + 0.1, wh + 0.1, 0.12);
        setPaths(z, [{ pts: curve(V3(-3.9, -2.4, 0.1), V3(-3.9, -1.5, 0.2), V3(-3.3, BASE - 0.1, 0.2)), kind: 1, w: 1 }]);
        for (let i = 0; i < 18; i++) vec.set(i, -5.1 + i * 0.16, -2.7 + (hash(i * 2.9 + 1) - 0.4) * 0.45, 0.1, 0.11, 0.2 + 0.9 * hash(i * 2.9 + 1), 0.15);
        vec.commit(18);
        z.recolor();
        z.tok.set(-3.9, -2.4, 0.1);
        z.anchor.set(wx, BASE + wh + 0.05, 0.2);
      };
      z.pose = (tm) => { z.pulse.value = tm; };
      z.view = () => ({ min: [-7.2, -5.3, -0.8], max: [5.2, MAXH + BASE + 2.5, 0.8], az: -7, el: 9, margin: 1.05 });
      return z;
    }

    buildEmbed(); buildAttend(); buildCompressed(); buildResidual(); buildRoute(); buildTower(); buildPredict();

    /* ---------------- look, labels, camera ---------------- */
    function setLook(look) {
      curLook = look; lookApplied = true;
      scene.background = BG[look];
      scene.environment = look !== 'schematic' ? studioEnv() : null;
      lights.forEach((l) => { l.visible = look !== 'schematic'; });
      for (const z of zones) for (const o of z.objs) applyObj(o);
      for (const z of zones) if (z.recolor) z.recolor();
      lastScaleKey = '';
    }
    let curTok = null, lastScaleKey = '';
    function relayoutAll(t) {
      for (const z of zones) if (z.layout) z.layout(t);
      curTok = t;
    }

    function applyFades(z) {
      const ctx = DIM[curLook];
      for (const e of z.entries) {
        const f = z.fade * (e.role === 'c' ? ctx : 1) * e.k;
        if (e.uni) e.mat.uniforms.uAlpha.value = e.base * f;
        else { e.mat.opacity = e.base * f; e.mat.depthWrite = e.dw && f > 0.98; }
      }
    }
    function scaleLabels(viewportWidth, vh) {
      const fontPx = clamp(viewportWidth * 0.034, 12.5, 15);
      const key = [Math.round(vh), fontPx.toFixed(2), viewportWidth >= 520].join('|');
      const k = (2 * TAN) / vh, narrow = viewportWidth < 520;
      for (const z of zones) {
        for (const L of z.labels) {
          if (!L.spr) continue;
          const h = (L.ch * fontPx / LABEL_FONT) * k;
          L.spr.scale.set(h * L.ar, h, 1);
          setVis(L.spr, L.on && !(narrow && L.pri > 0));
        }
      }
      lastScaleKey = key;
    }

    /* keep every chip of the shown zone inside the frame: slide its anchor point along the chip instead of moving the chip's target */
    const CLAMP_PAD = 0.02, CP = new T.Vector3();
    function clampLabels(zone, aspect) {
      for (const L of zone.labels) {
        if (!L.spr || !L.spr.visible) continue;
        CP.copy(L.pos); CP.x += zone.ox; CP.project(camera);
        const wN = L.spr.scale.x / (2 * TAN * aspect) * 2, hN = L.spr.scale.y / (2 * TAN) * 2;
        const left = Math.min(Math.max(CP.x - L.cx * wN, -1 + CLAMP_PAD), 1 - CLAMP_PAD - wN);
        const bot = Math.min(Math.max(CP.y - L.cy * hN, -1 + CLAMP_PAD), 1 - CLAMP_PAD - hN);
        L.spr.center.set(wN > 0 ? (CP.x - left) / wN : L.cx, hN > 0 ? (CP.y - bot) / hN : L.cy);
      }
    }

    /* camera: exact perspective fit of a bounding box seen from (az, el), then a critically damped follow */
    const cam = { p: [0, 0, 80], t: [0, 0, 0], vp: [0, 0, 0], vt: [0, 0, 0], ready: false, moving: false, clock: 0 };
    function fit(view, aspect, ox) {
      const az = view.az * D2R, el = view.el * D2R;
      const dir = V3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
      const rt = V3(Math.cos(az), 0, -Math.sin(az)), up = new T.Vector3().crossVectors(dir, rt).normalize();
      const [a, b] = [view.min, view.max], o = V3((a[0] + b[0]) / 2 + ox, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      const q = V3(0, 0, 0), pts = [];
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (let i = 0; i < 8; i++) {
        q.set((i & 1 ? b[0] : a[0]) + ox, i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]).sub(o);
        const u = q.dot(rt), v = q.dot(up), w = q.dot(dir);
        pts.push([u, v, w]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, tgt = o.clone().addScaledVector(rt, um).addScaledVector(up, vm);
      let dist = 4;
      for (const [u, v, w] of pts) dist = Math.max(dist, Math.abs(v - vm) * view.margin / TAN + w, Math.abs(u - um) * view.margin / (TAN * aspect) + w);
      const pos = tgt.clone().addScaledVector(dir, dist);
      return { p: [pos.x, pos.y, pos.z], t: [tgt.x, tgt.y, tgt.z], dist };
    }
    function spring(x, v, goal, dt, omega) {
      const e = Math.exp(-omega * dt), ch = x - goal, tmp = (v + omega * ch) * dt;
      return [goal + (ch + tmp) * e, (v - omega * tmp) * e];
    }

    // The camera follows actual assembly coordinates. The floating orange
    // pulses use the same sampled curves as the rendered ribbons.
    function journey(zone, state, t, aspect, now) {
      const d = state.director, m = state.model;
      let keys, point, label;
      if (zone.name === 'embed') {
        const { x, y, z } = zone.subject;
        // Once a row is picked, hold its full width (table x −3.1…5.5) and the token tile.
        keys = [[0,-.6,.1,0,14,12,-19,14], [.22,-3,2.8,0,6.6,4.6,-28,10],
          [.37,.6,y,z,11.2,4.6,-8,6], [.67,x,y,z,10.6,5.3,9,20],
          [.82,x,-3.2,.1,11.2,5,3,9], [1,x,-2.2,0,12,8,-9,12]];
        point = t < .25 ? zone.tok : zone.subject;
        label = t < .25 ? (state.token.idKnown === false ? state.token.word : 'Token ID ' + state.token.id) : t < .64 ? 'Selected row' : 'Vector · ' + fmt(spec.width) + ' numbers';
      } else if (zone.name === 'compressed') {
        const { start, first, last, summary } = zone.targets;
        const center = (first.x + last.x) / 2;
        const span = Math.max(8, Math.abs(first.x - last.x) + 3.4);
        keys = [[0,-1.8,0,0,16,10,-11,13], [.18,start.x-1.7,start.y,0,8,5,20,27],
          [.36,(start.x + center) / 2,-1,.3,12,6,10,17], [.52,center,.25,-.2,span,6,-17,22],
          [.61,center,.45,-.2,span,6,-22,18],
          [.75,summary.x,2.7,-.3,10,5,-24,12], [.85,summary.x,2.7,-.3,10,5,-16,10],
          [1,-1.8,0,0,16,10,5,16]];
        point = t < .3 ? start : t < .66 ? first : summary;
        label = t < .3 ? 'Recent window' : t < .66 ? 'Selected blocks' : 'Tighter summaries';
      } else if (zone.name === 'residual') {
        const { x, y } = zone.tok;
        keys = [[0,.9,0,0,12,10,-24,15], [.23,x,y,0,6.6,5,-34,24],
          [.41,x+.9,y,0,7.8,5.6,-10,10], [.58,2.2,1,.1,10.4,6.1,24,16],
          [.79,x+.65,2.1,.1,7,5,12,26], [1,.8,1,.1,12,8,-14,12]];
        point = t < .46 ? zone.tok : t < .68 ? zone.block : zone.merge;
        label = t < .46 ? 'Parallel streams' : t < .68 ? 'Layer update' : 'Add back';
      } else {
        const y = zone.tok.y, x = zone.tok.x;
        keys = m.id === '20-training'
          ? [[0,0,4,0,16,12,-22,15],[.32,-4.1,4,0,6.8,5,-38,9],
            [.52,-2,4,1,9,6,-18,5],[.79,x-1.6,y,.9,8,6,26,16],[1,0,4,0,16,12,19,21]]
          : [[0,x-1.4,1,.9,8,5,38,14],[.48,x-.8,y,.9,6.2,5,8,10],
            [.82,x-1.8,y,.9,8,6,-17,18],[1,0,4,0,15,12,-24,16]];
        const lock = m.id === '20-training' && t < .58;
        point = lock ? zone.lock : zone.tok;
        label = lock ? 'Weights fixed' : 'Activations move';
      }
      const goal = d.explore(d.track(keys, t, aspect), m);
      const result = d.direct(state, camera, aspect, goal, now);
      return { ...result, point, label };
    }

    let lastAspect = 0;
    function update(state, aspect, viewportWidth) {
      state = state || {};
      const schematic = state.look === 'schematic';
      const bg = Number.isFinite(state.bgHex) ? state.bgHex : (SKIN_BG[state.skin] ?? DARK_BG);
      const look = schematic ? 'schematic' : (Number.isFinite(state.bgHex) || SKIN_BG[state.skin] !== undefined) && bgLuma(bg) > 0.55 ? 'lite' : 'studio';
      const beat = BEAT_BY_ID[state.studioBeat] || BEAT_BY_ID.embed;
      const zone = ZBY[ZONE_OF[beat.id]];
      const tk = tokenInfo(state.token, tokenApi);
      aspect = aspect > 0.2 ? aspect : 1.4;
      const vw = viewportWidth > 0 ? viewportWidth : 800, vh = vw / aspect;
      if (!curTok || curTok.key !== tk.key) relayoutAll(tk);
      if (!lookApplied || look !== curLook) setLook(look);
      BG[look].setHex(schematic && !state.palette ? SCHEMATIC_BG : bg);
      // Reattach the authored background after an external theme finish.
      // Original can use the same internal look as Schematic on a low tier.
      scene.background = BG[look];
      const tm = clamp(Number.isFinite(state.localT) ? state.localT : 0);

      const directed = !!state.director;
      const snap = directed || Boolean(state.reducedMotion || state.snapCamera) || !cam.ready;
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      const gap = cam.ready ? Math.min(Math.max(0, (now - cam.clock) / 1000), 0.05) : 0;
      cam.clock = now;
      const dt = snap || !cam.moving ? 0 : Math.max(gap, 1 / 120);

      let busy = false;
      for (const z of zones) {
        const goal = z === zone ? 1 : 0;
        if (snap) z.fade = goal;
        else { z.fade += (goal - z.fade) * (1 - Math.exp(-dt * 7)); if (Math.abs(goal - z.fade) < 0.01) z.fade = goal; }
        if (z.fade !== goal) busy = true;
      }
      if (zone.frostGoal !== undefined) {
        zone.frostGoal = beat.id === 'frozen' ? 1 : 0;
        if (snap) zone.frost = zone.frostGoal;
        else { zone.frost += (zone.frostGoal - zone.frost) * (1 - Math.exp(-dt * 6)); if (Math.abs(zone.frostGoal - zone.frost) < 0.01) zone.frost = zone.frostGoal; }
        if (zone.frost !== zone.frostGoal) busy = true;
      }
      const action = directed ? state.reducedMotion ? .5 : state.director.phase(state.model, tm) : tm;
      zone.pose(action, beat.id, tk, directed);
      let shot;
      if (directed) {
        shot = journey(zone, state, action, aspect, now);
        cam.ready = false; // Original must reconstruct its own lens when restored.
        lastAspect = 0;
      } else {
        const goal = fit(zone.view(beat.id), aspect, 0);
        const omega = 2 / 0.2;
        if (snap) { cam.p = goal.p.slice(); cam.t = goal.t.slice(); cam.vp = [0, 0, 0]; cam.vt = [0, 0, 0]; }
        else if (dt) {
          for (let i = 0; i < 3; i++) {
            [cam.p[i], cam.vp[i]] = spring(cam.p[i], cam.vp[i], goal.p[i], dt, omega);
            [cam.t[i], cam.vt[i]] = spring(cam.t[i], cam.vt[i], goal.t[i], dt, omega);
          }
        }
        const eps = .004 * goal.dist;
        let err = 0, vel = 0;
        for (let i = 0; i < 3; i++) { err = Math.max(err, Math.abs(cam.p[i] - goal.p[i]), Math.abs(cam.t[i] - goal.t[i])); vel = Math.max(vel, Math.abs(cam.vp[i]), Math.abs(cam.vt[i])); }
        if (snap || (err < eps && vel < eps * 0.5)) { cam.p = goal.p.slice(); cam.t = goal.t.slice(); cam.vp = [0, 0, 0]; cam.vt = [0, 0, 0]; err = 0; }
        cam.ready = true;
        cam.moving = !snap && (err > 0 || busy);

        camera.aspect = aspect;
        camera.position.set(cam.p[0], cam.p[1], cam.p[2]);
        camera.up.set(0, 1, 0);
        camera.lookAt(cam.t[0], cam.t[1], cam.t[2]);
        if (aspect !== lastAspect) { camera.updateProjectionMatrix(); lastAspect = aspect; }
        camera.updateMatrixWorld();

      }

      const pr = renderer?.getPixelRatio ? renderer.getPixelRatio() : 1;
      if (renderer?.getDrawingBufferSize) renderer.getDrawingBufferSize(U.res.value);
      else U.res.value.set(vw * pr, vh * pr);
      U.width.value = clamp(vw / 200, 1.6, 2.6) * pr * (look === 'studio' ? 1.1 : 1);

      const scaleKey = [Math.round(vh), clamp(vw * 0.034, 12.5, 15).toFixed(2), vw >= 520].join('|');
      let relabel = scaleKey !== lastScaleKey;
      for (const z of zones) {
        z.ox = (z.idx < zone.idx ? -1 : 1) * SLIDE * (1 - z.fade);
        z.group.position.x = z.ox;
        z.group.visible = z.fade > 0.003;
        if (z.group.visible) { applyFades(z); if (z.labels.some((L) => L.dirty)) relabel = true; }
      }
      if (!shot && relabel) { scaleLabels(vw, vh); zones.forEach((z) => z.labels.forEach((L) => { L.dirty = false; })); }
      if (shot) {
        // One anchored callout instead of clamping distant chips onto the
        // edges of a close-up. The inspector keeps provenance visible.
        for (const L of zone.labels) if (L.spr) L.spr.visible = false;
        lastScaleKey = '';
        return { moving: shot.moving, anchor: shot.point, label: shot.label,
          frame: { ...shot.frame, zone: zone.name, beat: beat.id, look: state.look } };
      }
      clampLabels(zone, aspect);

      return {
        moving: cam.moving,
        token: zone.tok.clone().add(V3(zone.ox, 0, 0)),
        anchor: zone.anchor.clone().add(V3(zone.ox, 0, 0)),
        label: beat.pin,
        frame: { beat: beat.id, zone: zone.name, look: schematic ? 'schematic' : 'studio', localT: Number(tm.toFixed(3)) }
      };
    }

    function dispose() {
      for (const z of zones) {
        z.group.traverse((o) => { o.geometry?.dispose?.(); });
        for (const e of z.entries) { e.mat.map?.dispose?.(); e.mat.dispose(); }
        scene.remove(z.group);
      }
      env?.dispose();
      TILE.dispose(); TILE_BOX.dispose(); TILE_EDGES.dispose(); BOX.dispose(); SPHERE.dispose(); PLACE.dispose(); PLACE_LINE.dispose();
    }

    return { scene, camera, exposure: 1.08, update, dispose };
  }

  const api = Object.freeze({ BEATS, create, geometryKit, causalMask, causalLinks, pickExperts, attnWeights, vocabScores, tokenInfo });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ReaderStudio = api;
})(typeof window === 'undefined' ? null : window);
