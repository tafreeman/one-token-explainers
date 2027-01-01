/* Beamline hall assemblies and beat choreography driven by reader progress. */
(() => {
'use strict';

function create(THREE, theme, renderer) {
const SPEC = window.OneTokenModelSpec;
if (!SPEC) throw new Error('model-spec.js must load before scene-spatial.js (window.OneTokenModelSpec is missing)');
const N_EXPERTS = SPEC.get('experts.routed'), N_ACTIVE = SPEC.get('experts.active'), N_STREAMS = SPEC.get('streams');
const { colors, scene } = theme.makeScene(THREE);
const modelKit = window.ReaderSpatialModels.create(THREE);
const lowGeometries = new WeakMap();
const materialSystem = window.ReaderSpatialMaterials.create(THREE, theme, renderer);
const PM = materialSystem.materials;
const lightRig = materialSystem.addLightRig(scene);
const hwShadows = Boolean(renderer && !renderer.userData?.software);
const keyTarget = new THREE.Object3D();
lightRig.rig.add(keyTarget);
lightRig.key.target = keyTarget;
let qualityTier = 'high';
let exposure = 1;
let beamCacheBust = false;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (c, t, r, dt) => lerp(c, t, 1 - Math.exp(-r * dt));
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const setV3 = (out, x, y, z) => out ? out.set(x, y, z) : V3(x, y, z);
const frac = x => x - Math.floor(x);
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
/* The hall is a warm stone floor that fades to a lighter haze at the horizon, so the hardware
   stands on something instead of floating in white. Hardware tints are darker than the floor and
   keep the warm-neutral order: slab < pale < steelL < steel. */
const HEX = {
  hall: colors.ground, haze: colors.ground,
  plinth: colors.hardwarePlinth, ink: colors.ink, ink2: colors.silhouette,
  steel: colors.hardwareFrame, steelL: colors.hardwareDeck, pale: colors.hardwarePale,
  graphite: colors.hardwareGraphite, token: colors.token, train: colors.fault,
  serve: colors.cache, tool: colors.tool, slab: colors.hardwareBody
};
scene.background = new THREE.Color(HEX.haze);

/* ---------------- world layout ---------------- */
const Y0 = 0.62, X_GATE = 5, X_TOK = 12, X_TRAIN = 27, X_POST = 45, X_REL = 58, X_INTAKE = 72, X_TOWER = 86,
  X_SAMPLE = 95, X_STREAM = 103, X_SCREEN = 111, X_BENCH = 104, Z_BACK = -7;
const NPL = SPEC.get('layers'), PLATE0 = 0.95, PSTEP = 0.2, TOWER_TOP = PLATE0 + (NPL - 1) * PSTEP, HEAD_Y = TOWER_TOP + 0.22;
const RAIL_Z = [-3.2, -1.6, 0, 1.6, 3.2];
const railPts = z => [[-15, 5.4, z], [-10, 3.7, z * .78], [-6, 1.5, z * .3], [-3, Y0, 0]];

const SEG_DEF = [
  ['feed', 1.2, [...railPts(-1.6), [X_GATE, Y0, 0], [X_TOK - .5, Y0, 0]]],
  ['tokens', .8, [[X_TOK - .5, Y0, 0], [X_TOK + 4, Y0, 0], [X_TRAIN - 3.4, Y0, 0]]],
  ['train-up', 1.0, [[X_TRAIN - 3.4, Y0, 0], [X_TRAIN - 1.4, Y0, 0], [X_TRAIN, 1.3, 0], [X_TRAIN, 7, 0], [X_TRAIN, TOWER_TOP + .4, 0]]],
  ['absorb', .6, null],
  ['ship-post', 1.0, null],
  ['ship-rel', 1.2, null],
  ['request', 1.3, [[X_SCREEN + 1.4, 2.1, -.25], [X_SCREEN + 1.9, Y0, -3], [X_SCREEN - 1, Y0, Z_BACK], [X_INTAKE - 1, Y0, Z_BACK], [X_INTAKE - 4.2, Y0, -3.6], [X_INTAKE - 2.6, Y0, -.3], [X_INTAKE + .5, Y0, 0]]],
  ['serve-up', 1.0, [[X_INTAKE + .5, Y0, 0], [X_TOWER - 1.4, Y0, 0], [X_TOWER, 1.3, 0], [X_TOWER, 7, 0], [X_TOWER, TOWER_TOP + .4, 0]]],
  ['decode', .9, [[X_TOWER, TOWER_TOP + .4, 0], [X_TOWER + .5, HEAD_Y + 1.0, 0], [X_TOWER + 2.7, TOWER_TOP - 1, 0], [X_TOWER + 3.5, 6, 0], [X_TOWER + 4, Y0, 0], [X_SAMPLE, Y0, 0]]],
  ['stream', .8, [[X_SAMPLE, Y0, 0], [X_STREAM, Y0, 0], [X_SCREEN - .8, Y0, 0], [X_SCREEN + .7, 2.0, .2]]],
  ['tool', 1.4, [[X_SCREEN + 1.4, 2.1, -.25], [X_SCREEN + 1.9, Y0, -3], [X_BENCH + 3, Y0, Z_BACK], [X_BENCH + 1.7, Y0, Z_BACK - 2.1], [X_BENCH, 1.62, Z_BACK - 2.6], [X_BENCH - 1.7, Y0, Z_BACK - 2.1], [X_BENCH - 3, Y0, Z_BACK], [X_INTAKE - 1, Y0, Z_BACK], [X_INTAKE - 4.2, Y0, -3.6], [X_INTAKE - 2.6, Y0, -.3], [X_INTAKE + .5, Y0, 0]]],
  ['cached', .6, [[X_INTAKE + .5, Y0, 0], [X_TOWER - 1.6, Y0, 0]]],
  ['answer', 1.3, [[X_TOWER, TOWER_TOP + .4, 0], [X_TOWER + .5, HEAD_Y + 1.0, 0], [X_TOWER + 2.7, TOWER_TOP - 1, 0], [X_TOWER + 3.5, 6, 0], [X_TOWER + 4, Y0, 0], [X_SAMPLE, Y0, 0], [X_STREAM, Y0, 0], [X_SCREEN - .8, Y0, 0], [X_SCREEN + .7, 2.0, .2]]],
];
const SEGS = [], SEG = {};
{
  const tot = SEG_DEF.reduce((a, s) => a + s[1], 0); let acc = 0;
  for (const [k, d, pts] of SEG_DEF) {
    const s = { k, d, j0: acc / tot }; acc += d; s.j1 = acc / tot;
    if (pts) { s.c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), false, 'centripetal'); s.len = s.c.getLength(); s.c.arcLengthDivisions = 400; }
    SEGS.push(s); SEG[k] = s;
  }
  for (const k of ['train-up', 'serve-up']) {
    const s = SEG[k]; let uf = 1;
    for (let i = 0; i <= 300; i++) { const u = i / 300; if (s.c.getPointAt(u).y > Y0 + .25) { uf = u; break; } }
    s.floorEnd = uf;
  }
}
const segAtJ = J => { for (const s of SEGS) if (J <= s.j1 + 1e-9) return s; return SEGS[SEGS.length - 1]; };
const jOf = (k, u) => SEG[k].j0 + (SEG[k].j1 - SEG[k].j0) * u;
const uIn = (s, J) => clamp((J - s.j0) / (s.j1 - s.j0));
const uAtY = (k, y) => { const s = SEG[k]; for (let i = 0; i <= 400; i++) { const u = i / 400; if (s.c.getPointAt(u).y >= y) return u; } return 1; };
scene.fog = new THREE.Fog(HEX.haze, 80, 400);
const camera = new THREE.PerspectiveCamera(30, 1, .3, 900);
const fitCamera = new THREE.PerspectiveCamera(30, 1, .3, 900);

// Every solid uses PBR; Basic remains only for unlit text, signal paths and floor markings.
const lam = c => new THREE.MeshStandardMaterial({ color: c, roughness: .52, metalness: .14, envMapIntensity: .58 });
const bas = c => new THREE.MeshBasicMaterial({ color: c });
const M = { ink: lam(HEX.ink2), graphite: PM.graphite, steel: PM.darkPewter, steelL: PM.pewter, plinth: lam(HEX.plinth),
  train: PM.terracotta, serve: PM.brass, tool: PM.pine, white: lam(colors.plate), slab: PM.limestone };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CHAMFER = modelKit.chamferedBox(1, 1, 1, .055, 'medium');
const dummy = new THREE.Object3D();
function box(w, h, d, mat, x, y, z, parent = scene) { const m = new THREE.Mesh(CHAMFER, mat); m.scale.set(w, h, d); m.position.set(x, y, z); if (hwShadows) { m.castShadow = true; m.receiveShadow = true; } parent.add(m); return m; }
function edgesBox(w, h, d, color = HEX.ink, parent = scene) {
  const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color })); parent.add(l); return l; }
function texCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (renderer) t.anisotropy = renderer.userData?.software ? 1 : Math.min(16, renderer.capabilities.getMaxAnisotropy()); t.userData = { c, g, draw }; return t; }
const SHADOW = texCanvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(18,20,23,.58)'); r.addColorStop(.28, 'rgba(18,20,23,.38)'); r.addColorStop(.62, 'rgba(18,20,23,.12)'); r.addColorStop(1, 'rgba(18,20,23,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
function shadow(x, z, sx, sz, op = .55, parent = scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: SHADOW, transparent: true, depthWrite: false, opacity: op }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .015, z); m.scale.set(sx, sz, 1); m.renderOrder = 1; parent.add(m); return m; }
function tube(curve, r, mat, seg = 48) {
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 8, false), mat);
  mesh.userData.curve = curve;
  return mesh;
}

/* floor */
{ const f = new THREE.Mesh(new THREE.PlaneGeometry(1400, 700), PM.floor); f.name = 'lit-terrazzo-floor'; f.receiveShadow = true; f.rotation.x = -Math.PI / 2; f.position.set(50, 0, 0); scene.add(f);
  // The generated map carries terrazzo and tile joints; a subtle architectural grid preserves hall scale.
  const grid = new THREE.GridHelper(480, 120, mix(HEX.hall, colors.grid, .65), mix(HEX.hall, colors.line, .75));
  grid.material.transparent = true; grid.material.opacity = .32; grid.material.depthWrite = false; grid.position.set(60, .004, 0); scene.add(grid); }

/* ---------------- floor track: state by line pattern ---------------- */
const Track = (() => {
  const SEGL = .5, mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mk = (x0, x1, z) => { const n = Math.ceil((x1 - x0) / SEGL); const a = new THREE.InstancedMesh(BOX, mat, n), b = new THREE.InstancedMesh(BOX, mat, n);
    a.instanceMatrix.setUsage(THREE.DynamicDrawUsage); b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(a, b); return { x0, n, z, a, b }; };
  const main = mk(-3, X_SCREEN - .4, 0), back = mk(X_INTAKE - 1.2, X_SCREEN + 1.4, Z_BACK);
  const ink = new THREE.Color(HEX.ink), steel = new THREE.Color(colors.grid), brass = new THREE.Color(colors.cache);
  function put(m, i, x, z, len, w, col) { dummy.position.set(x, .02, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(Math.max(len, 1e-4), .012, Math.max(w, 1e-4)); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col); }
  function fill(L, stateOf) {
    for (let i = 0; i < L.n; i++) {
      const x = L.x0 + (i + .5) * SEGL, st = stateOf(x, i);
      if (st === 'solid') { put(L.a, i, x, L.z, SEGL * 1.002, .1, ink); put(L.b, i, x, L.z, 0, 0, ink); }
      else if (st === 'double') { put(L.a, i, x, L.z - .13, SEGL * 1.002, .06, brass); put(L.b, i, x, L.z + .13, SEGL * 1.002, .06, brass); }
      else if (st === 'gap') { put(L.a, i, x, L.z, 0, 0, ink); put(L.b, i, x, L.z, 0, 0, ink); }
      else { put(L.a, i, x, L.z, i % 2 ? 0 : SEGL * .55, .07, steel); put(L.b, i, x, L.z, 0, 0, ink); }
    }
    for (const m of [L.a, L.b]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  // corner connectors (static, thin)
  const conn = (pts, r = .03, col = colors.grid) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), false, 'centripetal'); const m = tube(c, r, new THREE.MeshBasicMaterial({ color: col }), 30); m.position.y = .02 - Y0; scene.add(m); };
  conn([[X_SCREEN + 1.4, Y0, -.6], [X_SCREEN + 1.9, Y0, -3], [X_SCREEN + .6, Y0, Z_BACK]]);
  conn([[X_INTAKE - 1.2, Y0, Z_BACK], [X_INTAKE - 4.2, Y0, -3.6], [X_INTAKE - 2.6, Y0, -.3], [X_INTAKE - 1, Y0, 0]]);
  conn([[X_BENCH + 3, Y0, Z_BACK], [X_BENCH + 1.7, Y0, Z_BACK - 2.1], [X_BENCH, Y0, Z_BACK - 2.7], [X_BENCH - 1.7, Y0, Z_BACK - 2.1], [X_BENCH - 3, Y0, Z_BACK]], .06, HEX.tool);   // detour through the tool bench
  let mainInit = false, lastMainX = NaN, lastHasCache = false, lastCache0 = 0, lastCache1 = 0;
  let backInit = false, lastBackX = NaN;
  return {
    invalidate() { mainInit = false; backInit = false; },
    update(S) {
      const hasCache = Boolean(!beamCacheBust && S.cache);
      const c0 = hasCache ? S.cache[0] : 0, c1 = hasCache ? S.cache[1] : 0;
      if (!mainInit || S.mainX !== lastMainX || hasCache !== lastHasCache || (hasCache && (c0 !== lastCache0 || c1 !== lastCache1))) {
        mainInit = true; lastMainX = S.mainX; lastHasCache = hasCache; lastCache0 = c0; lastCache1 = c1;
        fill(main, (x) => { if (hasCache && x >= c0 && x <= c1) return 'double'; return x <= S.mainX ? 'solid' : 'dash'; });
      }
      if (!backInit || S.backX !== lastBackX) {
        backInit = true; lastBackX = S.backX;
        fill(back, (x) => x >= S.backX ? 'solid' : 'dash');
      }
    }
  };
})();

/* ---------------- token bead ---------------- */
const TOKW = .66;
const beadModel = modelKit.makeToken(PM);
const bead = beadModel.g; scene.add(bead);
bead.userData.trackedToken = true;
beadModel.core.material.depthTest = false; beadModel.core.material.fog = false;
beadModel.edge.material.depthTest = false; beadModel.edge.material.fog = false;
/* Soft contact shadow and a faint halo anchor the token in the hall and keep it findable. Both are
   pure functions of the bead pose, so a rewind reconstructs them exactly. */
const beadShadow = shadow(0, 0, 1.5, 1.1, .5);
beadShadow.visible = false;
const HALO = texCanvas(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  const c = new THREE.Color(HEX.token), rgb = [c.r, c.g, c.b].map(v => Math.round(v * 255)).join(',');
  r.addColorStop(0, 'rgba(' + rgb + ',.55)'); r.addColorStop(.45, 'rgba(' + rgb + ',.16)'); r.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const beadHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO, transparent: true, depthTest: false, depthWrite: false, fog: false }));
beadHalo.renderOrder = 19; beadHalo.visible = false; scene.add(beadHalo);

/* ---------------- token trains (tiles riding with the token) ---------------- */
const pieceW = s => .2 + .075 * s.length;
function makeTrain(ahead, behind, color = HEX.ink2) {
  const list = [...ahead.map((p, i) => ({ p, side: 1, k: i })), ...behind.map((p, i) => ({ p, side: -1, k: i }))];
  const mesh = new THREE.InstancedMesh(BOX, lam(0xffffff), list.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
  const cols = list.map(it => new THREE.Color(it.p.color || color));
  list.forEach((it, i) => mesh.setColorAt(i, cols[i]));
  // cumulative offsets along the path (world units) from bead center
  let a = TOKW / 2, b = TOKW / 2; const GAP = .14;
  for (const it of list.filter(x => x.side === 1)) { const w = pieceW(it.p.t); it.off = a + GAP + w / 2; a += GAP + w; it.w = w; }
  for (const it of list.filter(x => x.side === -1)) { const w = pieceW(it.p.t); it.off = -(b + GAP + w / 2); b += GAP + w; it.w = w; }
  const tan = new THREE.Vector3(), pt = new THREE.Vector3();
  let placed = false, lastSeg = null, lastU = NaN, lastVis = NaN, lastClimb, lastFloorEnd, lastHideAfterX;
  return { mesh, list, invalidate() { placed = false; lastSeg = null; }, place(seg, u, vis, opts = {}) {
    const tailHideAfterX = list.length ? list[list.length - 1].p.hideAfterX : undefined;
    if (placed && seg === lastSeg && u === lastU && vis === lastVis && opts.climb === lastClimb && opts.floorEnd === lastFloorEnd && tailHideAfterX === lastHideAfterX) {
      mesh.visible = vis > .01;
      return;
    }
    placed = true; lastSeg = seg; lastU = u; lastVis = vis; lastClimb = opts.climb; lastFloorEnd = opts.floorEnd; lastHideAfterX = tailHideAfterX;
    const len = seg.len, fe = opts.floorEnd ?? 1;
    list.forEach((it, i) => {
      let uu = u + it.off / len, s = vis;
      if (uu < 0 || uu > 1) s = 0;
      if (opts.climb === false && uu > fe) s *= clamp(1 - (uu - fe) * len / 1.2);   // queue into tower base
      if (it.p.hideAfterX !== undefined) { const px = seg.c.getPointAt(clamp(uu), pt).x; if (px > it.p.hideAfterX) s = 0; }
      if (it.p.hideBeforeX !== undefined) { const px = seg.c.getPointAt(clamp(uu), pt).x; if (px < it.p.hideBeforeX) s = 0; }
      uu = clamp(uu, 0, opts.climb === false ? fe : 1);
      seg.c.getPointAt(uu, pt); seg.c.getTangentAt(uu, tan);
      dummy.position.copy(pt); dummy.rotation.set(0, Math.atan2(-tan.z, tan.x), 0);
      dummy.scale.set(it.w * s, .32 * s, .32 * s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.visible = vis > .01;
  }, hide() { mesh.visible = false; } };
}
const T = t => ({ t });
const trainCorpus = makeTrain([' in', ' is', ' Tower', ' Eiffel', ' the', ' famous', ' the'].map(T), [',', ' a', ' city', ' on', ' the', ' Seine'].map(T));
const trainPrompt = makeTrain([' in', ' weather', ' the', '’s', 'What', 'user:', '<system prompt>', '<tools>'].map(T), [' right', ' now', '?'].map(T));
const trainResend = makeTrain([' in', ' weather', ' the', '’s', 'What', 'user:', '<system prompt>', '<tools>'].map(T),
  [' right', ' now', '?', 'tool_use', { t: 'tool_result {18 °C}', color: HEX.tool, hideBeforeX: 0 }].map(p => typeof p === 'string' ? T(p) : p));
const trainAnswer = makeTrain([' in', ' clear', ' and', ' °C', ' 18', '’s', 'It'].map(T), ['.'].map(T));

/* ---------------- station 1: corpus ---------------- */
const Corpus = (() => {
  const g = new THREE.Group(); scene.add(g);
  const rails = RAIL_Z.map(z => { const c = new THREE.CatmullRomCurve3(railPts(z).map(p => V3(...p)), false, 'centripetal'); const m = tube(c, .055, M.steelL, 40); g.add(m); return c; });
  RAIL_Z.forEach((z, idx) => {
    box(.68, .16 + (idx % 2) * .08, .54, M.slab, -15.25, 5.26, z, g);
    box(.58, .12, .46, M.train, -15.2, 5.44, z, g);
  });
  const funnel = new THREE.Mesh(new THREE.TorusGeometry(.72, .11, 12, 40), M.train); funnel.position.set(-3, Y0, 0); funnel.rotation.y = Math.PI / 2; g.add(funnel);
  // Limestone posts with a Terracotta training lintel and woven MinHash sieve screen mark the corpus filter gate.
  box(.22, 2.34, .22, M.slab, X_GATE, 1.17, -1.08, g); box(.22, 2.34, .22, M.slab, X_GATE, 1.17, 1.08, g); box(.26, .24, 2.44, M.train, X_GATE, 2.32, 0, g);
  const comb = new THREE.InstancedMesh(BOX, M.steel, 12);
  for (let i = 0; i < 7; i++) { dummy.position.set(X_GATE, 1.25, -.78 + i * .26); dummy.rotation.set(0, 0, 0); dummy.scale.set(.035, 1.54, .035); dummy.updateMatrix(); comb.setMatrixAt(i, dummy.matrix); }
  for (let j = 0; j < 5; j++) { dummy.position.set(X_GATE, .62 + j * .32, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(.032, .032, 1.88); dummy.updateMatrix(); comb.setMatrixAt(7 + j, dummy.matrix); }
  g.add(comb);
  // Angled deduplication deflection chute into a recessed reject tray
  const chute = box(.62, .055, 2.05, M.steel, X_GATE + .52, .38, 1.18, g); chute.rotation.x = .24; chute.rotation.y = -.28;
  box(2.04, .18, 1.32, M.steelL, X_GATE + .9, .09, 2.35, g);
  box(1.88, .06, 1.16, M.train, X_GATE + .9, .19, 2.35, g);
  shadow(X_GATE + .9, 2.35, 2.6, 1.8, .35, g); shadow(X_GATE, 0, 1.4, 3.2, .4, g);
  box(14.8, .06, .9, M.plinth, X_GATE + 2.4, .03, 0, g);
  // Document-sheet proportioned particles flowing through the sieve
  const N = 56, P = new THREE.InstancedMesh(BOX, lam(0xffffff), N); P.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(P);
  const keepC = new THREE.Color(HEX.ink2), dropC = new THREE.Color(HEX.train);
  const parts = Array.from({ length: N }, (_, i) => ({ r: i % 5, ph: (i * .6180339) % 1, drop: (i * 7) % 10 < 3 }));
  const main = new THREE.CatmullRomCurve3([V3(-3, Y0, 0), V3(X_GATE, Y0, 0)]); const tail = new THREE.CatmullRomCurve3([V3(X_GATE, Y0, 0), V3(X_TOK - .6, Y0, 0)]);
  const tmp = new THREE.Vector3();
  modelKit.mergeStatic(g);
  let corpusInit = false, lastAnim = NaN, lastVis = NaN;
  return { g, rails, invalidate() { corpusInit = false; lastAnim = NaN; lastVis = NaN; }, update(S) {
    const vis = S.v.corpus;
    P.visible = vis > .001;
    if (!P.visible) return;
    if (corpusInit && S.anim === lastAnim && vis === lastVis) return;
    corpusInit = true; lastAnim = S.anim; lastVis = vis;
    const t = S.anim * .07;
    parts.forEach((p, i) => {
      const s = frac(t + p.ph); let sc = .2 * vis;
      if (s < .45) rails[p.r].getPointAt(s / .45, tmp);
      else if (s < .72) main.getPointAt((s - .45) / .27, tmp);
      else if (!p.drop) { const u = (s - .72) / .28; tail.getPointAt(u, tmp); sc *= clamp((1 - u) * 6); }
      else { const u = (s - .72) / .28; tmp.set(X_GATE + .18 + u * .78, lerp(Y0, .24, ease(clamp(u * 1.45))), lerp(.15, 2.32, ease(clamp(u * 1.25)))); sc *= clamp((1 - u) * 5); }
      dummy.position.copy(tmp); dummy.rotation.set(p.drop && s > .72 ? .28 : s * 2.2, s * 4.5, 0); dummy.scale.set(sc * 1.45, sc * .36, sc * 1.05); dummy.updateMatrix(); P.setMatrixAt(i, dummy.matrix);
      P.setColorAt(i, p.drop && s > .66 ? dropC : keepC);
    });
    P.instanceMatrix.needsUpdate = true; P.instanceColor.needsUpdate = true;
  } };
})();

/* ---------------- station 2: tokenizer ---------------- */
const Tokenizer = (() => {
  const g = new THREE.Group(); scene.add(g);
  const gate = modelKit.makeTokenizer(PM); gate.g.position.x = X_TOK; g.add(gate.g);
  const blade = gate.blade;
  const vocab = modelKit.makeEmbedding(PM); vocab.g.name = 'fixed-vocabulary-library';
  vocab.g.position.set(X_TOK + 3.2, 0, -2.8); vocab.g.scale.setScalar(.8); vocab.g.visible = false; g.add(vocab.g);
  const text = '…the Eiffel Tower is in Paris, a city on the Seine. The Louvre is in Paris too, and so is the tower …   ';
  const tex = texCanvas(2048, 96, (c, w, h) => { c.fillStyle = theme.css.ground; c.fillRect(0, 0, w, h); c.fillStyle = theme.css.ink; c.font = '500 54px "Martian Mono", monospace'; c.textBaseline = 'middle'; c.fillText(text, 8, h / 2 + 2); });
  tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(.42, 1);
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(7, .5), new THREE.MeshBasicMaterial({ map: tex })); ribbon.rotation.x = -Math.PI / 2; ribbon.position.set(X_TOK - 3.6, .3, 0); g.add(ribbon);
  box(7.2, .26, .62, M.steelL, X_TOK - 3.6, .14, 0, g);
  shadow(X_TOK, 0, 2.2, 2.6, .45, g);
  // vision plate
  const vis = new THREE.Group(); g.add(vis);
  const vtex = texCanvas(256, 256, (c) => { const gr = c.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, theme.css['hardware-body']); gr.addColorStop(1, theme.css.muted); c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
    c.fillStyle = theme.css.ground; c.beginPath(); c.moveTo(128, 40); c.lineTo(150, 210); c.lineTo(106, 210); c.closePath(); c.fill(); c.strokeStyle = theme.css.ground; c.lineWidth = 3; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 256); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(256, i * 64); c.stroke(); } });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: vtex })); plate.rotation.x = -Math.PI / 2; plate.position.set(X_TOK - 2.6, .4, -3.3); vis.add(plate);
  box(1.86, .14, 1.86, M.steelL, X_TOK - 2.6, .3, -3.3, vis);
  const patches = new THREE.InstancedMesh(BOX, M.graphite, 16); patches.instanceMatrix.setUsage(THREE.DynamicDrawUsage); vis.add(patches);
  modelKit.mergeStatic(gate.g, [blade]);
  modelKit.mergeStatic(vocab.g, [vocab.selectedRow, vocab.vector]);
  const patchP0 = new THREE.Vector3(), patchP1 = new THREE.Vector3();
  let patchesInit = false, lastPatchAnim = NaN;
  return { g, invalidate() { patchesInit = false; lastPatchAnim = NaN; }, update(S) {
    const a = S.anim;
    tex.offset.x = (a * .045) % 1;
    const chop = frac(a * 2.1); blade.position.y = 1.28 - (chop < .18 ? Math.sin(chop / .18 * Math.PI) * .5 : 0) * S.v.chop;
    vocab.g.visible = S.v.vocab > .01;
    vocab.g.scale.setScalar(.8 * Math.max(.001, S.v.vocab));
    vocab.selectedRow.position.z = .3 + S.v.vocab * (.35 + .15 * Math.sin(a * 1.4));
    vis.visible = S.v.vision > .01; vis.scale.setScalar(Math.max(.001, S.v.vision));
    vis.position.set((X_TOK - 2.6) * (1 - vis.scale.x), 0, -3.3 * (1 - vis.scale.x));
    if (vis.visible && (!patchesInit || a !== lastPatchAnim)) {
      patchesInit = true; lastPatchAnim = a;
      for (let i = 0; i < 16; i++) {
        const cx = (i % 4) - 1.5, cz = Math.floor(i / 4) - 1.5, s = frac(a * .22 + i / 16 * .6);
        patchP0.set(X_TOK - 2.6 + cx * .42, .52, -3.3 + cz * .42);
        patchP1.set(X_TOK + 1.3 + (i % 8) * .44, Y0, -.95 - Math.floor(i / 8) * .44);
        const u = ease(clamp((s - .15) / .7)); dummy.position.lerpVectors(patchP0, patchP1, u); dummy.position.y += Math.sin(u * Math.PI) * .9;
        dummy.rotation.set(0, 0, 0); const sc = s < .9 ? 1 : (1 - s) * 10; dummy.scale.set(.36 * sc, .07 + u * .2, .36 * sc); dummy.updateMatrix(); patches.setMatrixAt(i, dummy.matrix);
      }
      patches.instanceMatrix.needsUpdate = true;
    }
  } };
})();

/* ---------------- the tower ---------------- */
const Tower = (() => {
  const g = new THREE.Group(); scene.add(g);
  const base = box(4.5, .62, 4.5, M.plinth, 0, .31, 0, g); base.name = 'tower-plinth';
  const embedding = modelKit.makeEmbedding(PM); embedding.g.position.set(0, 0, 2.25); g.add(embedding.g);
  // Three chamfered quadrants per layer leave a readable cutaway around four parallel mHC conduits.
  const QUAD = [[1.3, 1.3, -1, -1], [2.0, 1.3, .65, -1], [1.3, 2.0, -1, .65]], NQ = QUAD.length;
  const plates = new THREE.InstancedMesh(CHAMFER, lam(colors.plate), NPL * NQ); plates.name = SPEC.render('{layers}-chamfered-layers'); g.add(plates);
  for (let i = 0; i < NPL; i++) QUAD.forEach(([sx, sz, px, pz], q) => { dummy.position.set(px, PLATE0 + i * PSTEP, pz); dummy.rotation.set(0, 0, 0); dummy.scale.set(sx, .13, sz); dummy.updateMatrix(); plates.setMatrixAt(i * NQ + q, dummy.matrix); plates.setColorAt(i * NQ + q, new THREE.Color(HEX.graphite)); });
  // Four parallel conduits represent the four 7,168-wide mHC streams; collars mark learned mixing.
  const ROD0 = .4, ROD1 = TOWER_TOP + .1, NSTR = N_STREAMS, NCOL = 7;
  for (let k = 0; k < NSTR; k++) {
    const a = k * 2 * Math.PI / NSTR + Math.PI / 4;
    const rod = new THREE.Mesh(new THREE.CapsuleGeometry(.036, ROD1 - ROD0, 4, 8), k % 2 ? M.steelL : M.steel);
    rod.name = 'residual-stream-' + (k + 1);
    rod.position.set(Math.cos(a) * .11, (ROD0 + ROD1) / 2, Math.sin(a) * .11); g.add(rod);
  }
  const collars = new THREE.InstancedMesh(new THREE.TorusGeometry(.15, .018, 6, 24), M.steel, NCOL); g.add(collars);
  for (let i = 0; i < NCOL; i++) { dummy.position.set(0, ROD0 + .3 + i * (ROD1 - ROD0 - .6) / (NCOL - 1), 0); dummy.rotation.set(Math.PI / 2, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); collars.setMatrixAt(i, dummy.matrix); }
  // 4-to-1 stream reduction collar + Final RMSNorm calibration ring + unembedding vocabulary deck
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(.54, .062, 8, 32), M.steel); crownRing.rotation.x = Math.PI / 2; crownRing.position.y = TOWER_TOP + .09; g.add(crownRing);
  const normRing = new THREE.Mesh(new THREE.TorusGeometry(.34, .032, 8, 28), M.serve); normRing.rotation.x = Math.PI / 2; normRing.position.y = TOWER_TOP + .15; g.add(normRing);
  box(3.52, .06, .42, M.slab, 0, TOWER_TOP + .19, .2, g);
  box(1.86, .05, .36, M.steelL, 0, TOWER_TOP + .19, -1.05, g);
  // LM head bars
  const NB = 25, bars = new THREE.InstancedMesh(BOX, lam(0xffffff), NB); bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(bars);
  const barH = Array.from({ length: NB }, (_, i) => .12 + .55 * Math.exp(-Math.pow((i - 12) / 5, 2)) * (.6 + .4 * Math.sin(i * 2.7) ** 2));
  barH[12] = 1.9; barH[9] = .85; barH[15] = .7;
  const NM = 13, mtp = new THREE.InstancedMesh(BOX, M.steel, NM); mtp.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(mtp);
  const mtpH = Array.from({ length: NM }, (_, i) => .1 + .45 * Math.exp(-Math.pow((i - 6) / 3, 2)) * (.5 + .5 * Math.cos(i * 1.9) ** 2));
  // gradient rings
  const rings = [0, 1, 2].map((k) => { const r = new THREE.Mesh(new THREE.TorusGeometry(2.05, .075, 8, 56), M.train); r.name = 'backprop-gradient-' + k; r.rotation.x = Math.PI / 2; g.add(r); return r; });
  shadow(0, 0, 8, 8, .5, g);
  const pale = new THREE.Color(colors.hardwarePlinth), graph = new THREE.Color(colors.hardwareSlate), flashC = new THREE.Color(HEX.token), sweepC = new THREE.Color(colors.ground), gradC = new THREE.Color(HEX.train), c = new THREE.Color();
  const tokC = new THREE.Color(HEX.token), inkC = new THREE.Color(HEX.ink2);
  modelKit.mergeStatic(g, rings);
  modelKit.mergeStatic(embedding.g, [embedding.selectedRow, embedding.vector]);
  let platesInit = false, pTr = NaN, pBy = NaN, pGv = NaN, pFl = NaN, pLy = NaN, pA = NaN;
  let barsMatInit = false, bLv = NaN, bA = NaN;
  let barsColInit = false, bWinHot = false;
  let mtpInit = false, lastMtpLv = NaN;
  return { g, invalidate() { platesInit = false; barsMatInit = false; barsColInit = false; mtpInit = false; }, update(S) {
    g.position.x = S.tower.x;
    const a = S.anim, tr = S.tower.trained;
    // gradient rings
    const gv = S.v.grad;
    rings.forEach((r, k) => { const s = frac(a * .42 + k / 3); r.position.y = lerp(TOWER_TOP + .2, PLATE0, s); r.visible = gv > .02; r.scale.setScalar(Math.max(.001, gv) * (1 + .03 * Math.sin(s * 9))); });
    const by = S.bead.visible && Math.abs(S.bead.pos.x - S.tower.x) < .6 ? S.bead.pos.y : -99;
    const flV = S.v.flicker, gvEff = gv > .02 ? gv : 0, lyV = S.v.layers > .02 ? S.v.layers : 0;
    const platesA = (flV > 0 || gvEff > 0 || lyV > 0) ? a : 0;
    if (!platesInit || tr !== pTr || by !== pBy || gvEff !== pGv || flV !== pFl || lyV !== pLy || platesA !== pA) {
      platesInit = true; pTr = tr; pBy = by; pGv = gvEff; pFl = flV; pLy = lyV; pA = platesA;
      for (let i = 0; i < NPL; i++) {
        const y = PLATE0 + i * PSTEP;
        c.copy(pale).lerp(graph, tr);
        const fl = flV * (1 - tr * .5) * .5 * (.5 + .5 * Math.sin(a * 6.3 + i * 1.73) * Math.sin(a * 2.1 + i * .61));
        if (fl > 0) c.lerp(pale, fl * .55);
        const fv = Math.exp(-Math.pow((by - y) / .55, 2)) * .7; if (fv > .01) c.lerp(flashC, fv);
        if (gvEff > 0) { let rv = 0; rings.forEach(r => rv = Math.max(rv, Math.exp(-Math.pow((r.position.y - y) / .3, 2)))); c.lerp(gradC, rv * .55 * gvEff); }
        if (lyV > 0) { const sweep = frac(a * .35) * (NPL + 10) - 5; c.lerp(sweepC, Math.exp(-Math.pow((sweep - i) / 1.6, 2)) * .6 * lyV); }
        for (let q = 0; q < NQ; q++) plates.setColorAt(i * NQ + q, c);
      }
      plates.instanceColor.needsUpdate = true;
    }
    // logits
    const lv = Math.max(S.v.logits, S.headHot);
    const barsA = lv > 0 ? a : 0;
    if (!barsMatInit || lv !== bLv || barsA !== bA) {
      barsMatInit = true; bLv = lv; bA = barsA;
      for (let i = 0; i < NB; i++) {
        // Reconstruct the exact pose on a seek; frame-history damping drifts on A → B → A.
        const h = lerp(.1, barH[i] * (1 + .12 * Math.sin(a * 3 + i)), lv);
        dummy.position.set(-1.62 + i * .135, TOWER_TOP + .22 + h / 2, .2); dummy.rotation.set(0, 0, 0); dummy.scale.set(.09, h, .09); dummy.updateMatrix(); bars.setMatrixAt(i, dummy.matrix);
      }
      bars.instanceMatrix.needsUpdate = true;
    }
    const winHot = S.winnerHot > .5;
    if (!barsColInit || winHot !== bWinHot) {
      barsColInit = true; bWinHot = winHot;
      for (let i = 0; i < NB; i++) bars.setColorAt(i, i === 12 && winHot ? tokC : inkC);
      bars.instanceColor.needsUpdate = true;
    }
    const mtpLv = Math.max(.25, lv * .9);
    if (!mtpInit || mtpLv !== lastMtpLv) {
      mtpInit = true; lastMtpLv = mtpLv;
      for (let i = 0; i < NM; i++) { const h = lerp(.08, mtpH[i], mtpLv); dummy.position.set(-.8 + i * .135, TOWER_TOP + .22 + h / 2, -1.05); dummy.rotation.set(0, 0, 0); dummy.scale.set(.08, h, .08); dummy.updateMatrix(); mtp.setMatrixAt(i, dummy.matrix); }
      mtp.instanceMatrix.needsUpdate = true;
    }
    // The selected library row carries a segmented activation vector strip toward the residual conduits.
    embedding.selectedRow.position.y = .51 + S.v.embed * .04 * Math.sin(a * 2);
    embedding.selectedRow.position.z = .28 + S.v.embed * .92;
    embedding.selectedRow.scale.y = 1 + S.v.embed * .55;
    embedding.vector.position.y = .66 + S.v.embed * .08;
    embedding.vector.position.z = .34 + S.v.embed * 1.02;
    embedding.vector.visible = S.v.embed > .02;
  } };
})();

/* training floor: cluster + context bracket */
const Cluster = (() => {
  const g = new THREE.Group(); scene.add(g);
  const n = 24, racks = new THREE.InstancedMesh(BOX, lam(0xffffff), n);
  for (let i = 0; i < n; i++) { dummy.position.set(X_TRAIN - 3.6 + (i % 8) * 1.03, .75, -6.4 - Math.floor(i / 8) * 1.15); dummy.rotation.set(0, 0, 0); dummy.scale.set(.82, 1.5, .78); dummy.updateMatrix(); racks.setMatrixAt(i, dummy.matrix); racks.setColorAt(i, new THREE.Color(colors.hardwareSlate)); }
  g.add(racks); shadow(X_TRAIN, -7.5, 11, 5, .4, g); box(9.6, .06, 4.1, M.plinth, X_TRAIN, .03, -7.55, g);
  box(7, .06, 7, M.plinth, X_TRAIN, .03, 0, g); box(7, .06, 7, M.plinth, X_TOWER, .03, 0, g);
  const lit = new THREE.Color(colors.cache), dark = new THREE.Color(colors.hardwareSlate);
  const br = new THREE.Group(); scene.add(br);
  const tabL = box(.08, .9, .55, M.train, 0, .45, 0, br), tabR = box(.08, .9, .55, M.train, 0, .45, 0, br), bar = box(1, .07, .07, M.train, 0, .9, 0, br);
  let clusterInit = false, lastDark = false, lastA = NaN, lastOn = NaN;
  return { invalidate() { clusterInit = false; lastDark = false; lastA = NaN; lastOn = NaN; }, update(S) {
    const a = S.anim, on = S.v.cluster;
    if (on <= .05) {
      if (!clusterInit || !lastDark) {
        for (let i = 0; i < n; i++) racks.setColorAt(i, dark);
        racks.instanceColor.needsUpdate = true;
        clusterInit = true; lastDark = true; lastA = NaN; lastOn = on;
      }
    } else if (!clusterInit || lastDark || a !== lastA || on !== lastOn) {
      for (let i = 0; i < n; i++) racks.setColorAt(i, Math.sin(a * 5.1 + i * 2.3) * Math.sin(a * 1.7 + i) > .35 ? lit : dark);
      racks.instanceColor.needsUpdate = true;
      clusterInit = true; lastDark = false; lastA = a; lastOn = on;
    }
    br.visible = S.v.ctx > .01; const L = lerp(1.2, 9.6, S.ctx), xr = X_TRAIN - 3.6;
    tabR.position.x = xr; tabL.position.x = xr - L; bar.scale.x = L; bar.position.x = xr - L / 2; br.scale.y = Math.max(.001, S.v.ctx);
  }, bracketLeft: (out) => setV3(out, X_TRAIN - 3.6 - lerp(1.2, 9.6, State.ctx), 1.05, 0) };
})();

/* ---------------- stations 4–5: post-training, release ---------------- */
const Post = (() => {
  const g = new THREE.Group(); scene.add(g);
  const gx = X_POST + 7.2;
  box(.18, 5.7, .18, M.slab, gx, 2.85, -4.1, g); box(.18, 5.7, .18, M.slab, gx, 2.85, 4.1, g); box(.26, .26, 8.6, M.train, gx, 5.7, 0, g);
  shadow(gx, 0, 2, 9.5, .35, g);
  const Z = Array.from({ length: 8 }, (_, i) => -3.5 + i);
  const WIN = [1, 0, 1, 1, 0, 0, 1, 0];
  const arcs = Z.map((z, i) => {
    const c = new THREE.QuadraticBezierCurve3(V3(X_POST + .9, HEAD_Y + .3, z * .08), V3(X_POST + 4.6, HEAD_Y + 3.0, z * .75), V3(gx - .1, 5.95, z));
    let m;
    if (WIN[i]) m = tube(c, .045, M.ink, 40);
    else { const geo = new THREE.TubeGeometry(c, 40, .035, 6, false); m = new THREE.Mesh(geo, M.steel); }
    if (!WIN[i]) {
      // Alternating tube segments share an index buffer and one draw.
      const geo = m.geometry;
      const index = geo.index.array;
      const stride = index.length / 40;
      const visible = [];
      for (let s = 0; s < 40; s += 4) {
        visible.push(...index.slice(s * stride, (s + 2) * stride));
      }
      geo.setIndex(visible);
    }
    m.userData.total = m.geometry.index.count;
    g.add(m);
    return m;
  });
  const marks = Z.map((z, i) => { const o = new THREE.Group(); o.position.set(gx, 6.1, z); g.add(o); if (WIN[i]) box(.3, .3, .3, M.tool, 0, 0, 0, o); else edgesBox(.3, .3, .3, HEX.ink, o); return o; });
  // reference model + tether
  const ghost = new THREE.Group(); g.add(ghost); ghost.position.set(X_POST - 6, 0, -3.6);
  const ge = edgesBox(3.3, TOWER_TOP - .7, 3.3, HEX.ink2, ghost); ge.position.y = (TOWER_TOP + .7) / 2;
  const tg = new THREE.BufferGeometry().setFromPoints([V3(X_POST - 6, TOWER_TOP, -3.6), V3(X_POST - 3.5, TOWER_TOP + 1.6, -1.8), V3(X_POST - 1.6, TOWER_TOP + .2, 0)]);
  const tether = new THREE.Line(tg, new THREE.LineDashedMaterial({ color: HEX.ink, dashSize: .3, gapSize: .2 })); tether.computeLineDistances(); g.add(tether);
  // constitution
  const ctex = texCanvas(256, 340, (c, w, h) => { c.fillStyle = theme.css.ground; c.fillRect(0, 0, w, h); c.fillStyle = theme.css.ink; c.font = '700 26px "Roboto Flex", sans-serif'; c.fillText('Constitution', 22, 46);
    c.fillStyle = theme.css['hardware-body']; for (let i = 0; i < 12; i++) c.fillRect(22, 74 + i * 20, 160 + ((i * 53) % 50), 6); c.strokeStyle = theme.css.ink; c.lineWidth = 3; c.strokeRect(1.5, 1.5, w - 3, h - 3); });
  const cons = new THREE.Group(); g.add(cons); cons.position.set(X_POST + 3.8, 0, -5.6);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2), new THREE.MeshBasicMaterial({ map: ctex, side: THREE.DoubleSide })); sheet.position.set(0, 1.85, 0); sheet.rotation.y = -.35; cons.add(sheet);
  box(.08, .9, .08, M.steel, 0, .45, 0, cons); shadow(0, 0, 1.6, 1.2, .35, cons);
  const cline = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(X_POST + 4.5, 2.6, -5.5), V3(gx, 5.6, -4.1)]), new THREE.LineDashedMaterial({ color: HEX.ink, dashSize: .25, gapSize: .18 })); cline.computeLineDistances(); g.add(cline);
  // SFT demo tiles
  const demo = new THREE.InstancedMesh(BOX, M.steelL, 8); demo.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(demo);
  return { g, update(S) {
    const a = S.anim, rl = S.v.rl;
    arcs.forEach((m, i) => { m.visible = rl > .01; const grow = clamp((frac(a * .28) * 1.6 - i * .05));
      const total = m.geometry.index.count;
      const n = Math.floor(total * Math.min(1, grow * 1.25) * rl / 3) * 3;
      m.geometry.setDrawRange(0, n); });
    marks.forEach((o) => { const on = rl * sstep(.55, .7, frac(a * .28)); o.visible = on > .02; o.scale.setScalar(Math.max(.001, on)); });
    ghost.visible = S.v.ghost > .01; tether.visible = ghost.visible; ghost.scale.y = Math.max(.001, S.v.ghost);
    cons.visible = S.v.cons > .01; cline.visible = cons.visible; cons.scale.setScalar(Math.max(.001, S.v.cons));
    demo.visible = S.v.sft > .01;
    if (demo.visible) { for (let i = 0; i < 8; i++) { const s = frac(a * .25 + i / 8); dummy.position.set(lerp(S.tower.x - 9, S.tower.x - 1.6, s), Y0, 0); dummy.rotation.set(0, 0, 0); const sc = S.v.sft * clamp((1 - s) * 8) * clamp(s * 8); dummy.scale.set(.6 * sc, .32 * sc, .32 * sc); dummy.updateMatrix(); demo.setMatrixAt(i, dummy.matrix); } demo.instanceMatrix.needsUpdate = true; }
  } };
})();

const Gate = (() => {
  const g = new THREE.Group(); scene.add(g);
  box(.44, 15.8, .44, M.slab, X_REL, 7.9, -2.8, g); box(.44, 15.8, .44, M.slab, X_REL, 7.9, 2.8, g); box(.62, .62, 6.2, M.train, X_REL, 15.8, 0, g);
  shadow(X_REL, -2.8, 1.6, 1.6, .45, g); shadow(X_REL, 2.8, 1.6, 1.6, .45, g); box(1.6, .06, 7.2, M.plinth, X_REL, .03, 0, g);
  const scan = box(.32, .32, 5.4, M.train, X_REL, 3, 0, g);
  const lamps = Array.from({ length: 6 }, (_, i) => { const o = new THREE.Group(); o.position.set(X_REL + .42, 15.8, -2.2 + i * .88); g.add(o); edgesBox(.08, .62, .62, HEX.ink, o); const f = box(.08, .62, .62, M.tool, 0, 0, 0, o); return f; });
  modelKit.mergeStatic(g, [scan]);
  return { g, update(S) {
    const s = S.v.scan, a = S.anim;
    scan.visible = s > .02; scan.position.y = lerp(1, 14.8, .5 + .5 * Math.sin(a * 1.4));
    lamps.forEach((f, i) => { const on = Math.max(S.lampsOn - i, 0) >= 1 ? 1 : clamp(S.lampsOn - i); f.scale.setScalar(Math.max(.001, on)); });
  } };
})();

/* ---------------- serving floor ---------------- */
const Serve = (() => {
  const g = new THREE.Group(); scene.add(g);
  const intake = new THREE.Mesh(new THREE.TorusGeometry(.74, .11, 12, 40), M.serve); intake.name = 'request-intake'; intake.position.set(X_INTAKE, Y0, 0); intake.rotation.y = Math.PI / 2; g.add(intake);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(.6, .045, 8, 40), M.steel); hoop.position.set(X_INTAKE + 1.4, Y0, 0); hoop.rotation.y = Math.PI / 2; g.add(hoop);
  box(4.4, .06, 2.2, M.plinth, X_INTAKE + .6, .03, 0, g); shadow(X_INTAKE, 0, 2.4, 2.4, .35, g);
  const sampler = modelKit.makeSampler(PM); sampler.g.position.set(X_SAMPLE, 0, 0); g.add(sampler.g);
  shadow(X_SAMPLE, 0, 2.4, 2.4, .35, g);
  const detok = modelKit.makeDetokenizer(PM); detok.g.position.set(X_STREAM, 0, 0); detok.g.visible = false; g.add(detok.g);
  const intakeGate = modelKit.makeTokenizer(PM, PM.brass); intakeGate.g.position.set(X_INTAKE + 2.1, 0, 0);
  intakeGate.g.scale.setScalar(.55); intakeGate.g.visible = false; g.add(intakeGate.g);
  const template = new THREE.Group(); template.name = 'chat-template-order'; g.add(template);
  ['tools', 'system', 'messages'].forEach((name, i) => {
    const slab = box(1.2 + i * .35, .16, .8, i === 0 ? M.tool : i === 1 ? M.serve : M.slab,
      X_INTAKE - 1.4 + i * 1.45, .3 + i * .24, -1.6, template);
    slab.name = 'template-' + name; slab.rotation.y = -.15;
  });
  template.visible = false;
  const toolChoice = new THREE.Mesh(new THREE.TorusGeometry(.34, .07, 10, 40), PM.pine);
  toolChoice.name = 'reasoning-tool-choice'; toolChoice.position.set(X_STREAM - 2.6, 1.05, -1.8); toolChoice.visible = false; g.add(toolChoice);
  const parisAttention = tube(new THREE.QuadraticBezierCurve3(V3(X_SAMPLE, Y0, 0),
    V3((X_SAMPLE + X_INTAKE) / 2, 4.2, 2.1), V3(X_INTAKE + 2, Y0, 0)), .026, bas(colors.attention), 40);
  parisAttention.name = 'paris-prompt-attention'; parisAttention.visible = false; g.add(parisAttention);
  // Grounded output classifier scanner arch instead of a lone ring floating in space
  box(1.1, .08, 1.56, M.slab, X_STREAM + 1.15, .04, 0, g);
  for (const z of [-.64, .64]) box(.12, 1.32, .12, M.steel, X_STREAM + 1.15, .68, z, g);
  const outHoop = new THREE.Mesh(new THREE.TorusGeometry(.64, .085, 10, 40), M.serve); outHoop.position.set(X_STREAM + 1.15, Y0 + .12, 0); outHoop.rotation.y = Math.PI / 2; g.add(outHoop);
  // thinking lane barrier
  const barrier = box(.1, 1, 1, M.ink, X_STREAM - 2.6, .5, -1.8, g);
  const laneM = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: colors.grid })); laneM.scale.set(X_STREAM - 2.6 - (X_TOWER + 3.2), .012, .05); laneM.position.set((X_STREAM - 2.6 + X_TOWER + 3.2) / 2, .02, -1.8); g.add(laneM);
  // Bus plinth linking the serving tower to the Paged HBM KV Cache bank
  box(2.8, .08, 1.2, M.plinth, X_TOWER + 2.3, .04, 2.2, g);
  const cache = modelKit.makeKVCache(PM); cache.g.position.set(X_TOWER + 2.4, 0, 2.7); g.add(cache.g);
  // batch rows
  const batch = new THREE.InstancedMesh(BOX, lam(colors.hardwareFrame), 12); batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(batch);
  // thinking tiles (hollow)
  const thinking = Array.from({ length: 11 }, () => { const e = edgesBox(.62, .32, .32, HEX.ink, g); e.visible = false; return e; });
  const draft = edgesBox(.66, .34, .34, HEX.token, g); draft.visible = false;
  const stex = texCanvas(550, 350, () => {});
  stex.generateMipmaps = false; stex.minFilter = THREE.LinearFilter;
  if (renderer) stex.anisotropy = renderer.userData?.software ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const screenMaterial = new THREE.MeshPhysicalMaterial({ color: colors.plate, map: stex,
    emissive: colors.plate, emissiveMap: stex, emissiveIntensity: .18,
    roughness: .16, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: .8 });
  const screenModel = modelKit.makeScreen(PM, screenMaterial);
  const scr = screenModel.g; g.add(scr); scr.position.set(X_SCREEN + 2.7, 0, 0);
  shadow(0, 0, 6.5, 2.5, .5, scr);
  const benchModel = modelKit.makeToolBench(PM);
  const bench = benchModel.g; g.add(bench); bench.position.set(X_BENCH, 0, Z_BACK - 2.6);
  shadow(0, 0, 3.6, 2.8, .45, bench);
  // compaction block
  const compact = box(2.8, .34, .34, M.ink, X_INTAKE + 3.2, Y0, 0, g); compact.visible = false;
  modelKit.mergeStatic(sampler.g, [sampler.pointer, sampler.winner]);
  modelKit.mergeStatic(cache.g);
  modelKit.mergeStatic(detok.g, [detok.text]);
  modelKit.mergeStatic(intakeGate.g, [intakeGate.blade]);
  modelKit.mergeStatic(scr);
  modelKit.mergeStatic(bench, [benchModel.inputPort, benchModel.outputPort]);
  modelKit.mergeStatic(g, [intake, toolChoice, parisAttention, barrier, laneM, compact]);
  let screenKey = '';
  function drawScreen(state) {
    const key = JSON.stringify(state); if (key === screenKey) return; screenKey = key;
    const c = stex.userData.g, w = 1100, h = 700;
    c.setTransform(.5, 0, 0, .5, 0, 0);
    c.fillStyle = theme.css.plate; c.fillRect(0, 0, w, h);
    c.fillStyle = theme.css.ink; c.fillRect(0, 0, w, 72);
    c.fillStyle = theme.css.token; c.fillRect(28, 22, 16, 28);
    c.fillStyle = theme.css.plate; c.font = '700 30px "Roboto Flex", sans-serif'; c.fillText('your app', 58, 46);
    c.fillStyle = theme.css.inset; c.font = '500 23px "Martian Mono", monospace'; c.fillText(state.plain?.header ?? 'POST /v1/messages · SSE', w - 365, 45);
    // user bubble
    c.fillStyle = theme.css.inset; c.fillRect(w - 636, 98, 604, 78);
    c.strokeStyle = theme.css.grid; c.lineWidth = 2; c.strokeRect(w - 636, 98, 604, 78);
    c.fillStyle = theme.css.ink; c.font = '600 28px "Roboto Flex", sans-serif'; c.fillText('What’s the weather in Paris right now?', w - 612, 147);
    let y = 236; c.font = '500 26px "Martian Mono", monospace';
    const line = (txt, col = theme.css.ink, font) => { c.fillStyle = col; if (font) c.font = font; c.fillText(txt, 34, y); y += 46; };
    if (state.status) line('● ' + state.status, theme.css.muted, '600 25px "Martian Mono", monospace');
    if (state.call) {
      c.fillStyle = theme.css.ground; c.fillRect(26, y - 34, w - 52, 102);
      c.strokeStyle = theme.css.ink; c.lineWidth = 2.5; c.strokeRect(26, y - 34, w - 52, 102);
      line(state.plain?.tool ?? 'tool_use · get_weather', theme.css.mark, '700 25px "Martian Mono", monospace');
      line(state.call, theme.css.ink, '600 26px "Martian Mono", monospace'); y += 16;
    }
    if (state.result) {
      c.fillStyle = theme.css.inset; c.fillRect(26, y - 34, w - 52, 58);
      c.strokeStyle = theme.css.tool; c.lineWidth = 2.5; c.strokeRect(26, y - 34, w - 52, 58);
      line(state.result, theme.css.tool, '600 25px "Martian Mono", monospace'); y += 14;
    }
    if (state.answer !== undefined) {
      c.font = '700 40px "Roboto Flex", sans-serif'; c.fillStyle = theme.css.ink; c.fillText(state.answer, 34, y + 16); y += 72;
    }
    if (state.stop) {
      c.fillStyle = theme.css.inset; c.fillRect(0, h - 58, w, 58);
      c.font = '600 24px "Martian Mono", monospace'; c.fillStyle = theme.css.ink; c.fillText(state.stop, 34, h - 22);
    }
    stex.needsUpdate = true;
  }
  drawScreen({ status: 'waiting for input' });
  const lanes = [1.55, -1.55];
  let kvForce = false;
  return { g, drawScreen, resetScreen() { screenKey = ''; }, invalidate() { kvForce = true; }, update(S) {
    const a = S.anim;
    bench.visible = S.v.bench > .01;
    bench.scale.setScalar(Math.max(.001, S.v.bench));
    scr.visible = S.v.screen > .01;
    scr.scale.setScalar(Math.max(.001, S.v.screen));
    cache.g.visible = S.v.sampler < .99;
    cache.g.scale.setScalar(Math.max(.001, 1 - S.v.sampler));
    if (cache.g.visible) { cache.setFill(S.kv, kvForce); kvForce = false; }
    const sample = sstep(.12, .78, S.prog);
    sampler.pointer.rotation.z = lerp(-1.9, .82, sample);
    sampler.winner.scale.setScalar(.8 + .2 * sstep(.65, .9, S.prog));
    detok.g.visible = S.v.detokenize > .01;
    detok.g.scale.setScalar(Math.max(.001, S.v.detokenize));
    detok.text.scale.x = .3 + .7 * sstep(.2, .8, S.prog);
    intakeGate.g.visible = S.v.intakeTokenizer > .01;
    intakeGate.g.scale.setScalar(.55 * Math.max(.001, S.v.intakeTokenizer));
    template.visible = S.v.template > .01;
    template.scale.setScalar(Math.max(.001, S.v.template));
    toolChoice.visible = S.v.toolChoice > .01;
    toolChoice.scale.setScalar(Math.max(.001, S.v.toolChoice));
    toolChoice.rotation.z = .35 * sstep(.2, .8, S.prog);
    parisAttention.visible = S.v.parisAttention > .01;
    // batch
    batch.visible = S.v.batch > .01;
    // batch: two other users' prompts ride as contiguous rows beside ours and merge into the same forward pass
    if (batch.visible) for (let i = 0; i < 12; i++) { const L = i % 2, j = Math.floor(i / 2), s = frac(a * .16 + L * .37); const head = lerp(X_INTAKE + 4.2, X_TOWER - 1.7, s); const x = head - j * .66;
      const z = lanes[L] * (1 - sstep(.8, 1, s)); const fade = clamp((x - X_INTAKE - 1.2) * 2) * clamp((X_TOWER - 1.6 - x) * 3);
      dummy.position.set(x, Y0, z); dummy.rotation.set(0, 0, 0); const sc = S.v.batch * fade; dummy.scale.set(.56 * sc + 1e-4, .3 * sc + 1e-4, .3 * sc + 1e-4); dummy.updateMatrix(); batch.setMatrixAt(i, dummy.matrix); }
    if (batch.visible) batch.instanceMatrix.needsUpdate = true;
    // thinking tiles
    const tv = S.v.thinking;
    thinking.forEach((e, i) => { const s = frac(a * .2 + i / 11); const x = lerp(X_TOWER + 3.6, X_STREAM - 3.1, Math.min(1, s * 1.15)); e.visible = tv > .02 && s < .96 && i < S.effort;
      e.position.set(x, Y0 + Math.max(0, (.12 - s) * 30) * .4, -1.8); e.scale.setScalar(Math.max(.001, tv * clamp(s * 12))); });
    barrier.visible = laneM.visible = tv > .02 || S.v.lane > .02;
    // draft
    draft.visible = S.v.draft > .02 && S.bead.visible && S.bead.pos.y < 1.2 && S.bead.pos.x > X_TOWER + 3;
    if (draft.visible) { draft.position.set(S.bead.pos.x + .95, Y0, 0); draft.scale.setScalar(.6 + .4 * frac(a * 1.8)); }
    compact.visible = S.v.compact > .02; compact.scale.x = Math.max(.001, S.v.compact);
    if (scr.visible) drawScreen(S.screen);
  } };
})();

/* ---------------- callouts: attention + MoE ---------------- */
const Callouts = (() => {
  const g = new THREE.Group(); scene.add(g);
  const AX = X_TOWER - 13.5, AY = 7.4, AZ = 4.4, SP = .72;
  const att = new THREE.Group(); g.add(att);
  // Datum rail beneath context sequence positions (past/window, active query, masked future)
  box(16.6 * SP, .09, .54, M.slab, AX + 7.8 * SP, AY - .24, AZ, att);
  box(4.2 * SP, .05, .42, M.steelL, AX + 9.5 * SP, AY - .18, AZ, att);
  const keys = new THREE.InstancedMesh(BOX, M.ink, 12); att.add(keys);
  for (let i = 0; i < 12; i++) { dummy.position.set(AX + i * SP, AY, AZ); dummy.rotation.set(0, 0, 0); dummy.scale.set(.56, .3, .3); dummy.updateMatrix(); keys.setMatrixAt(i, dummy.matrix); }
  box(TOKW, .34, .34, new THREE.MeshBasicMaterial({ color: HEX.token }), AX + 12 * SP, AY, AZ, att);
  // RoPE rotary phase ring around the Query launch position
  const ropeRing = new THREE.Mesh(new THREE.TorusGeometry(.38, .024, 8, 28), M.serve);
  ropeRing.position.set(AX + 12 * SP, AY, AZ + .2); att.add(ropeRing);
  [0, 1, 2, 3].forEach(i => { const e = edgesBox(.56, .3, .3, colors.hardwareFrame, att); e.position.set(AX + (13 + i) * SP + .1, AY, AZ); });
  // Prominent stepped Causal Mask shield + top stop-bar blocking future positions (> n)
  const mask = box(.14, 1.32, 1.08, M.train, AX + 12.55 * SP, AY + .24, AZ, att); mask.name = 'causal-mask';
  box(3.15 * SP, .075, .76, M.train, AX + 14.2 * SP, AY + .78, AZ, att);
  const W = [.15, .1, .1, .12, .3, .1, .25, .9, .75, .2, .35, .5];
  const arcD = W.map((w, i) => { const c = new THREE.QuadraticBezierCurve3(V3(AX + 12 * SP, AY + .18, AZ), V3(AX + (i + 12) / 2 * SP, AY + 1.0 + (12 - i) * .16, AZ), V3(AX + i * SP, AY + .16, AZ)); const m = tube(c, .012 + .05 * w, bas(colors.attention), 36); m.name = 'attention-dense-' + i; att.add(m); return m; });
  const sp = new THREE.Group(); att.add(sp);
  // Compressed summary cartridges (4:1 compressed history blocks + brass latent summary header on selected top-k block)
  [0, 1].forEach(b => {
    const bx = AX + (b * 4 + 1.5) * SP;
    box(4 * SP - .18, b === 1 ? .42 : .3, .38, b === 1 ? M.ink : M.steelL, bx, AY + (b === 1 ? .05 : 0), AZ, sp);
    if (b === 1) box(4 * SP - .28, .065, .42, M.serve, bx, AY + .29, AZ, sp);
    for (let s = -1; s <= 1; s++) box(.035, b === 1 ? .44 : .32, .42, M.steel, bx + s * .68, AY + (b === 1 ? .05 : 0), AZ, sp);
  });
  // CSA lightweight indexer ring perched at the indexer callout anchor
  const idxRing = new THREE.Mesh(new THREE.TorusGeometry(.28, .028, 8, 24), M.serve);
  idxRing.position.set(AX + 5.5 * SP, AY + 1.72, AZ); sp.add(idxRing);
  const arcS = [[5.5, .8], [8, .3], [9, .55], [10, .4], [11, .7]].map(([x, w]) => { const c = new THREE.QuadraticBezierCurve3(V3(AX + 12 * SP, AY + .18, AZ), V3(AX + (x + 12) / 2 * SP, AY + 1.0 + (12 - x) * .17, AZ), V3(AX + x * SP, AY + .16, AZ)); const m = tube(c, .012 + .05 * w, bas(colors.attention), 36); m.name = 'attention-sparse'; sp.add(m); return m; });
  const lead = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(0, 0, 0), V3(0, 0, 0)]), new THREE.LineDashedMaterial({ color: colors.hardwareFrame, dashSize: .2, gapSize: .14 })); g.add(lead);
  // MoE
  const moe = new THREE.Group(); g.add(moe);
  const MX = X_TOWER - 14, MY = 9.2, MZ = 4.4, CW = .27, ROWS = 16, COLS = Math.ceil(N_EXPERTS / ROWS);
  // Switchyard frame enclosing the 384-expert bank + Weighted Sum Collector Ring on the output edge
  const bankCenterX = MX + 1.9 + (COLS - 1) * CW / 2, bankCenterY = MY - .5 * CW, bankW = COLS * CW + .36, bankH = ROWS * CW + .36;
  box(bankW, bankH, .12, M.slab, bankCenterX, bankCenterY, MZ - .14, moe);
  box(bankW + .12, .08, .22, M.steel, bankCenterX, bankCenterY + bankH / 2 + .02, MZ - .08, moe);
  box(bankW + .12, .08, .22, M.steel, bankCenterX, bankCenterY - bankH / 2 - .02, MZ - .08, moe);
  const collectorX = MX + 1.9 + COLS * CW + .38;
  const collector = new THREE.Mesh(new THREE.TorusGeometry(.32, .048, 10, 32), M.serve);
  collector.name = 'moe-sum-collector'; collector.position.set(collectorX, MY, MZ + .08); moe.add(collector);
  const cells = new THREE.InstancedMesh(CHAMFER, lam(colors.plate), N_EXPERTS); cells.name = SPEC.render('{experts.routed}-expert-bank'); moe.add(cells);
  /* Illustrative slots: V4's six picks, scaled to the bank; spread evenly when a spec asks for more or fewer. */
  const LIT = N_ACTIVE === 6 ? [41, 98, 171, 214, 287, 340].map(i => Math.floor(i * N_EXPERTS / 384)) : Array.from({ length: N_ACTIVE }, (_, k) => Math.floor((k + .5) * N_EXPERTS / N_ACTIVE));
  const pc = new THREE.Color(colors.hardwareBody), lc = new THREE.Color(HEX.token), hotC = new THREE.Color(HEX.train);
  const expertHeroes = Array.from({length: N_ACTIVE}, (_, i) => {
    const hero = modelKit.makeExpert(PM); hero.g.name = 'chosen-expert-' + (i + 1); moe.add(hero.g); return hero;
  });
  function paintMoeBank(entries, collapsed) {
    const byId = new Map(entries.map(e => [e.id, e.weight]));
    for (let i = 0; i < N_EXPERTS; i++) {
      const cx = i % COLS, cy = Math.floor(i / COLS);
      const w = byId.get(i) || 0;
      const zScale = w ? 0.14 + 0.55 * Math.sqrt(w) : 0.08;
      dummy.position.set(MX + 1.9 + cx * CW, MY - ROWS * CW / 2 + cy * CW, MZ + (w ? zScale * 0.45 : 0));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(CW * (w ? .94 : .8), CW * (w ? .94 : .8), zScale);
      dummy.updateMatrix();
      cells.setMatrixAt(i, dummy.matrix);
      cells.setColorAt(i, w ? (collapsed ? hotC : lc) : pc);
    }
    cells.instanceMatrix.needsUpdate = true;
    cells.instanceColor.needsUpdate = true;
    expertHeroes.forEach((hero, index) => {
      const entry = entries[index];
      hero.g.visible = Boolean(entry);
      if (!entry) return;
      const cx = entry.id % COLS, cy = Math.floor(entry.id / COLS);
      hero.g.position.set(MX + 1.9 + cx * CW, MY - ROWS * CW / 2 + cy * CW, MZ + .35);
      hero.g.scale.setScalar(.82 + .18 * Math.sqrt(entry.weight || 0));
    });
  }
  paintMoeBank(LIT.map(id => ({ id, weight: 1 / LIT.length })), false);
  const shared = modelKit.makeExpert(PM, true); shared.g.position.set(MX + .5, MY + 1.1, MZ); moe.add(shared.g);
  const router = modelKit.makeRouter(PM); router.g.position.set(MX + .5, MY - .9, MZ); moe.add(router.g);
  const activeExpertTargets = [...LIT.map(i => { const cx = i % COLS, cy = Math.floor(i / COLS); return V3(MX + 1.9 + cx * CW, MY - ROWS * CW / 2 + cy * CW, MZ + .05); }), V3(MX + .5, MY + 1.1, MZ + .07)];
  const streams = activeExpertTargets.map((p, k) => {
    const c = new THREE.QuadraticBezierCurve3(V3(MX + .5, MY - .9, MZ + .1), V3((MX + .5 + p.x) / 2, (MY - .9 + p.y) / 2 + .5, MZ + .5), p); const m = tube(c, k === 6 ? .03 : .018 + .02 * ((k * 37) % 5) / 4, new THREE.MeshBasicMaterial({ color: HEX.token }), 30); moe.add(m); return m; });
  // Weighted summation return arcs from the 6 active routed experts + 1 shared expert into the Collector Ring
  activeExpertTargets.forEach((p, k) => {
    const end = V3(collectorX, MY, MZ + .1);
    const c = new THREE.QuadraticBezierCurve3(V3(p.x, p.y, p.z + .16), V3((p.x + collectorX) / 2, (p.y + MY) / 2 + (k === 6 ? .65 : .25), MZ + .45), end);
    const ret = tube(c, k === 6 ? .024 : .015, M.serve, 24);
    delete ret.userData.curve;
    moe.add(ret);
  });
  modelKit.mergeStatic(att, [mask, ...arcD]);
  modelKit.mergeStatic(sp, arcS);
  modelKit.mergeStatic(router.g, [router.pointer, router.rim, router.g.getObjectByName('router-wheel')]);
  modelKit.mergeStatic(moe, streams);
  // One instanced draw carries direction along the active connections. The arrows
  // follow lesson progress, never a wall clock; rewinding reconstructs each pose.
  // Sized for the longest path set it animates: dense attention, sparse attention, or the spec's routed experts plus the shared one.
  const signal = new THREE.InstancedMesh(new THREE.ConeGeometry(.105, .31, 8), bas(0xffffff), Math.max(arcD.length, arcS.length, streams.length));
  signal.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  signal.frustumCulled = false;
  signal.userData.connectionSignal = true;
  g.add(signal);
  const signalUp = V3(0, 1, 0), signalDirection = V3(0, 0, 0), signalPos = V3(0, 0, 0);
  const leadA = V3(0, 0, 0), leadB = V3(0, 0, 0);
  const EMPTY_PATHS = [];
  const signalBlue = new THREE.Color(colors.attention);
  const signalToken = new THREE.Color(colors.token);
  // Pre-allocate instanceColor so compileAsync compiles USE_INSTANCING_COLOR upfront instead of mid-scroll at 7.2.
  signal.setColorAt(0, signalBlue); signal.count = 0; signal.visible = false;
  let sigInit = false, sigPaths = null, sigProg = NaN, sigColor = null, sigReduced = false;
  let keysMode = null;
  function setSignals(paths, progress, color, reducedMotion) {
    if (paths.length === 0) {
      if (sigInit && !signal.visible) return;
      signal.visible = false;
      signal.count = 0;
      sigInit = true; sigPaths = null; sigProg = NaN; sigColor = null; sigReduced = false;
      return;
    }
    if (sigInit && signal.visible && paths === sigPaths && progress === sigProg && color === sigColor && reducedMotion === sigReduced) return;
    sigInit = true; sigPaths = paths; sigProg = progress; sigColor = color; sigReduced = reducedMotion;
    signal.visible = true;
    signal.count = paths.length;
    paths.forEach((path, i) => {
      const u = reducedMotion ? .92 : lerp(.08, .92, sstep(i * .012, .82 + i * .012, progress));
      const curve = path.userData.curve;
      curve.getPoint(u, signalPos);
      dummy.position.copy(signalPos);
      dummy.quaternion.setFromUnitVectors(signalUp, curve.getTangent(u, signalDirection).normalize());
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      signal.setMatrixAt(i, dummy.matrix);
      signal.setColorAt(i, color);
    });
    signal.instanceMatrix.needsUpdate = true;
    if (signal.instanceColor) signal.instanceColor.needsUpdate = true;
  }
  const lead2 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(0, 0, 0), V3(0, 0, 0)]), new THREE.LineDashedMaterial({ color: colors.hardwareFrame, dashSize: .2, gapSize: .14 })); g.add(lead2);
  const setLead = (l, a, b) => { const p = l.geometry.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; l.computeLineDistances(); l.geometry.computeBoundingSphere(); };
  return { anchors: { query: out => setV3(out, AX + 12 * SP, AY + .6, AZ), mask: out => setV3(out, AX + 12.55 * SP, AY + .95, AZ), blocks: out => setV3(out, AX + 3.5 * SP, AY + .5, AZ), window: out => setV3(out, AX + 10 * SP, AY + .5, AZ), indexer: out => setV3(out, AX + 5.5 * SP, AY + 1.9, AZ),
      router: out => setV3(out, MX + .5, MY - 1.2, MZ), shared: out => setV3(out, MX + .5, MY + 1.7, MZ), experts: out => setV3(out, MX + 1.9 + COLS / 2 * CW, MY + ROWS * CW / 2 + .25, MZ) },
    invalidate() { sigInit = false; sigPaths = null; keysMode = null; },
    setRouting(k, bias) {
      if (!window.MicroLabs) return;
      // The lab routes over its own 384-expert pool. Keep in-range picks in place and wrap any beyond this
      // spec's bank onto the next free cell, so k picks still light k distinct cells (identity for 384).
      const taken = new Set(), picks = [];
      for (const entry of window.MicroLabs.routeExperts(k, bias)) {
        if (taken.size >= N_EXPERTS) break;
        let id = entry.id % N_EXPERTS;
        while (taken.has(id)) id = (id + 1) % N_EXPERTS;
        taken.add(id); picks.push({ ...entry, id });
      }
      paintMoeBank(picks, bias < 0.05);
    },
    update(S) {
      const va = Math.max(S.v.attn, S.v.attnS), vm = S.v.moe;
      att.visible = va > .01; att.scale.set(1, Math.max(.001, va), 1); att.position.y = AY * (1 - Math.max(.001, va));
      keys.visible = S.v.attn > .01; arcD.forEach(m => m.visible = S.v.attn > .01); sp.visible = S.v.attnS > .01;
      if (S.v.attnS > .01) {
        keys.visible = true;
        if (keysMode !== 'sparse') {
          keysMode = 'sparse';
          for (let i = 0; i < 12; i++) { dummy.position.set(AX + i * SP, AY, AZ); dummy.rotation.set(0, 0, 0); const sc = i < 8 ? 0 : 1; dummy.scale.set(.56 * sc + 1e-4, .3, .3); dummy.updateMatrix(); keys.setMatrixAt(i, dummy.matrix); }
          keys.instanceMatrix.needsUpdate = true;
        }
      } else if (S.v.attn > .01) {
        if (keysMode !== 'dense') {
          keysMode = 'dense';
          for (let i = 0; i < 12; i++) { dummy.position.set(AX + i * SP, AY, AZ); dummy.rotation.set(0, 0, 0); dummy.scale.set(.56, .3, .3); dummy.updateMatrix(); keys.setMatrixAt(i, dummy.matrix); }
          keys.instanceMatrix.needsUpdate = true;
        }
      }
      lead.visible = va > .3; if (lead.visible) setLead(lead, leadA.set(AX + 12 * SP, AY - .2, AZ), leadB.set(S.tower.x + .2, AY, 1.7));
      moe.visible = vm > .01; moe.scale.set(1, Math.max(.001, vm), 1); moe.position.y = MY * (1 - Math.max(.001, vm));
      router.pointer.rotation.z = -1.1 + 2.2 * sstep(.15, .82, S.prog);
      lead2.visible = vm > .3; if (lead2.visible) setLead(lead2, leadA.set(collectorX + .32, MY, MZ + .08), leadB.set(S.tower.x + .2, MY, 1.7));
      setSignals(vm > .01 ? streams : va > .01 ? (S.v.attnS > .01 ? arcS : arcD) : EMPTY_PATHS,
        S.prog, vm > .01 ? signalToken : signalBlue, S.reducedMotion);
    } };
})();

/* ---------------- beats ---------------- */
const J = jOf;
const L6 = [6, 6];
const POST_STATION = [[X_POST - 7, 0, -6], [X_POST + 9, 8.8, 5.5]];
const MODEL_FRAME = [];
for (const x of [-2.3, 2.3]) for (const y of [0, TOWER_TOP + 2.4]) for (const z of [-2.3, 2.3]) {
  MODEL_FRAME.push([X_TOWER + x, y, z]);
}
const ATTENTION_PLATE = [[X_TOWER - 14.1, 6.8, 3.9], [X_TOWER - 1.2, 10.8, 4.9], ...MODEL_FRAME];
const EXPERT_PLATE = [[X_TOWER - 14.2, 6.7, 4], [X_TOWER - 5.2, 11.8, 5.1], ...MODEL_FRAME];
const B = {
  hero: { cam: [51, 60, 152, 51, 2, -3], fov: 26, A: 1.78, ox: 0, oy: .2, loopJ: [0, 1, 24], ph: .62, tags: [], show: { corpus: 1, chop: 1, lane: 1 } },
  p1: { cam: [-1, 15, 38, 1, 1.6, -1], fov: 30, A: 1.78, loopJ: [J('feed', 0), J('tokens', 1), 7], tower: [X_TRAIN, .04], tags: ['s1', 's2'], show: { corpus: 1, chop: 1 } },
  '1a': { cam: [-10, 9, 22, -8, 2.4, -.6], loopJ: [J('feed', 0), J('feed', .6), 4.4], tower: [X_TRAIN, .04], tags: ['r0', 'r1', 'r2', 'r3', 'r4'], show: { corpus: 1 } },
  '1b': { cam: [4, 5.4, 14, 5, 1.1, .6], loopJ: [J('feed', .5), J('feed', 1), 3.4], ph: .3, tower: [X_TRAIN, .04], tags: ['gate', 'reject'], show: { corpus: 1, chop: 1 } },
  '1c': { cam: [11.5, 5, 13.5, 13.4, 1, 0], loopJ: [J('tokens', 0), J('tokens', .55), 3.8], tower: [X_TRAIN, .04], tags: ['blade', 'ribbon'], show: { corpus: 1, chop: 1 } },
  '1d': { cam: [10, 8, 13.5, 11.5, .6, -2.2], loopJ: [J('tokens', 0), J('tokens', .45), 3.8], tower: [X_TRAIN, .04], tags: ['vision'], show: { corpus: 1, chop: 1, vision: 1 } },
  p2: { cam: [27, 19, 50, 27, 6.5, -2], fov: 30, A: 1.78, loopJ: [J('train-up', 0), J('train-up', 1), 4.6], tower: [X_TRAIN, .06], tags: ['s3', 'cluster'], show: { flicker: .4 } },
  '2a': { cam: [13.5, 11, 36, 25.5, 7, 0], loopJ: [J('tokens', .6), J('train-up', 1), 4.6], ph: .8, tower: [X_TRAIN, [.06, .35]], tags: ['head'], show: { flicker: 1, logits: 1 } },
  '2b': { cam: [41, 13, 34, 27, 7, 0], loopJ: [J('train-up', .6), J('absorb', 1), 3.4], tower: [X_TRAIN, [.35, .65]], tags: ['grad'], show: { flicker: 1, grad: 1, logits: .6 } },
  '2c': { cam: [39, 10, -21, 28, 3, -5], loopJ: [J('train-up', 0), J('train-up', 1), 4.6], tower: [X_TRAIN, [.65, .85]], tags: ['cluster'], show: { flicker: 1, cluster: 1, grad: .6 } },
  '2d': { cam: [12, 6.5, 18, 18.5, 1, 0], loopJ: [J('tokens', .3), J('tokens', 1), 3.2], tower: [X_TRAIN, [.85, 1]], tags: ['ctx'], show: { ctx: 1 }, ctx: [0, 1] },
  p3: { cam: [50, 22, 60, 50, 6.5, -1], fov: 30, A: 1.78, parkJ: J('ship-post', 0), tower: [X_TRAIN, 1], tags: ['s4', 's5'] },
  '3a': { cam: [31, 12, 38, 40, 6.5, 0], parkJ: J('ship-post', .3), tower: [[X_TRAIN, X_POST], 1], tags: ['s4'], fit: POST_STATION, show: { sft: 1 } },
  '3b': { cam: [60, 16, 40, 51, 8.6, 0], parkJ: J('ship-post', .7), ph: .6, tower: [X_POST, 1], tags: ['verifier'], fit: POST_STATION, show: { rl: 1, grad: .7 } },
  '3c': { cam: [33, 11, 31, 44, 6.5, -3], parkJ: J('ship-post', .8), tower: [X_POST, 1], tags: ['ref', 'cons'], fit: POST_STATION, show: { ghost: 1, cons: 1 } },
  '3d': { cam: [54, 11, 43, 50, 8.6, 0], parkJ: J('ship-post', .9), ph: .6, tower: [X_POST, 1], tags: ['verifier'], fit: POST_STATION, show: { rl: 1 } },
  '3e': { cam: [70, 9, 39, 58, 8, 0], parkJ: J('ship-rel', .4), tower: [[X_POST, X_REL], 1], tags: ['evals'], show: { scan: 1 }, lamps: [0, 6.2] },
  '3f': { follow: 'tower', off: [8, 12, 40, 0, 7, 0], scrubJ: [J('ship-rel', .55), J('ship-rel', 1)], lamps: L6, tags: [] },
  p4: { cam: [93, 24, 60, 93, 4, -3], fov: 30, A: 1.78, parkJ: J('request', 0), tags: ['s6', 's7', 's8', 's9', 's10', 's11'], lamps: L6 },
  '4a': { cam: [104, 9, 22, 110.5, 1.6, -3.2], loopJ: [J('request', 0), J('request', .75), 5.2], ph: .4, tags: ['screen', 'backtrack'], lamps: L6 },
  '4b': { cam: [68, 6, 14, 74, 1, -.6], loopJ: [J('request', .72), J('serve-up', .2), 4], ph: .7, tags: ['intake'], lamps: L6 },
  '4c': { cam: [74, 9.5, 15, 77.5, .4, 0], loopJ: [J('serve-up', 0), J('serve-up', .45), 4], cache: [X_INTAKE + .6, X_INTAKE + 6.6], tags: ['cache'], lamps: L6 },
  '4d': { cam: [74, 10, 22, 80, 1, 0], loopJ: [J('serve-up', 0), J('serve-up', .5), 4], tags: ['others'], fit: [[X_INTAKE - 2, 0, -2], [X_INTAKE + 14, 3, 3]], show: { batch: 1 }, lamps: L6 },
  p5: { cam: [102, 12, 40, 86, 7, 0], fov: 30, A: 1.78, loopJ: [J('serve-up', 0), J('serve-up', 1), 4.6], tags: ['s7', 'kv'], lamps: L6 },
  '5a': { cam: [77, 8.5, 23, 86, 1.4, 2], loopJ: [J('serve-up', .36), J('serve-up', .56), 3], tags: ['embed'], show: { embed: 1 }, lamps: L6 },
  '5b': { cam: [100, 10, 34, 86, 7, 0], loopJ: [J('serve-up', .5), J('serve-up', 1), 3.6], tags: ['rod'], lamps: L6 },
  '5c': { cam: [78.5, 9.5, 26, 78.5, 7.4, 4], parkJ: J('serve-up', uAtY('serve-up', 7.4)), tags: ['mask'], fit: ATTENTION_PLATE, show: { attn: 1 }, lamps: L6 },
  '5d': { cam: [78.5, 9.6, 26.5, 78.5, 7.4, 4], parkJ: J('serve-up', uAtY('serve-up', 7.4)), tags: ['blocks', 'window', 'indexer'], fit: ATTENTION_PLATE, show: { attnS: 1 }, lamps: L6 },
  '5e': { cam: [76.5, 10.5, 26, 76.5, 9.2, 4.4], parkJ: J('serve-up', uAtY('serve-up', 9.2)), tags: ['router', 'shared', 'experts'], fit: EXPERT_PLATE, show: { moe: 1 }, lamps: L6 },
  '5f': { cam: [103, 8, 34, 86, 6.5, 0], loopJ: [J('serve-up', .5), J('serve-up', 1), 3.4], tags: ['layers'], show: { layers: 1 }, lamps: L6 },
  '5g': { cam: [91.5, 17, 12, 86, 13.6, 0], parkJ: J('serve-up', 1), tags: ['lmhead', 'mtp'], show: { logits: 1 }, winner: 1, lamps: L6 },
  p6: { cam: [99, 20, 52, 99, 5, -2], fov: 30, A: 1.78, loopJ: [J('serve-up', 0), J('stream', 1), 7], tags: ['s7', 's8', 's9'], show: { lane: 1 }, lamps: L6 },
  '6a': { cam: [78, 11, 34, 88, 6.5, 1], loopJ: [J('serve-up', 0), J('serve-up', 1), 3.8], ph: .8, tags: ['kv'], kvFill: true, lamps: L6 },
  '6b': { cam: [100, 5.5, 14, 96, .8, -1.8], parkJ: J('decode', 0), hideBead: true, tags: ['thinking', 'notret'], show: { thinking: 1, logits: .8 }, kv: 15, kvTick: true, lamps: L6 },
  '6c': { cam: [98, 9, 26, 90, 6, 0], loopJ: [J('decode', 0), J('decode', 1), 2.6], ph: .7, tags: ['kv'], show: { draft: 1, logits: 1, lane: 1 }, kv: 15, kvTick: true, winner: 1, lamps: L6 },
  '6d': { cam: [88, 6.2, 13.5, 97.5, 1.5, -.2], loopJ: [J('decode', .6), J('stream', .3), 2.8], ph: .7, tags: ['sampler'], show: { lane: 1 }, lamps: L6 },
  '6e': { cam: [106, 5, 17, 110.5, 2, 0], loopJ: [J('stream', .2), J('stream', 1), 3], ph: .95, tags: ['outcls', 'screen'], fit: [[X_STREAM - 3, 0, -2], [X_SCREEN + 4.5, 6, 2]], show: { lane: 1 }, lamps: L6 },
  p7: { cam: [93, 30, 42, 93, 0, -4], fov: 30, A: 1.78, loopJ: [J('tool', 0), J('tool', 1), 6.5], ph: .3, tags: ['s10', 's11'], lamps: L6 },
  '7a': { cam: [111, 11, 5, 104, .4, -8.4], loopJ: [J('tool', 0), J('tool', .45), 4], ph: .6, tags: ['bench'], lamps: L6 },
  '7b': { cam: [88, 13, 9, 84, .5, -5], loopJ: [J('tool', .4), J('tool', 1), 4.4], ph: .4, tags: ['backtrack'], lamps: L6 },
  '7c': { cam: [74, 9.5, 15, 79, .5, 0], loopJ: [J('cached', 0), J('cached', 1), 3], cache: [X_INTAKE - 1.2, X_TOWER - 1.6], tags: ['cache'], lamps: L6 },
  '7d': { cam: [106, 5, 15, 112.5, 2.1, 0], loopJ: [J('answer', .4), J('answer', 1), 4.2], ph: .985, noTok: true, tags: ['screen'], lamps: L6 },
  '7e': { cam: [76, 6, 12, 75.5, .6, 0], parkJ: J('answer', 1), hideBead: true, tags: ['compact'], fit: [[X_INTAKE - 1, 0, -2], [X_INTAKE + 7, 3, 2]], show: { compact: 1 }, lamps: L6 },
  f1: { follow: 'bead', off: [5.5, 6, 14, 0, 0, 0], scrubJ: [0, 1], A: 1.78, ox: .14, oy: .12, tags: [] },
  ledger: { cam: [51, 60, 152, 51, 2, -3], parkJ: 1, covered: true },
};

// Written stops that share a recording still get distinct composed shots and mechanisms.
Object.assign(B, {
  '1b-filter': {...B['1b'], tags: ['mix', 'reject']},
  '1c-vocab': {...B['1c'], cam: [17, 5.5, 12, 15.2, .9, -2.4], tags: ['vocab'], show: {vocab: 1, corpus: .3}},
  '2a-loss': {...B['2a'], tags: ['loss', 'mtp'], winner: 1, show: {logits: 1, flicker: .25}},
  '2b-update': {...B['2b'], cam: [40, 14, 34, 27, 6.8, -2], tags: ['grad', 'cluster'], show: {flicker: 1, grad: 1, cluster: 1, logits: .5}},
  '3c-cons': {...B['3c'], tags: ['cons']},
  '3c-ref': {...B['3c'], tags: ['ref'], show: {ghost: 1, cons: .35}},
  '3e-safeguards': {...B['3e'], tags: ['safeguards']},
  '4b-template': {...B['4b'], tags: ['template'], show: {template: 1}},
  '4b-tokenizer': {...B['4b'], tags: ['intake-tokenizer'], show: {intakeTokenizer: 1}},
  '6a-kv': {...B['6a'], cam: [84, 6.5, 17, 90, 1.1, 2.7], tags: ['kv'], parkToken: [X_TOWER, Y0, 1.2], tower: [X_TOWER, 1],
    fit: [[X_TOWER + 1.8, 0, 1.8], [X_TOWER + 6.4, 2.1, 3.8]]},
  '6b-summary': {...B['6b'], hideBead: false, parkToken: [X_TOWER + 3.5, Y0, -1.8], tags: ['notret']},
  '6b-tool': {...B['6b'], hideBead: false, parkToken: [X_TOWER + 3.5, Y0, -1.8], tags: ['tool-choice'], show: {thinking: 1, toolChoice: 1, logits: .5}},
  '6c-draft': {...B['6c'], tags: ['draft'], show: {draft: 1, logits: 1, lane: 1}},
  '6d-tool': {...B['6d'], tags: ['sampler', 'paris-attention'], fit: [[X_SAMPLE - 1.4, 0, -1], [X_SAMPLE + 1.4, 2.4, 1]],
    show: {sampler: 1, lane: 1, parisAttention: 1, toolChoice: 1}},
  '6e-detok': {...B['6e'], cam: [102, 4.4, 11, 103, .9, 0], tags: ['detok'], fit: null, show: {detokenize: 1, lane: 1}},
  '6e-stream': {...B['6e'], tags: ['outcls', 'screen']},
  '6e-stop': {...B['6e'], tags: ['stop']},
});
B['6d'].show = {sampler: 1, lane: 1};
B['6d'].cam = B['6d-tool'].cam = [101, 5.2, 12, 95, 1.3, 0];
B['6d'].fit = [[X_SAMPLE - 1.4, 0, -1], [X_SAMPLE + 1.4, 2.4, 1]];
B['7a'].fit = [[X_BENCH - 2.2, 0, Z_BACK - 4.2], [X_SCREEN + 5.2, 4.5, 1], [X_SCREEN + 2.7, -2, 0]];
for (const key of ['p7', '7a', '7b']) B[key].show = {...B[key].show, bench: 1};
for (const key of ['p4', '4a', '6e', '6e-detok', '6e-stream', '6e-stop', 'p7', '7a', '7b', '7d'])
  B[key].show = {...B[key].show, screen: 1};
B['6b'].hideBead = false; B['6b'].parkToken = [X_TOWER + 3.5, Y0, -1.8];
B['7e'].hideBead = false; B['7e'].parkToken = [X_INTAKE + 3.2, Y0 + .4, 1];
// Tower placement describes lifecycle state, not the subject of every shot.
// Early close-ups give the document, filter and tokenizer the available frame.
for (const key of ['1a', '1b', '1b-filter', '1c', '1c-vocab', '1d']) B[key].frameTower = false;
B['1c'].fit = [[X_TOK - 7.2, 0, -1], [X_TOK + 1.7, 2.6, 1.2]];
B['1c-vocab'].fit = [[X_TOK + 1.6, 0, -4], [X_TOK + 4.8, 2.5, -.8]];
B['1d'].fit = [[X_TOK - 3.7, 0, -4.4], [X_TOK + 4.8, 2.5, 1]];
const STEP_BEATS = {
  '1.3': {'1b': '1b-filter'}, '2.2': {'1c': '1c-vocab'}, '3.2': {'2a': '2a-loss'}, '3.3': {'2b': '2b-update'},
  '4.3': {'3c': '3c-cons'}, '4.4': {'3c': '3c-ref'}, '5.2': {'3e': '3e-safeguards'},
  '6.2': {'4b': '4b-template'}, '6.3': {'4b': '4b-tokenizer'}, '8.2': {'6a': '6a-kv'},
  '9.2': {'6b': '6b-summary'}, '9.3': {'6b': '6b-tool'}, '10.3': {'6c': '6c-draft'},
  '10.4': {'6d': '6d-tool'}, '11.1': {'6e': '6e-detok'}, '11.2': {'6e': '6e-stream'}, '11.3': {'6e': '6e-stop'},
};

/* tag anchors */
const TAGS = {
  s1: ['1 Corpus', out => setV3(out, -13, 6.4, -1.6)], s2: ['2 Tokenizer', out => setV3(out, X_TOK, 2.3, 0)], s3: ['3 Pretraining', out => setV3(out, X_TRAIN, 1.2, 3.6)],
  s4: ['4 Post-training', out => setV3(out, X_POST + 7.2, 6.2, 4.1)], s5: ['5 Release gate', out => setV3(out, X_REL, 16.4, 2.8)], s6: ['6 Request', out => setV3(out, X_INTAKE, 1.6, 0)],
  s7: ['7 Model', out => setV3(out, X_TOWER, 1.2, 3.6)], s8: ['8 Decode', out => setV3(out, X_SAMPLE, 2.2, 0)], s9: ['9 Stream', out => setV3(out, X_STREAM, 1.6, 0)],
  s10: ['10 Tool loop', out => setV3(out, X_BENCH, 1.6, Z_BACK - 2.6)], s11: ['11 Reply', out => setV3(out, X_SCREEN + 2.7, 4.4, 0)],
  r0: ['public web', out => setV3(out, -15.2, 5.9, -3.2)], r1: ['code', out => setV3(out, -15.2, 5.9, -1.6)], r2: ['books & papers', out => setV3(out, -15.2, 5.9, 0)],
  r3: ['math', out => setV3(out, -15.2, 5.9, 1.6)], r4: ['synthetic traces', out => setV3(out, -15.2, 5.9, 3.2)],
  gate: ['dedupe · filter', out => setV3(out, X_GATE, 2.45, 0)], reject: ['dropped', out => setV3(out, X_GATE + .9, .3, 2.35)],
  blade: ['BPE cut', out => setV3(out, X_TOK, 2.1, 0)], ribbon: ['raw text', out => setV3(out, X_TOK - 5, .32, 0)], vision: ['image → patches', out => setV3(out, X_TOK - 2.6, .6, -3.3)],
  cluster: ['accelerator cluster', out => setV3(out, X_TRAIN, 1.6, -7.5)], head: ['scores for every token', out => setV3(out, State.tower.x, HEAD_Y + 2.1, 0)],
  grad: ['gradients', out => setV3(out, State.tower.x + 2.1, 4.4, 0)], ctx: ['ctx', out => { const v = Cluster.bracketLeft(out); v.y += 1.1; return v; }],
  verifier: ['verifier', out => setV3(out, X_POST + 7.2, 6.6, -4.1)], ref: ['reference model', out => setV3(out, X_POST - 6, TOWER_TOP + .4, -3.6)], cons: ['constitution', out => setV3(out, X_POST + 3.8, 2.95, -5.6)],
  evals: ['pre-deployment evals', out => setV3(out, X_REL + .3, 16.3, 0)],
  screen: ['your app', out => setV3(out, X_SCREEN + 2.7, 4.2, 0)], backtrack: ['app resends conversation context', out => setV3(out, X_INTAKE + 14, .2, Z_BACK)],
  intake: ['template · classifiers · tokenizer', out => setV3(out, X_INTAKE + .6, 1.45, 0)],
  cache: ['cached prefix', out => setV3(out, X_INTAKE + 3.6, 1.0, .9)], others: ['other users’ requests', out => setV3(out, X_INTAKE + 6, .95, 1.55)],
  embed: ['one row of the embedding table', out => setV3(out, X_TOWER - 1.4, 1.5, 3.2)], rod: ['residual stream', out => setV3(out, X_TOWER + .05, clamp(State.bead.pos.y - 1.6, 2, 11), .05)],
  query: ['query', out => Callouts.anchors.query(out)], mask: ['causal mask', out => Callouts.anchors.mask(out)],
  blocks: ['compressed blocks', out => Callouts.anchors.blocks(out)], window: ['window · 128', out => Callouts.anchors.window(out)], indexer: ['indexer picks top-k', out => Callouts.anchors.indexer(out)],
  router: ['router', out => Callouts.anchors.router(out)], shared: ['shared expert', out => Callouts.anchors.shared(out)], experts: [SPEC.render('{experts.active} of {experts.routed} routed experts'), out => Callouts.anchors.experts(out)],
  layers: [SPEC.render('{layers} layers'), out => setV3(out, X_TOWER - 1.65, 9, 1.65)], lmhead: ['LM head · 129,280 scores', out => setV3(out, X_TOWER, HEAD_Y + 2.3, .2)], mtp: ['draft module (MTP in the preview)', out => setV3(out, X_TOWER + .1, HEAD_Y + .9, -1.05)],
  kv: ['KV cache', out => setV3(out, X_TOWER + 4.4, 1.8, 2.7)], thinking: ['illustrative thinking', out => setV3(out, X_TOWER + 7.5, 1, -1.8)], notret: ['raw reasoning encrypted', out => setV3(out, X_STREAM - 2.6, 1.1, -1.8)],
  sampler: ['sampler', out => setV3(out, X_SAMPLE, 2.05, 0)], outcls: ['output classifiers', out => setV3(out, X_STREAM, 1.35, 0)],
  bench: ['get_weather · your code', out => setV3(out, X_BENCH, 1.45, Z_BACK - 2.6)], compact: ['compacted history', out => setV3(out, X_INTAKE + 3.2, .9, 0)],
  mix: ['filter · source mix', out => setV3(out, X_GATE, 2.45, 0)],
  vocab: ['fixed vocabulary · 129,280 (V4-Pro)', out => setV3(out, X_TOK + 3.2, 1.4, -2.8)],
  loss: ['loss = −log p(“ Paris”)', out => setV3(out, State.tower.x, HEAD_Y + 2.2, 0)],
  safeguards: ['red-team → deployment safeguards', out => setV3(out, X_REL + .3, 16.3, 0)],
  template: ['tools → system → messages', out => setV3(out, X_INTAKE + .6, 1.45, -1.6)],
  'intake-tokenizer': ['same tokenizer as training', out => setV3(out, X_INTAKE + 2.1, 1.4, 0)],
  'tool-choice': ['reasoning selects get_weather', out => setV3(out, X_STREAM - 2.6, 1.6, -1.8)],
  draft: ['draft → target verification', out => setV3(out, X_TOWER + 4.6, 1.25, 0)],
  'paris-attention': ['attend to Paris in the prompt', out => setV3(out, (X_SAMPLE + X_INTAKE) / 2, 4.4, 2.1)],
  detok: ['tokens → UTF-8 buffer → text', out => setV3(out, X_STREAM, 1.6, 0)],
  stop: ['stop_reason: “tool_use”', out => setV3(out, X_SCREEN + 2.7, 4.2, 0)],
};

/* ---------------- state ---------------- */
const SHOW_KEYS = ['corpus', 'chop', 'vision', 'vocab', 'flicker', 'grad', 'cluster', 'ctx', 'logits', 'sft', 'rl', 'ghost', 'cons', 'scan', 'batch', 'embed', 'attn', 'attnS', 'moe', 'layers', 'thinking', 'draft', 'lane', 'detokenize', 'sampler', 'template', 'intakeTokenizer', 'toolChoice', 'parisAttention', 'bench', 'screen', 'compact'];
const State = { t: 0, dt: 0, anim: 0, J: 0, beatId: 'hero', prog: 0, tl: 0, v: Object.fromEntries(SHOW_KEYS.map(k => [k, 0])),
  tower: { x: X_TOWER, trained: 1 }, bead: { pos: V3(0, 0, 0), visible: true, seg: SEGS[0], u: 0 }, mainX: 0, backX: 999, cache: null, kv: 0, ctx: 0, lampsOn: 6,
  headHot: 0, winnerHot: 0, screen: {} };
/* Camera rig and frame clock: the scene is a function of (beat, progress), so the rig carries the
   only memory, easing the eye, target and lens toward each authored pose in real time. */
const SHOW_RATE = 12;
const rig = { ready: false, moving: false, t: 0, pace: 1 / 60, pos: V3(0, 0, 0), tgt: V3(0, 0, 0), fov: 30,
  zoom: 1, shiftX: 0, shiftY: 0, towerX: 0, j: 0,
  vPos: V3(0, 0, 0), vTgt: V3(0, 0, 0), vFov: 0, vZoom: 0, vShiftX: 0, vShiftY: 0, vTowerX: 0, vJ: 0 };
// World units; well below a pixel at every authored shot distance.
const TOWER_SETTLE = .002, J_SETTLE = .00002, J_SMOOTH = .09;
/* Critically damped follow: unlike a plain exponential ease it starts gently, so a stop change
   reads as a camera settling in rather than a lurch. The goal is always the pure pose. */
const CAM_SMOOTH = .18;
/* A one-off stall (GC, a late upload) must not teleport the camera through the time it lost.
   Each step is capped near the recent frame pace; a steadily slow device lifts the cap in a
   few frames, so its flights still take real time. */
const STEP_FLOOR = 1 / 30, STEP_PACE_CAP = 2, PACE_RATE = .15;
function smoothDamp(cur, goal, vel, dt, smooth = CAM_SMOOTH) {
  // Exact critical damping: the same elapsed time produces the same pose at any refresh rate.
  if (!dt) return [cur, vel];
  const omega = 2 / smooth, e = Math.exp(-omega * dt);
  const change = cur - goal, temp = (vel + omega * change) * dt;
  return [goal + (change + temp) * e, (vel - omega * temp) * e];
}
function smoothDamp3(cur, goal, vel, dt) {
  for (const axis of ['x', 'y', 'z']) { const [p, v] = smoothDamp(cur[axis], goal[axis], vel[axis], dt); cur[axis] = p; vel[axis] = v; }
}

function towerFromJ(Jv) {
  const sp = SEG['ship-post'], sr = SEG['ship-rel'], tu = SEG['train-up'], ab = SEG['absorb'];
  let x;
  if (Jv < sp.j0) x = X_TRAIN;
  else if (Jv < sp.j1) x = lerp(X_TRAIN, X_POST, ease(clamp(uIn(sp, Jv) / .6)));
  else if (Jv < sr.j1) { const u = uIn(sr, Jv); x = u < .35 ? lerp(X_POST, X_REL, ease(u / .35)) : u < .55 ? X_REL : lerp(X_REL, X_TOWER, ease((u - .55) / .45)); }
  else x = X_TOWER;
  const trained = Jv < tu.j0 ? .05 : Jv < ab.j1 ? lerp(.05, 1, (Jv - tu.j0) / (ab.j1 - tu.j0)) : 1;
  return { x, trained };
}
function kvFromJ(Jv) {
  const s = segAtJ(Jv), u = uIn(s, Jv);
  switch (s.k) { case 'serve-up': return Math.round(14 * u); case 'decode': case 'stream': return 15; case 'tool': return 16;
    case 'cached': return 17; case 'answer': return 17 + Math.round(5 * u); default: return Jv > SEG.answer.j1 - 1e-6 ? 22 : 0; }
}
const SCREEN_ANSWER = 'It’s 18 °C and clear in Paris.';
// Optional plain wording for the in-world screen (labels.screen): keeps the same beats, swaps the API text.
function plainScreen(screen, plain) {
  if (!plain) return screen;
  const typed = screen.answer && plain.answer ? plain.answer.slice(0, Math.round(plain.answer.length * screen.answer.length / SCREEN_ANSWER.length)) : screen.answer;
  return {
    plain, answer: typed,
    status: screen.status && (plain.status ?? screen.status),
    call: screen.call && (plain.call ?? screen.call),
    result: screen.result && (plain.result ?? screen.result),
    stop: screen.stop && (plain.stop ?? screen.stop)
  };
}

function screenFromJ(Jv) {
  const s = segAtJ(Jv), u = uIn(s, Jv);
  const call = '{"city": "Paris"}', ans = SCREEN_ANSWER;
  if (Jv < SEG.request.j0) return { status: 'waiting for input' };
  switch (s.k) {
    case 'request': return { status: 'sending request…' };
    case 'serve-up': return { status: 'prefill…' };
    case 'decode': return { status: 'thinking…' };
    case 'stream': return { call: call.slice(0, Math.max(1, Math.round(call.length * sstep(.3, .95, u)))), stop: u > .9 ? 'stop_reason: "tool_use"' : '' };
    case 'tool': return { call, result: u > .35 ? 'tool_result  {"temp_c": 18, "conditions": "clear"}' : 'running get_weather…', stop: 'stop_reason: "tool_use"' };
    case 'cached': return { call, result: 'tool_result  {"temp_c": 18, "conditions": "clear"}', status: beamCacheBust ? 'cache bust · full prompt prefill' : 'cache hit · prefill new tokens' };
    case 'answer': { const k = Math.round(ans.length * sstep(.55, .98, u)); return { call, result: 'tool_result  {"temp_c": 18, "conditions": "clear"}', answer: ans.slice(0, k), stop: u > .97 ? 'stop_reason: "end_turn"' : '' }; }
  }
  return {};
}


const openingCam = [-18, 23, 38, 11, 4.8, 0];
const openingTight = [-18, 10.5, 18, -4.2, 2.0, 0];

const SUB_BEATS = {
  '4.2': ['3b', '3d'],
  '7.2': ['5c', '5d'],
  '7.4': ['5b', '5f'],
  '12.2': ['7b', '7c']
};

// Written stops share narrated source clips, whose [0..1] loopJ would otherwise rewind at every
// sub-step boundary when scrolling. Partition each stage monotonically in non-narrated mode.
const Y74 = uAtY('serve-up', 7.4), Y92 = uAtY('serve-up', 9.2);
const STEP_FLOW = {
  '1.1': { j: [J('feed', .42), J('feed', .64)] },
  '1.2': { j: [J('feed', .64), J('feed', .82)] },
  '1.3': { j: [J('feed', .82), J('feed', 1)] },
  '2.1': { j: [J('tokens', 0), J('tokens', .22)] },
  '2.2': { j: [J('tokens', .22), J('tokens', .42)] },
  '2.3': { j: [J('tokens', .42), J('tokens', .6)] },
  '3.1': { j: [J('tokens', .6), J('train-up', .92)], tower: [X_TRAIN, [.06, .28]] },
  '3.2': { j: [J('train-up', .92), J('absorb', .35)], tower: [X_TRAIN, [.28, .5]] },
  '3.3': { j: [J('absorb', .35), J('absorb', 1)], tower: [X_TRAIN, [.5, .85]] },
  '3.4': { j: [J('absorb', 1), J('absorb', 1)], hideBead: true, tower: [X_TRAIN, [.85, 1]] },
  '5.1': { tower: [[X_POST, X_REL], 1], lamps: [0, 3.2] },
  '5.2': { tower: [X_REL, 1], lamps: [3.2, 6.2] },
  '6.1': { j: [J('request', 1e-4), J('request', .72)] },
  '6.2': { j: [J('request', .72), J('request', .92)] },
  '6.3': { j: [J('request', .92), J('serve-up', .08)] },
  '6.4': { j: [J('serve-up', .08), J('serve-up', .36)] },
  '7.1': { j: [J('serve-up', .36), J('serve-up', Y74)] },
  '7.4:5b': { j: [J('serve-up', Y92), J('serve-up', .88)] },
  '7.4:5f': { j: [J('serve-up', .88), J('serve-up', 1)] },
  '8.3': { j: [J('serve-up', .18), J('serve-up', .48)], kv: 14 },
  '9.1': { kvSpan: [0, 1 / 3] },
  '9.2': { kvSpan: [1 / 3, 2 / 3] },
  '9.3': { kvSpan: [2 / 3, 1] },
  '10.1': { j: [J('decode', 1e-4), J('decode', .6)] },
  '10.2': { j: [J('decode', .6), J('decode', .85)] },
  '10.3': { j: [J('decode', .85), J('stream', .08)] },
  '10.4': { j: [J('stream', .08), J('stream', .2)] },
  '11.1': { j: [J('stream', .2), J('stream', .5)] },
  '11.2': { j: [J('stream', .5), J('stream', .85)] },
  '11.3': { j: [J('stream', .85), J('stream', 1)] },
  '12.1': { j: [J('tool', 1e-4), J('tool', .42)] },
  '12.2:7b': { j: [J('tool', .42), J('tool', 1)] },
  '12.2:7c': { j: [J('cached', 1e-4), J('cached', 1)] },
};

function locate(state) {
  let beatKey = STEP_BEATS[state.stepId]?.[state.spatialBeat] || state.spatialBeat;
  const rawU = clamp(state.recap ? (state.overallT ?? state.localT ?? 0) : (state.localT ?? 0));
  let u = rawU;
  const scrollLesson = !state.narrated && !state.opening && !state.recap && !state.overview && Boolean(state.stepId);
  if (scrollLesson && SUB_BEATS[state.stepId] && beatKey === SUB_BEATS[state.stepId][0]) {
    const pair = SUB_BEATS[state.stepId];
    if (rawU >= 0.55) {
      beatKey = pair[1];
      u = (rawU - 0.55) / 0.45;
    } else {
      u = rawU / 0.55;
    }
  }
  const b = (state.opening || state.overview) ? B.hero : state.recap ? B.f1 : B[beatKey] || B.hero;
  const flow = scrollLesson ? (STEP_FLOW[state.stepId + ':' + beatKey] || STEP_FLOW[state.stepId] || null) : null;
  const j = (state.opening || state.overview) ? J('feed', .42)
    : flow?.j ? lerp(flow.j[0], flow.j[1], u)
    : b.scrubJ ? lerp(b.scrubJ[0], b.scrubJ[1], b === B.f1 ? sstep(.04, .9, u) : u)
    : b.loopJ ? lerp(b.loopJ[0], b.loopJ[1], u)
    : b.parkJ ?? 0;
  return { b, u, j, flow, scrollLesson };
}

/* Director framing helpers and reusable scratch pools */
const _ipPool = [], _ipPoints = [];
let _ipLen = 0;
function _resetPoints() { _ipLen = 0; _ipPoints.length = 0; }
function _nextPoint() {
  let pt = _ipPool[_ipLen];
  if (!pt) { pt = new THREE.Vector3(); _ipPool[_ipLen] = pt; }
  _ipLen++;
  _ipPoints.push(pt);
  return pt;
}
function _pushPoint(x, y, z) { return _nextPoint().set(x, y, z); }
const _fitBox = new THREE.Box3();
const _fitCenter = new THREE.Vector3();
const _fitBack = new THREE.Vector3();
const _fitRight = new THREE.Vector3();
const _fitUp = new THREE.Vector3();
const _fitRel = new THREE.Vector3();
const _yUp = new THREE.Vector3(0, 1, 0);
const _fitResult = { center: _fitCenter, distance: 0 };
const _beadTan = new THREE.Vector3();
const _canonicalBead = { seg: null, sk: '', t: 0, pos: new THREE.Vector3(), rotY: 0, scale: 1, visible: false };
const _liveBead = { seg: null, sk: '', t: 0, pos: new THREE.Vector3(), rotY: 0, scale: 1, visible: false };
const _livePos = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _target = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _goalEye = new THREE.Vector3();
const _ndc = new THREE.Vector3();
const _extCenter = new THREE.Vector2();
const _extSize = new THREE.Vector2();

function interestPoints(b, scale) {
  _resetPoints();
  if (State.bead.visible) {
    const hx = TOKW * scale / 2, hy = .34 * scale / 2;
    const bx = State.bead.pos.x, by = State.bead.pos.y, bz = State.bead.pos.z;
    for (const sign of [-1, 1]) {
      _pushPoint(bx + sign * hx, by, bz);
      _pushPoint(bx, by + sign * hy, bz);
    }
  }
  for (const tag of b.tags || []) if (TAGS[tag]) TAGS[tag][1](_nextPoint());
  for (const extent of b.fit || []) _pushPoint(extent[0], extent[1], extent[2]);
  if ((b.tower && b.frameTower !== false) || b === B['5b'] || b === B['5f']) {
    for (const x of [-1.9, 1.9]) for (const y of [0, TOWER_TOP + 1.2]) for (const z of [-1.9, 1.9]) _pushPoint(State.tower.x + x, y, z);
  }
  return _ipPoints;
}
function fitShot(points, offset, fovDeg, aspect, margin) {
  _fitBox.setFromPoints(points).getCenter(_fitCenter);
  _fitBack.copy(offset).normalize();
  _fitRight.copy(_yUp).cross(_fitBack).normalize();
  _fitUp.copy(_fitBack).cross(_fitRight);
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2), tanH = tanV * aspect;
  let distance = 0;
  for (const point of points) {
    _fitRel.copy(point).sub(_fitCenter);
    const depth = _fitRel.dot(_fitBack);
    distance = Math.max(distance, depth + Math.abs(_fitRel.dot(_fitRight)) / (margin.x * tanH), depth + Math.abs(_fitRel.dot(_fitUp)) / (margin.y * tanV));
  }
  // Sparse beats may zoom in, but never closer than 60% of the authored distance, so context stays in view.
  _fitResult.distance = Math.max(distance, offset.length() * .6);
  return _fitResult;
}

function beadPoseAt(jVal, towerX, opening, b, flow, out) {
  const seg = segAtJ(jVal), sk = seg.k, t = uIn(seg, jVal);
  let scale = opening ? 1.42 : 1, rotY = 0;
  const pos = out.pos;
  if (seg.c) {
    seg.c.getPointAt(t, pos);
    seg.c.getTangentAt(t, _beadTan);
    rotY = Math.abs(_beadTan.y) > .8 ? 0 : Math.atan2(-_beadTan.z, _beadTan.x);
  } else {
    pos.set(towerX, TOWER_TOP + .4, 0);
    if (sk === 'absorb') scale *= 1 - .85 * sstep(.2, .9, t);
  }
  if (b.parkToken) { pos.set(b.parkToken[0], b.parkToken[1], b.parkToken[2]); rotY = 0; }
  if (sk === 'cached') scale *= 1 - .45 * sstep(.6, 1, t);
  if (sk === 'answer' || sk === 'stream') scale *= 1 - .65 * sstep(.9, .985, t);
  const visible = !(flow?.hideBead ?? b.hideBead) && (!!seg.c || sk === 'absorb');
  out.seg = seg; out.sk = sk; out.t = t; out.rotY = rotY; out.scale = scale; out.visible = visible;
  return out;
}

function update(state, aspect, viewportWidth) {
  const d = state.director;
  const clip = state.model?.id;
  if (d && state.reducedMotion) state = { ...state, localT: .5 };
  const { b, u, j: rail, flow, scrollLesson } = locate(state);
  // The overview stages normally park the camera and the token. Animate the
  // actual request rail for the incoming call and bring the trained tower to
  // the eval gate with the two named post-training cues.
  const jGoal = d && clip === 'p4' ? J('request', sstep(.14,.89,u))
    : d && clip === 'p3' ? lerp(J('ship-post',0), J('ship-rel',.48), sstep(0,.83,u)) : rail;
  exposure = b.exposure ?? (b.A ? 1.06 : 1);
  const compact = (typeof window !== 'undefined' ? window.innerWidth < 768 : viewportWidth < 500) || aspect < .85;
  const corpusOpening = !!state.opening && compact;
  const settings = state.settings || {};
  const S = State;
  S.prog = u;
  S.reducedMotion = !!state.reducedMotion;
  // Continuous scroll-linked phase prevents all 43 step boundaries from snapping stage particles.
  S.anim = (scrollLesson && state.diagramPose != null) ? state.diagramPose * 12 + .8 : u * (b.loopJ?.[2] ?? 4) + .8;
  // Without a frame clock (tests, headless reconstruction) every pose is exact and order-independent.
  const hasClock = typeof performance !== 'undefined', clock = hasClock ? performance.now() : 0;
  const gap = rig.ready ? Math.max(0, (clock - rig.t) / 1000) : 0;
  rig.t = clock;
  const snap = !!d || !hasClock || !rig.ready || S.reducedMotion || state.snapCamera;
  const step = Math.min(gap, Math.max(STEP_FLOOR, rig.pace * STEP_PACE_CAP));
  // Idle gaps are not frame pace; only frames inside a flight teach it.
  if (rig.moving && !snap) rig.pace += (step - rig.pace) * PACE_RATE;
  // The host snaps on restoration; steady slow frames still consume their real elapsed time.
  S.dt = snap ? 1 : rig.moving ? step : 0;
  // Smooth continuous rail scrubs at frame rate so discrete wheel ticks never stair-step the token.
  if (snap || !rig.ready || b.parkToken || Math.abs(jGoal - rig.j) > .28) { rig.j = jGoal; rig.vJ = 0; }
  else [rig.j, rig.vJ] = smoothDamp(rig.j, jGoal, rig.vJ, S.dt, J_SMOOTH);
  const jMoving = !snap && (Math.abs(rig.j - jGoal) > J_SETTLE || Math.abs(rig.vJ) > J_SETTLE * 10);
  if (!jMoving) { rig.j = jGoal; rig.vJ = 0; }
  const j = rig.j;
  S.J = j;
  beamCacheBust = settings.cache === 'miss';

  const towerRule = flow?.tower || b.tower;
  S.tower = towerFromJ(jGoal);
  if (towerRule && !(d && clip === 'p3')) {
    const [pos, trained] = towerRule;
    S.tower.x = Array.isArray(pos) ? lerp(...pos, ease(clamp(u / .7))) : pos;
    S.tower.trained = Array.isArray(trained) ? lerp(...trained, u) : trained;
  }
  // The tower travels on the camera's curve, so a stage jump never teleports it out of shot.
  // It converges on the same pure placement, so rewinds still reconstruct exactly.
  const towerGoal = S.tower.x;
  if (snap || !rig.ready) { rig.towerX = towerGoal; rig.vTowerX = 0; }
  else [rig.towerX, rig.vTowerX] = smoothDamp(rig.towerX, towerGoal, rig.vTowerX, S.dt);
  const towerMoving = !snap && (Math.abs(rig.towerX - towerGoal) > TOWER_SETTLE || Math.abs(rig.vTowerX) > TOWER_SETTLE * 10);
  if (!towerMoving) { rig.towerX = towerGoal; rig.vTowerX = 0; }
  S.tower.x = rig.towerX;

  const canonicalBead = beadPoseAt(jGoal, towerGoal, state.opening, b, flow, _canonicalBead);
  const liveBead = (j === jGoal && S.tower.x === towerGoal) ? canonicalBead : beadPoseAt(j, S.tower.x, state.opening, b, flow, _liveBead);
  const { seg: segment, sk, t, scale } = liveBead;
  S.bead.seg = segment;
  S.bead.u = t;
  S.bead.pos.copy(liveBead.pos);
  S.bead.visible = liveBead.visible;
  bead.rotation.y = liveBead.rotY;
  bead.visible = S.bead.visible;
  bead.position.copy(S.bead.pos);
  bead.scale.setScalar(scale);
  beadShadow.visible = S.bead.visible;
  beadShadow.position.set(S.bead.pos.x, .018, S.bead.pos.z);
  beadShadow.scale.set(1.5 * scale * (1 + S.bead.pos.y * .12), 1.1 * scale * (1 + S.bead.pos.y * .12), 1);
  beadShadow.material.opacity = .5 * Math.exp(-S.bead.pos.y / 4);
  beadHalo.visible = S.bead.visible && qualityTier === 'high';
  beadHalo.position.copy(S.bead.pos);
  beadHalo.scale.setScalar(1.7 * scale);

  S.mainX = ({ feed: Math.max(-4, S.bead.pos.x), tokens: S.bead.pos.x,
    'train-up': Math.min(S.bead.pos.x, X_TRAIN), absorb: X_TRAIN, 'ship-post': S.tower.x,
    'ship-rel': S.tower.x, request: X_TOWER, 'serve-up': X_TOWER,
    decode: Math.max(X_TOWER, S.bead.pos.x), stream: Math.max(X_TOWER, S.bead.pos.x),
    tool: X_SCREEN, cached: X_SCREEN, answer: X_SCREEN })[sk];
  S.backX = sk === 'request' || sk === 'tool'
    ? (S.bead.pos.z < -5.5 ? S.bead.pos.x : (t < .5 ? 999 : X_INTAKE - 1.3))
    : (['cached', 'answer'].includes(sk) ? X_INTAKE - 1.3 : 999);
  S.cache = b.cache || (['cached', 'answer'].includes(sk) && b === B.f1 ? [X_INTAKE - 1.2, X_TOWER - 1.6] : null);
  const effort = { low: 3, medium: 5, high: 7, xhigh: 9, max: 11 }[settings.effort] ?? 7;
  S.effort = effort;
  const kvU = flow?.kvSpan ? lerp(flow.kvSpan[0], flow.kvSpan[1], u) : u;
  S.kv = flow?.kv !== undefined ? flow.kv
    : b.kv !== undefined ? b.kv + (b.kvTick ? Math.round(effort * kvU) : 0)
    : b.kvFill ? Math.round(14 * clamp(uIn(SEG['serve-up'], j) / SEG['serve-up'].floorEnd)) : kvFromJ(j);
  S.ctx = b.ctx ? lerp(b.ctx[0], b.ctx[1], sstep(.1, .8, u)) : 0;
  const lampsRule = flow?.lamps || b.lamps;
  S.lampsOn = lampsRule ? lerp(lampsRule[0], lampsRule[1], sstep(.1, .85, u))
    : clamp(uIn(SEG['ship-rel'], j) * 2) * 6;
  S.headHot = ((sk === 'train-up' || sk === 'serve-up') && t > .85) || sk === 'absorb'
    || ((sk === 'decode' || sk === 'answer') && t < .25) ? 1 : 0;
  S.winnerHot = b.winner || (sk === 'decode' && t < .2) || (sk === 'answer' && t < .15) ? 1 : 0;
  S.screen = plainScreen(screenFromJ(j), state.labels?.screen);
  const shownBefore = { ...S.v };
  for (const key of SHOW_KEYS) S.v[key] = b.show?.[key] ?? 0;
  if (b === B.hero || b === B.f1) {
    Object.assign(S.v, { corpus: 1, chop: 1, grad: +(sk === 'absorb'), lane: 1, bench: 1, screen: 1,
      flicker: +(sk === 'train-up' || sk === 'absorb'), thinking: +(sk === 'decode'), scan: +(sk === 'ship-rel') });
  }
  // The chapter overviews used to keep these mechanisms parked. Bring up
  // the same models used in the lesson as their landmarks come into view.
  if (d) {
    switch (clip) {
      case 'p1':
        S.v.vision = sstep(.57, .78, u);
        break;
      case 'p2':
        S.v.logits = sstep(.28, .48, u);
        S.v.cluster = sstep(.48, .66, u);
        break;
      case 'p3':
        S.v.sft = 1 - sstep(.28, .46, u);
        S.v.rl = sstep(.12, .27, u) * (1 - sstep(.52, .71, u));
        S.v.scan = sstep(.52, .71, u);
        break;
      case 'p4':
        S.v.template = sstep(.53, .72, u);
        S.v.intakeTokenizer = sstep(.71, .89, u);
        break;
      case 'p6':
        S.v.thinking = sstep(.29, .42, u) * (1 - sstep(.56, .7, u));
        S.v.sampler = sstep(.48, .63, u);
        break;
      case 'ledger':
        Object.assign(S.v, { corpus: 1, chop: 1, lane: 1, screen: 1 });
        break;
    }
  }
  if (b === B['5d'] && settings.kv === 'dense') {
    S.v.attn = 1;
    S.v.attnS = 0;
  }
  // Layers fade and scale in over ~300 ms instead of popping at the beat boundary.
  let layersMoving = false;
  if (!snap) for (const key of SHOW_KEYS) {
    const goal = S.v[key], next = damp(shownBefore[key], goal, SHOW_RATE, S.dt);
    if (Math.abs(next - goal) < .001) S.v[key] = goal;
    else { S.v[key] = next; layersMoving = true; }
  }

  trainCorpus.hide(); trainPrompt.hide(); trainResend.hide(); trainAnswer.hide();
  if (S.bead.visible) {
    switch (sk) {
      case 'tokens': trainCorpus.place(segment, t, scale); break;
      case 'train-up': trainCorpus.place(segment, t, scale); break;
      case 'request': trainPrompt.place(segment, t, scale); break;
      case 'serve-up': trainPrompt.place(segment, t, scale); break;
      case 'tool':
      case 'cached':
        trainResend.list.at(-1).p.hideAfterX = sk === 'tool' ? X_BENCH : undefined;
        trainResend.place(segment, t, scale);
        break;
      case 'answer': trainAnswer.place(segment, t, scale); break;
    }
  }

  Track.update(S); Corpus.update(S); Tokenizer.update(S); Tower.update(S); Cluster.update(S);
  Post.update(S); Gate.update(S); Serve.update(S); Callouts.update(S);
  Tokenizer.g.visible = Tower.g.visible = Serve.g.visible = !corpusOpening;
  Post.g.visible = Gate.g.visible = S.tower.x < X_TOWER - 1;

  if (d) {
    const move = d.spatial(state, aspect, key => TAGS[key][1](), S.bead.pos, S.tower.x, TOWER_TOP);
    if (move) {
      const shot = d.direct(state, camera, aspect, move.pose, clock);
      scene.fog.near = shot.pose.distance * 1.25;
      scene.fog.far = shot.pose.distance * 2.6;
      const point = move.pin ? TAGS[move.pin][1]() : S.bead.visible ? S.bead.pos : V3(S.tower.x,6,0);
      const label = move.pin ? TAGS[move.pin][0] : S.bead.visible ? '“ Paris”' : 'model weights';
      return lightSubject({ anchor: point, label, frame: { ...shot.frame, beat: clip } }, shot.moving, S, scale);
    }
  }

  // Frame camera goals from canonical (undamped) token and tower poses so flights stay exact at any Hz.
  _livePos.copy(S.bead.pos);
  const liveVis = S.bead.visible, liveTowerX = S.tower.x;
  S.bead.pos.copy(canonicalBead.pos); S.bead.visible = canonicalBead.visible; S.tower.x = towerGoal;
  let shot = b.cam || B.hero.cam;
  if (state.opening) shot = compact ? openingTight : openingCam;
  const eye = _eye.set(shot[0], shot[1], shot[2]);
  const target = _target.set(shot[3], shot[4], shot[5]);
  if (b.follow) {
    const [x, y, z, tx, ty, tz] = b.off;
    if (b.follow === 'tower') {
      eye.set(S.tower.x + x, y, z);
      target.set(S.tower.x + tx, ty, tz);
    } else {
      if (S.bead.visible) target.copy(S.bead.pos);
      else target.set(S.tower.x, 6.5, 0);
      eye.set(target.x + x, target.y + (target.y > 3 ? 3 : y), target.z + z);
    }
  }

  const offset = _offset.copy(eye).sub(target);
  const directorFit = state.camera === 'director' && !state.opening && !state.recap && !b.A && !b.follow && !(state.present && aspect < 0.9);
  let fitPoints = null;
  if (state.camera === 'overhead') {
    const distance = offset.length();
    offset.setLength(distance * .48);
    offset.y = distance * .88;
  } else if (!state.opening && state.present && aspect < 0.9) {
    // Frame the tracked token together with this beat's explanatory anchors.
    // A landscape shot's fixed target can put the token beyond a portrait edge.
    _resetPoints();
    if (S.bead.visible) {
      const hx = TOKW * canonicalBead.scale / 2, hy = .34 * canonicalBead.scale / 2, hz = .34 * canonicalBead.scale / 2;
      const bx = S.bead.pos.x, by = S.bead.pos.y, bz = S.bead.pos.z;
      for (let corner = 0; corner < 8; corner++) _pushPoint(
        bx + (corner & 1 ? hx : -hx), by + (corner & 2 ? hy : -hy), bz + (corner & 4 ? hz : -hz));
    }
    for (const tag of b.tags || []) if (TAGS[tag]) TAGS[tag][1](_nextPoint());
    for (const extent of b.fit || []) _pushPoint(extent[0], extent[1], extent[2]);
    if (!_ipPoints.length) _pushPoint(target.x, target.y, target.z);
    _fitBox.setFromPoints(_ipPoints).getCenter(target);
    _fitBack.copy(offset).normalize();
    _fitRight.copy(_yUp).cross(_fitBack).normalize();
    _fitUp.copy(_fitBack).cross(_fitRight);
    const tanV = Math.tan(THREE.MathUtils.degToRad(b.fov || 30) / 2);
    let distance = offset.length();
    for (const point of _ipPoints) {
      _fitRel.copy(point).sub(target);
      distance = Math.max(distance, _fitRel.dot(_fitBack) + Math.abs(_fitRel.dot(_fitRight)) / (tanV * aspect * .82),
        _fitRel.dot(_fitBack) + Math.abs(_fitRel.dot(_fitUp)) / (tanV * .72));
    }
    offset.setLength(distance);
  } else if (directorFit) {
    // Director keeps the authored viewing direction but re-centres on what matters in this
    // beat (the token, its callouts, and the tower when the beat is about it) and sets the
    // distance so all of it sits inside the plate at any aspect ratio.
    const points = interestPoints(b, canonicalBead.scale);
    if (points.length) {
      const fit = fitShot(points, offset, b.fov || 30, aspect, compact ? { x: .74, y: .58 } : { x: .78, y: .7 });
      target.copy(fit.center);
      offset.setLength(fit.distance);
      fitPoints = points;
    }
  } else if (!state.opening && (state.camera === 'close' || compact)) {
    offset.multiplyScalar(compact ? .79 : .69);
  }
  S.bead.pos.copy(_livePos); S.bead.visible = liveVis; S.tower.x = liveTowerX;
  // Wide overview shots gain enough depth to fit the hall in nearly square plates.
  if (b.A && !state.opening && !state.recap && !compact) {
    offset.multiplyScalar(Math.max(1, Math.sqrt(b.A / aspect)));
  }
  // Fitting always starts from the same projection, including after resize or
  // leaving the corpus close-up. Do not measure through the previous fit.
  const goalFov = state.opening ? 34 : (b.fov || 30);
  const goalEye = _goalEye.copy(target).add(offset);
  let goalZoom = 1, goalShiftX = 0, goalShiftY = state.recap || state.present ? -.085 : 0;
  let activeCoverage;
  if (corpusOpening) {
    // Measure with a separate canonical lens, never through the in-flight camera.
    fitCamera.fov = goalFov; fitCamera.aspect = aspect; fitCamera.zoom = 1;
    fitCamera.clearViewOffset(); fitCamera.position.copy(goalEye); fitCamera.lookAt(target);
    fitCamera.updateProjectionMatrix();
    const extent = theme.projectedExtent(THREE, Corpus.g, fitCamera);
    const center = extent.getCenter(_extCenter);
    const size = extent.getSize(_extSize);
    goalZoom = Math.min(1.3 / size.y, 1.76 / size.x);
    goalShiftX = center.x * .5 * goalZoom; goalShiftY = -center.y * .5 * goalZoom;
    activeCoverage = size.y * goalZoom / 2;
  }
  const lens = [['fov', goalFov, 'vFov'], ['zoom', goalZoom, 'vZoom'],
    ['shiftX', goalShiftX, 'vShiftX'], ['shiftY', goalShiftY, 'vShiftY']];
  if (!snap) {
    smoothDamp3(rig.pos, goalEye, rig.vPos, S.dt);
    smoothDamp3(rig.tgt, target, rig.vTgt, S.dt);
    for (const [key, goal, velocity] of lens) [rig[key], rig[velocity]] = smoothDamp(rig[key], goal, rig[velocity], S.dt);
  }
  // End only below a subpixel error, rather than cutting a flight short at a fixed deadline.
  const pixelWorld = 2 * Math.max(1, offset.length()) * Math.tan(THREE.MathUtils.degToRad(goalFov) / 2)
    / (Math.max(1, viewportWidth / aspect) * goalZoom);
  const still = rig.pos.distanceTo(goalEye) < pixelWorld * .08 && rig.tgt.distanceTo(target) < pixelWorld * .08
    && rig.vPos.length() < pixelWorld && rig.vTgt.length() < pixelWorld
    && lens.every(([key, goal, velocity]) => Math.abs(rig[key] - goal) < .00001 && Math.abs(rig[velocity]) < .0001);
  const moving = !snap && (!still || layersMoving || towerMoving || jMoving);
  rig.moving = moving;
  if (snap || still) {
    rig.pos.copy(goalEye); rig.tgt.copy(target);
    rig.vPos.set(0, 0, 0); rig.vTgt.set(0, 0, 0);
    for (const [key, goal, velocity] of lens) { rig[key] = goal; rig[velocity] = 0; }
  }
  rig.ready = true;
  camera.zoom = rig.zoom; camera.fov = rig.fov; camera.aspect = aspect;
  camera.position.copy(rig.pos); camera.lookAt(rig.tgt);
  if (rig.shiftX || rig.shiftY) camera.setViewOffset(1000 * aspect, 1000,
    rig.shiftX * 1000 * aspect, rig.shiftY * 1000, 1000 * aspect, 1000);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  offset.copy(rig.pos).sub(rig.tgt);
  scene.fog.near = offset.length() * 1.4;
  scene.fog.far = offset.length() * 4;

  if (fitPoints) camera.updateMatrixWorld();
  const frame = fitPoints && fitPoints.map(point => { _ndc.copy(point).project(camera); return [+_ndc.x.toFixed(3), +_ndc.y.toFixed(3)]; });
  const tags = b.tags || [];
  const tag = tags[Math.min(tags.length - 1, Math.floor(u * tags.length))];
  let pinState;
  if (tag && TAGS[tag]) {
    const [label, getAnchor] = TAGS[tag];
    pinState = { anchor: getAnchor(), label: state.labels?.[tag] ?? (b === B['5d'] && settings.kv === 'dense' ? 'dense attention' : label), frame };
  } else {
    pinState = S.bead.visible ? { anchor: S.bead.pos, label: state.labels?.bead ?? '“ Paris”', activeCoverage, frame }
      : { anchor: V3(S.tower.x, TOWER_TOP, 0), label: state.labels?.weights ?? 'model weights', frame };
  }
  return lightSubject(pinState, moving, S, scale);
}

function lightSubject(pinState, moving, S, scale) {
  // One motivated studio accent follows the active mechanism; neutral hardware stays desaturated.
  if (hwShadows && qualityTier === 'high') {
    keyTarget.position.set(pinState.anchor.x, 0, pinState.anchor.z);
    lightRig.key.position.set(pinState.anchor.x - 24, 44, pinState.anchor.z + 28);
  }
  lightRig.active.position.set(pinState.anchor.x - 3.5, pinState.anchor.y + 7, pinState.anchor.z + 5);
  lightRig.activeTarget.position.copy(pinState.anchor);
  lightRig.edge.position.set(pinState.anchor.x + 2.5, pinState.anchor.y + 2.8, pinState.anchor.z - 3);
  lightRig.active.intensity = qualityTier === 'low' ? 55 : 118;
  lightRig.edge.intensity = qualityTier === 'high' ? 36 : 16;
  return {...pinState, moving, tokenAnchor: S.bead.visible ? S.bead.pos : null, tokenRadius: .85 * scale};
}

function simplifiedGeometry(geometry) {
  if (lowGeometries.has(geometry)) return lowGeometries.get(geometry);
  const p = geometry.parameters || {};
  let low = null;
  if (geometry.type === 'ExtrudeGeometry') {
    geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(V3(0, 0, 0)), center = geometry.boundingBox.getCenter(V3(0, 0, 0));
    low = new THREE.BoxGeometry(size.x, size.y, size.z); low.translate(center.x, center.y, center.z);
  } else if (geometry.type === 'TubeGeometry') {
    // Reject/dashed tubes keep their authored index mask; animating draw ranges use current geometry size.
    if (geometry.index && geometry.index.count < p.tubularSegments * p.radialSegments * 6) return null;
    low = new THREE.TubeGeometry(p.path, Math.max(8, Math.floor(p.tubularSegments / 3)), p.radius, 4, p.closed);
  } else if (geometry.type === 'TorusGeometry') {
    low = new THREE.TorusGeometry(p.radius, p.tube, 4, 16);
  } else if (geometry.type === 'LatheGeometry') {
    low = new THREE.LatheGeometry(p.points, 16);
  } else if (geometry.type === 'CapsuleGeometry') {
    low = new THREE.CapsuleGeometry(p.radius, p.length, 1, 4);
  } else if (geometry.type === 'CylinderGeometry') {
    low = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, 8, 1, p.openEnded);
  } else if (geometry.type === 'SphereGeometry') {
    low = new THREE.SphereGeometry(p.radius, 12, 8);
  }
  if (low) lowGeometries.set(geometry, low);
  return low;
}
function setQuality(tier) {
  qualityTier = ['high', 'medium', 'low'].includes(tier) ? tier : 'medium';
  materialSystem.setQuality(scene, qualityTier);
  lightRig.key.intensity = qualityTier === 'low' ? 3.15 : 2.75;
  lightRig.key.castShadow = hwShadows && qualityTier === 'high';
  lightRig.fill.intensity = qualityTier === 'low' ? 1.85 : 1.55;
  scene.traverse(object => {
    if (!object.isMesh || object.name === 'token-core') return;
    if (qualityTier === 'low') {
      const high = object.userData.highGeometry || object.geometry;
      const low = simplifiedGeometry(high);
      if (low) { object.userData.highGeometry = high; object.geometry = low; }
    } else if (object.userData.highGeometry) object.geometry = object.userData.highGeometry;
  });
  PM.token.emissiveIntensity = qualityTier === 'low' ? .12 : .24;
  beadModel.core.material.emissiveIntensity = qualityTier === 'low' ? .12 : .24;
  beadModel.core.material.envMapIntensity = qualityTier === 'high' ? 1.25 : qualityTier === 'medium' ? .75 : 0;
}
function contextRestored() {
  materialSystem.invalidate();
  materialSystem.setQuality(scene, qualityTier);
  Track.invalidate();
  Corpus.invalidate();
  Tokenizer.invalidate();
  Tower.invalidate();
  Cluster.invalidate();
  Serve.invalidate();
  Callouts.invalidate();
  trainCorpus.invalidate();
  trainPrompt.invalidate();
  trainResend.invalidate();
  trainAnswer.invalidate();
}
return { scene, camera, update, setRouting: Callouts.setRouting, setQuality, contextRestored,
  get exposure() { return exposure; }, get qualityTier() { return qualityTier; } };
}

window.ReaderSpatial = Object.freeze({ create });
})();
