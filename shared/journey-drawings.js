/* Canonical 2D chapter drawings, bridges, and release gate for One Token Explainers.
   Self-contained: no MicroLabs/real-traces dependency; supports OneTokenSpec token swapping. */
(() => {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const doc = document.documentElement;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const expo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const sstep = t => t * t * (3 - 2 * t);
const lin = (p, a, b) => clamp((p - a) / (b - a));
const seg = (p, a, b) => expo(lin(p, a, b));
const sseg = (p, a, b) => sstep(lin(p, a, b));
const bump = (p, a, b, e = 0.03) => clamp((p - a) / e) * clamp((b - p) / e);
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const toLin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toSrgb = v => { v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055; return clamp(v) * 255; };
function rgb2ok(c) { const r = toLin(c[0]), g = toLin(c[1]), b = toLin(c[2]); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; }
function ok2rgb(o) { const l = Math.pow(o[0] + 0.3963377774 * o[1] + 0.2158037573 * o[2], 3), m = Math.pow(o[0] - 0.1055613458 * o[1] - 0.0638541728 * o[2], 3), s = Math.pow(o[0] - 0.0894841775 * o[1] - 1.291485548 * o[2], 3); return [toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]; }
const ACC_DIR = (() => { const o = rgb2ok([55, 104, 121]), h = Math.hypot(o[1], o[2]) || 1; return [o[1] / h, o[2] / h]; })();
function mixOK(a, b, t, tint) { const A = rgb2ok(a), B = rgb2ok(b), o = A.map((v, i) => v + (B[i] - v) * t); if (tint) { const k = tint * Math.sin(Math.PI * t); o[1] += ACC_DIR[0] * k; o[2] += ACC_DIR[1] * k; } return ok2rgb(o); }
const blendOf = t => sstep(clamp((t - 0.3) / 0.4));
function cubicBez(x1, y1, x2, y2) { const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by; const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx; return x => { let t = x; for (let i = 0; i < 8; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t = clamp(t - (X(t) - x) / d); } return Y(t); }; }
const MODE_EASE = cubicBez(0.16, 1, 0.3, 1), MODE_DUR = 0.45;
const rgb = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
const lumOf = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
function E(tag, attrs, parent) { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
function T(parent, x, y, str, cls, extra) { const ex = Object.assign({}, extra || {}); const fs = ex['font-size']; delete ex['font-size']; const n = E('text', Object.assign({ x, y, class: cls || '' }, ex), parent); if (fs) n.style.fontSize = `max(${fs}px, calc(var(--mn, 11) * var(--fsl, var(--fs, 0)) * 1px))`; n.textContent = str; return n; }
function grad(svg, id, x1, y1, x2, y2, c1, c2) { let d = svg.querySelector('defs'); if (!d) d = E('defs', null, svg); const g = E('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1, y1, x2, y2 }, d); E('stop', { offset: 0, 'stop-color': c1 }, g); E('stop', { offset: 1, 'stop-color': c2 }, g); return `url(#${id})`; }
const op = (n, v) => { n.style.opacity = v < 0.002 ? 0 : v > 0.998 ? 1 : v.toFixed(3); };
const tr = (n, s) => n.setAttribute('transform', s);
const WHITE = [255, 255, 255], NAVY = [18, 58, 99], DARKI = [29, 36, 51];

const qs = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const SHOT = qs.get('shot');
let RM = (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || qs.get('rm') === '1';
function setReducedMotion(v) { RM = Boolean(v); }

/* Pure 32-line MoE router drawing helper (avoids loading 89 KB of micro-labs.js + real-traces.js on entry). */
const ROUTER_BASE_SLOTS = [12, 74, 141, 206, 279, 348];
function localRouteExperts(k = 6, bias = 1, offset = 0) {
  const pool = Array.from({ length: 384 }, (_, id) => ({ id, affinity: 0.04, load: 0.35 }));
  for (let j = 0; j < 12; j++) Object.assign(pool[18 + j], { affinity: 0.99 - 0.028 * j, load: 1 });
  [...ROUTER_BASE_SLOTS, 54, 321].forEach((slot, j) => {
    const id = (slot + offset) % 384;
    if (pool[id].load !== 1) Object.assign(pool[id], { affinity: 0.8 * (0.82 ** j), load: 0 });
  });
  for (const e of pool) e.score = e.affinity - bias * e.load;
  pool.sort((a, b) => b.score - a.score || a.id - b.id);
  const sel = pool.slice(0, Math.min(8, Math.max(1, Math.round(k))));
  const sum = sel.reduce((n, e) => n + e.affinity, 0);
  return sel.map(e => ({ id: e.id, weight: e.affinity / sum, hot: e.load === 1 }));
}
const localRouterCenter = id => [170 + (id % 24) * 11.2, 581 + Math.floor(id / 24) * 6];
function localRouterDrawing(base, caption) {
  if (typeof window !== 'undefined' && window.MicroLabs && typeof window.MicroLabs.routerDrawing === 'function') {
    return window.localRouterDrawing(base, caption);
  }
  const group = E('g', { 'data-router-drawing': '' }, base);
  const bank = E('g', null, group);
  const x = id => localRouterCenter(id)[0] - 4;
  const y = id => localRouterCenter(id)[1] - 2;
  for (let id = 0; id < 384; id++) E('rect', { x: x(id), y: y(id), width: 8, height: 4.4, rx: 1, fill: 'rgba(255,255,255,.16)' }, bank);
  const selected = E('g', null, group), paths = E('g', null, group), experts = E('g', null, group);
  function refresh() {
    selected.replaceChildren(); paths.replaceChildren(); experts.replaceChildren();
    const routing = (typeof window !== 'undefined' && window.MicroLabs && window.MicroLabs.routing) || { k: 6, bias: 1 };
    const entries = localRouteExperts(routing.k, routing.bias);
    caption.textContent = 'top-' + entries.length + ' of 384';
    entries.forEach(({ id, weight }, j) => {
      const mid = 228 + (j + 0.5) * 207 / entries.length;
      const w = Math.min(26, 175 / entries.length);
      const h = 40 * weight;
      E('rect', { x: x(id), y: y(id) - weight * 4, width: 8, height: 4.4 + weight * 4, fill: '#ffd277', stroke: '#fff3c7', 'stroke-width': 0.5, 'data-expert': id, 'data-weight': weight }, selected);
      E('path', { d: 'M' + (x(id) + 4) + ' ' + y(id) + ' L' + mid + ' 544', fill: 'none', stroke: '#ffd277', 'stroke-width': 0.45 + 8 * weight }, paths);
      E('rect', { x: mid - w / 2, y: 500, width: w, height: 44, rx: 3, class: 'ln' }, experts);
      E('rect', { x: mid - w / 2 + 2, y: 542 - h, width: w - 4, height: h, fill: '#ffd277' }, experts);
      E('path', { d: 'M' + mid + ' 500 L300 476', class: 'ln faint' }, experts);
    });
  }
  group.refreshRouting = refresh;
  refresh();
  return (take, mix) => {
    selected.setAttribute('opacity', take);
    paths.setAttribute('opacity', mix);
    experts.setAttribute('opacity', 0.4 + 0.6 * take);
  };
}

/* polyline track: segments [p0,p1,[[x,y]...]] with eased motion per segment */
function makeTrack(segs) {
  const S = segs.map(([p0, p1, pts]) => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { p0, p1, pts, cum, len: cum[cum.length - 1] }; });
  let off = 0; S.forEach(s => { s.off = off; off += s.len; });
  const all = [S[0].pts[0]]; S.forEach(s => { for (let i = 1; i < s.pts.length; i++) all.push(s.pts[i]); });
  const poly = makePoly(all);
  function atSeg(s, dist) { let i = 1; while (i < s.cum.length - 1 && s.cum[i] < dist) i++; const a = s.pts[i - 1], b = s.pts[i], l = (s.cum[i] - s.cum[i - 1]) || 1, f = clamp((dist - s.cum[i - 1]) / l); return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), L: s.off + dist }; }
  function at(p) {
    for (let k = 0; k < S.length; k++) { const s = S[k]; if (p < s.p0) return atSeg(s, 0); if (p < s.p1) return atSeg(s, sstep((p - s.p0) / (s.p1 - s.p0)) * s.len); }
    const s = S[S.length - 1]; return atSeg(s, s.len);
  }
  return { at, total: off, d: poly.d, poly, pts: all };
}
function makePoly(pts) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  function at(L) { L = clamp(L, 0, total); let i = 1; while (i < cum.length - 1 && cum[i] < L) i++; const a = pts[i - 1], b = pts[i], l = (cum[i] - cum[i - 1]) || 1, f = clamp((L - cum[i - 1]) / l); return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
  return { at, total, d: 'M' + pts.map(q => q[0] + ' ' + q[1]).join(' L') };
}
function cubicPts(a, b, c, d, n) { const out = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); } return out; }
function anchorRect(parent, w, h, k) { return E('rect', { x: 0, y: 0, width: w, height: h, fill: 'transparent', 'data-u': w, 'data-k': k }, parent); }
function place(a, x, y) { a.setAttribute('x', (x - a.width.baseVal.value / 2).toFixed(2)); a.setAttribute('y', (y - a.height.baseVal.value / 2).toFixed(2)); }
/* the recurring tower glyph: LM head cap, n plates, embedding base, residual bus */
function tower(parent, x, y, w, h, stroke, n) {
  const g = E('g', null, parent); n = n || 6;
  const capH = h * 0.12, baseH = h * 0.14, gap = h * 0.045, bx = x + w * 0.2, bw = w * 0.8;
  E('rect', { x: bx, y, width: bw, height: capH, rx: 2, class: 'gl', stroke }, g);
  const top = y + capH + gap, bot = y + h - baseH - gap, st = (bot - top) / n;
  for (let i = 0; i < n; i++) E('rect', { x: bx, y: top + i * st + st * 0.18, width: bw, height: st * 0.64, rx: 1.5, class: 'gl', stroke }, g);
  E('rect', { x: bx, y: y + h - baseH, width: bw, height: baseH, rx: 2, class: 'gl', stroke }, g);
  E('line', { x1: x + w * 0.07, y1: y + h, x2: x + w * 0.07, y2: y, class: 'gl', stroke }, g);
  return g;
}
const CHEV = 'M-5 -3.5 L0 2.5 L5 -3.5';

/* ---------- Chapter 1: data & tokens ---------- */
function buildS1(svg) {
  const acc = grad(svg, 'acc-s1', 40, 0, 440, 0, '#2b5b84', '#4ea5b8');
  const r = E('g', null, svg);
  const SX = [36, 144, 252, 360], NAMES = ['web', 'code', 'books', 'math'];
  const curves = SX.map(x => E('path', { d: `M${x + 42} 72 C${x + 42} 114 240 106 240 150`, class: 'acc', stroke: acc, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r));
  const fr = [];
  for (let i = 0; i < 12; i++) { const s = i % 4; fr.push({ n: E('rect', { width: 22, height: 10, rx: 5, fill: i % 3 === 0 ? 'url(#gAccF)' : '#C9D3EA' }, r), s, j: ((i * 7) % 5 - 2) * 6, dup: i === 3 || i === 8 }); }
  SX.forEach((x, i) => { E('rect', { x, y: 36, width: 84, height: 36, rx: 18, class: 'chip' }, r); T(r, x + 42, 59, NAMES[i], 'lab', { 'text-anchor': 'middle' }); });
  E('rect', { x: 126, y: 150, width: 228, height: 34, rx: 17, fill: '#F6F7FA', stroke: '#D5DAE2' }, r);
  const words = [['dedupe', 160], ['filter', 236], ['mix', 306]].map(([w, x]) => T(r, x, 172, w, 'mono', { 'text-anchor': 'middle' }));
  const corpus = T(r, 36, 236, '33T-token corpus', 'mono-i');
  const W = [64, 72, 72, 58], LB = ['The', 'cat', 'sat', 'on'];
  const chips = W.map((w, i) => { const g = E('g', null, r); const bgR = E('rect', { x: 0, y: 262, width: w, height: 36, rx: 18, fill: i === 2 ? 'none' : '#EEF1F7', stroke: 'none' }, g); let t = null, dot = null;
    if (i !== 2) { t = T(g, w / 2, 286, '', 'disp', { 'text-anchor': 'middle', 'font-size': 20 }); if (i > 0) { dot = E('tspan', { fill: '#2b5b84', 'font-size': 12 }, t); dot.textContent = '␣'; } const ts = E('tspan', null, t); ts.textContent = LB[i]; }
    return { g, bgR, t, dot, w }; });
  const bpe = E('g', null, r);
  T(bpe, 36, 348, 'Architecting', 'disp', { 'font-size': 17 }); E('path', { d: 'M150 343 H174', class: 'ln strong', 'marker-end': 'url(#mD)' }, bpe);
  E('rect', { x: 180, y: 328, width: 104, height: 28, rx: 14, fill: '#EEF1F7' }, bpe); T(bpe, 232, 347, 'Architect', 'mono-i', { 'text-anchor': 'middle' });
  E('rect', { x: 290, y: 328, width: 48, height: 28, rx: 14, fill: '#EEF1F7' }, bpe); T(bpe, 314, 347, 'ing', 'mono-i', { 'text-anchor': 'middle' });
  T(bpe, 232, 374, '4182', 'mono', { 'text-anchor': 'middle' }); T(bpe, 314, 374, '287', 'mono', { 'text-anchor': 'middle' }); T(bpe, 274, 395, 'illustrative IDs', 'tiny', { 'text-anchor': 'middle' });
  const vocab = T(r, 444, 216, '129,280-token vocabulary', 'mono-i', { 'text-anchor': 'end' });
  const a = anchorRect(r, 72, 36, 1);
  const bez = (s, t) => { const x = SX[s] + 42; return [Math.pow(1 - t, 3) * x + 3 * Math.pow(1 - t, 2) * t * x + 3 * (1 - t) * t * t * 240 + t * t * t * 240, Math.pow(1 - t, 3) * 54 + 3 * Math.pow(1 - t, 2) * t * 114 + 3 * (1 - t) * t * t * 106 + t * t * t * 167]; };
  return { anchor: a, render(p) {
    curves.forEach((c, i) => { c.style.strokeDashoffset = (1 - seg(p, i * 0.02, 0.17 + i * 0.02)).toFixed(4); });
    fr.forEach((f, i) => {
      const u1 = sseg(p, 0.02 + i * 0.014, 0.2 + i * 0.014), u2 = sseg(p, 0.3 + i * 0.006, 0.44 + i * 0.006);
      let x, y; if (u2 > 0) { const m = [240 + f.j * 0.3, 167], e = [120 + (i % 4) * 80, 280]; x = lerp(m[0], e[0], u2); y = lerp(m[1], e[1], u2); } else { const q = bez(f.s, u1); x = q[0] + f.j * (1 - u1); y = q[1]; }
      let o = u1 > 0.01 ? 1 - u2 : 0; if (f.dup) o *= 1 - lin(p, 0.27, 0.32);
      tr(f.n, `translate(${(x - 11).toFixed(1)} ${(y - 5).toFixed(1)})`); op(f.n, o);
    });
    words.forEach((w, i) => { const b = bump(p, 0.25 + i * 0.05, 0.31 + i * 0.05, 0.02); w.style.fill = b > 0.5 ? '#2b5b84' : ''; w.style.fontWeight = b > 0.5 ? 600 : ''; });
    op(corpus, seg(p, 0.05, 0.14)); op(vocab, seg(p, 0.8, 0.92));
    const sa = seg(p, 0.32, 0.46), sp = seg(p, 0.5, 0.66), gap = 16 * sp;
    const tot = W.reduce((s, w) => s + w, 0) + gap * 3; let x = 240 - tot / 2;
    chips.forEach((c, i) => { tr(c.g, `translate(${x.toFixed(2)} 0)`); op(c.bgR, i === 2 ? 0 : sp); if (c.t) op(c.t, sa); if (c.dot) op(c.dot, sp); if (i === 2) place(a, x + c.w / 2, 280); x += c.w + gap; });
    const q = seg(p, 0.75, 0.88); op(bpe, q); tr(bpe, `translate(0 ${(10 * (1 - q)).toFixed(2)})`);
  } };
}

/* ---------- Chapter 2: pretraining keynote ---------- */
const P2 = { COLX: i => 60 + i * 31, PLANES: [66, 114, 162, 210, 258, 306] };
function buildS2(svg) {
  const r = E('g', null, svg);
  E('rect',{x:16,y:29,width:258,height:285,fill:'transparent','data-port':''},r);
  P2.field = E('rect', { x: 24, y: 34, width: 238, height: 272, fill: 'transparent' }, r);
  for (let i = 0; i < 7; i++) E('line', { x1: P2.COLX(i), y1: 40, x2: P2.COLX(i), y2: 306, class: 'ln faint' }, r);
  P2.PLANES.forEach((y) => { E('path', { d: `M24 ${y + 6} L40 ${y - 6} L262 ${y - 6} L246 ${y + 6} Z`, class: 'ln', fill: 'rgba(255,255,255,.02)' }, r); });
  T(r, 24, 24, 'LM head → loss', 'tiny'); T(r, 24, 324, 'embedding', 'tiny');
  T(r, 262, 52, 'L61', 'tiny', { 'text-anchor': 'end' }); T(r, 262, 295, 'L1', 'tiny', { 'text-anchor': 'end' });
  const cu = grad(svg, 'cu-s2', 24, 0, 262, 0, '#E5672F', '#F2A65A');
  const wave = E('g', null, r); const wl = E('rect', { x: 24, y: 0, width: 238, height: 2, rx: 1, fill: cu }, wave);
  const wg = E('rect', { x: 24, y: 0, width: 238, height: 16, fill: cu, opacity: 0.1 }, wave);
  const lf = T(r, 250, 112, 'forward ↑', 'tiny', { 'text-anchor': 'end', fill: '#9fc4d7' }); lf.style.fill = '#9fc4d7';
  const lg = T(r, 250, 138, 'gradients ↓', 'tiny', { 'text-anchor': 'end' }); lg.style.fill = '#F2A65A';
  E('line', { x1: 280, y1: 34, x2: 280, y2: 306, class: 'ln faint' }, r);
  const A = E('g', null, r);
  T(A, 292, 52, '“The cat” → next?', 'mono-i');
  const TOK = ['sat', 'is', 'was', 'ran'], FR = [0.45, 0.35, 0.2];
  const bars = TOK.map((t, i) => { const y = 70 + i * 26; { const tx = T(A, 292, y + 10, '', 'mono'); const sp = E('tspan', { 'font-size': 9, fill: '#9fc4d7' }, tx); sp.textContent = '␣'; const ts = E('tspan', null, tx); ts.textContent = t; } E('rect', { x: 336, y, width: 116, height: 12, rx: 6, fill: 'rgba(255,255,255,.06)' }, A); return E('rect', { x: 336, y, width: 4, height: 12, rx: 6, fill: i === 0 ? 'url(#gAccF)' : 'rgba(255,255,255,.28)' }, A); });
  const readout = T(A, 292, 184, '', 'mono'); const rd1 = E('tspan', { x: 292 }, readout); rd1.textContent = 'loss = −log p(sat)'; const rd2 = E('tspan', { x: 292, dy: '1.25em' }, readout);
  const B = E('g', null, r); T(B, 292, 52, 'accelerator racks', 'lab');
  const cells = []; for (let i = 0; i < 128; i++) cells.push(E('rect', { x: 292 + (i % 16) * 10.4, y: 66 + Math.floor(i / 16) * 10.4, width: 8, height: 8, rx: 1.5, fill: 'rgba(255,255,255,.1)' }, B));
  const lit = []; for (let i = 0; i < 128; i++) lit.push(E('rect', { x: 292 + (i % 16) * 10.4, y: 66 + Math.floor(i / 16) * 10.4, width: 8, height: 8, rx: 1.5, fill: 'url(#gAccF)', opacity: 0 }, B));
  T(B, 292, 166, 'illustrative cluster', 'tiny'); T(B, 292, 188, 'Muon + AdamW', 'tiny'); T(B, 292, 210, 'FP8, then FP4 QAT', 'tiny');
  const C = E('g', null, r); T(C, 292, 52, 'context window', 'lab');
  const ctx = [[10, '4K'], [28, '16K'], [64, '64K'], [128, '1M · bars not to scale']].map(([k, l], i) => { const y = 76 + i * 28; T(C, 458, y - 6, l, 'mono', { 'text-anchor': 'end' }); E('rect', { x: 292, y, width: 160, height: 10, rx: 5, fill: 'rgba(255,255,255,.06)' }, C); return { r: E('rect', { x: 292, y, width: 0.1, height: 10, rx: 5, fill: 'url(#gAccF)' }, C), w: 160 * k / 128 }; });
  { const sa = T(C, 458, 185, '', 'tiny', { 'text-anchor': 'end' }); const s1 = E('tspan', { x: 458 }, sa); s1.textContent = 'sparse attention'; const s2 = E('tspan', { x: 458, dy: '1.1em' }, sa); s2.textContent = 'from 64K'; }
  E('path', { d: 'M292 216 V300 H458', class: 'ln' }, r); T(r, 458, 322, 'loss · illustrative', 'tiny', { 'text-anchor': 'end' });
  let d = ''; for (let k = 0; k <= 48; k++) { const u = k / 48; d += (k ? ' L' : 'M') + (292 + 166 * u).toFixed(1) + ' ' + (292 - 66 * Math.exp(-3.2 * u) - 3 * Math.sin(u * 37) * Math.exp(-2.2 * u)).toFixed(1); }
  const loss = E('path', { d, class: 'acc', stroke: 'url(#gAccF)', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
  const PILLS = [['33T tokens', 24, 124], ['Muon + AdamW', 158, 116], ['FP8 → FP4', 284, 112]];
  const pills = PILLS.map(([s, x, w]) => { E('rect', { x, y: 336, width: w, height: 34, rx: 17, fill: '#1A1F2C', stroke: 'rgba(255,255,255,.16)' }, r); const hl = E('rect', { x, y: 336, width: w, height: 34, rx: 17, fill: 'none', stroke: '#e6bf80', 'stroke-width': 1.5, opacity: 0 }, r); T(r, x + w / 2, 358, s, 'mono-i', { 'text-anchor': 'middle', 'font-size': 13 }); return hl; });
  const a = anchorRect(r, 14, 14, 14 / 12);
  return { anchor: a, timeAnim: true, render(p, time) {
    const ps = lerp(0.03, 0.58, seg(p, 0.27, 0.46));
    bars.forEach((b, i) => { const v = i === 0 ? ps : (1 - ps) * FR[i - 1]; b.setAttribute('width', Math.max(4, 116 * v).toFixed(1)); });
    rd2.textContent = `= ${(-Math.log(ps)).toFixed(2)}`;
    const oA = 1 - seg(p, 0.5, 0.56), oB = seg(p, 0.5, 0.56) * (1 - seg(p, 0.74, 0.8)), oC = seg(p, 0.74, 0.8);
    op(A, oA); op(B, oB); op(C, oC);
    const g = lin(p, 0.52, 0.66); lit.forEach((c, i) => op(c, clamp(g * 1.3 - i / 128)));
    ctx.forEach((c, i) => c.r.setAttribute('width', Math.max(0.1, c.w * seg(p, 0.78 + i * 0.04, 0.86 + i * 0.04)).toFixed(1)));
    loss.style.strokeDashoffset = (1 - lin(p, 0.04, 0.98)).toFixed(4);
    op(pills[0], bump(p, 0, 0.25)); op(pills[1], bump(p, 0.25, 0.75)); op(pills[2], bump(p, 0.5, 0.75));
    const wv = RM ? (p > 0.25 && p < 0.5 ? 1 : 0) : bump(p, 0.27, 0.56, 0.04);
    op(wave, wv); op(lf, wv); op(lg, wv);
    const ph = RM ? 0.45 : (time / 2.2) % 1, wy = 40 + 262 * ph;
    wl.setAttribute('y', wy.toFixed(1)); wg.setAttribute('y', (wy - 14).toFixed(1));
    const cx = P2.COLX(3);
    let x = cx, y;
    if (p < 0.27) y = lerp(306, 40, sseg(p, 0.02, 0.24));
    else { const hx = 336 + Math.max(4, 116 * ps), hy = 76; const u1 = sseg(p, 0.28, 0.4), u2 = sseg(p, 0.54, 0.64); x = lerp(lerp(cx, hx, u1), cx, u2); y = lerp(lerp(40, hy, u1), 40, u2); }
    place(a, x, y);
  } };
}

/* ---------- Chapter 3: post-training blueprint ---------- */
function buildS3(svg) {
  const acc = grad(svg, 'acc-s3', 140, 0, 300, 0, '#4ea5b8', '#e6bf80');
  const r = E('g', null, svg);
  for (const y of [20, 150, 214, 300]) E('line', { x1: 0, y1: y, x2: 480, y2: y, class: 'ln cons' }, r);
  E('rect', { x: 190, y: 334, width: 282, height: 58, class: 'ln' }, r); E('line', { x1: 190, y1: 364, x2: 472, y2: 364, class: 'ln faint' }, r);
  T(r, 464, 355, 'SHEET 3 · POST-TRAINING', 'tiny', { 'text-anchor': 'end' }); T(r, 464, 384, 'GROUP SIZE ILLUSTRATIVE', 'tiny', { 'text-anchor': 'end' });
  const P = [['SFT', 24, 72], ['RL · GRPO', 120, 120], ['OPD · MERGE', 264, 168]];
  const pip = P.map(([s, x, w]) => { const f = E('rect', { x, y: 20, width: w, height: 28, rx: 4, fill: 'url(#gAccF)', opacity: 0 }, r); E('rect', { x, y: 20, width: w, height: 28, rx: 4, class: 'ln' }, r); T(r, x + w / 2, 38, s, 'mono-i', { 'text-anchor': 'middle', 'font-size': 11 }); return f; });
  E('path', { d: 'M96 34 H118', class: 'ln', 'marker-end': 'url(#mW)' }, r); E('path', { d: 'M240 34 H262', class: 'ln', 'marker-end': 'url(#mW)' }, r);
  const pglow = E('rect', { x: 24, y: 150, width: 120, height: 64, rx: 4, fill: 'url(#gAccF)', opacity: 0 }, r);
  E('rect', { x: 24, y: 150, width: 120, height: 64, rx: 4, class: 'ln' }, r);
  E('rect',{x:26,y:152,width:41,height:59,fill:'transparent','data-port':''},r);
  tower(r, 30, 156, 30, 52, 'rgba(255,255,255,.9)', 5);
  T(r, 102, 178, 'POLICY', 'mono-i', { 'text-anchor': 'middle', 'font-size': 12 }); T(r, 102, 202, 'tower', 'tiny', { 'text-anchor': 'middle' });
  const upd = T(r, 24, 118, '', 'tiny'); { const u1 = E('tspan', { x: 24 }, upd); u1.textContent = 'GRPO + OPD'; const u2 = E('tspan', { x: 24, dy: '1.1em' }, upd); u2.textContent = 'distill'; }
  E('rect', { x: 12, y: 300, width: 144, height: 52, rx: 4, class: 'ln dash' }, r); T(r, 84, 322, 'TEACHERS', 'mono-i', { 'text-anchor': 'middle', 'font-size': 11 }); T(r, 84, 344, 'specialists', 'tiny', { 'text-anchor': 'middle' });
  const kl = E('path', { d: 'M84 214 V228 L94 234 L74 246 L94 258 L74 270 L94 282 L84 288 V300', class: 'ln', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
  const klT = E('g', null, r); { const kt = T(klT, 100, 230, '', 'mono-i', { 'font-size': 11 }); [['reverse KL', 'mono-i'], ['(OPD)', 'mono-i'], ['student ←', 'tiny'], ['teachers', 'tiny']].forEach(([w, c], j) => { const ts = E('tspan', { x: 100, class: c }, kt); if (j) ts.setAttribute('dy', '1.15em'); ts.textContent = w; }); }
  const SC = [0, 1, 0, 1, 0, 0, 1, 0]; const mean = SC.reduce((a, b) => a + b, 0) / SC.length; const sd = Math.sqrt(SC.reduce((a, b) => a + (b - mean) * (b - mean), 0) / SC.length) || 1;
  const AY = i => 92 + i * 28;
  T(r, 292, 84, 'VERIFY', 'mono-i', { 'font-size': 11 }); T(r, 478, 84, 'group mean', 'tiny', { 'text-anchor': 'end' });
  const axis = E('line', { x1: 410, y1: 90, x2: 410, y2: 318, class: 'ln dash' }, r);
  E('line', { x1: 310, y1: 90, x2: 310, y2: 318, class: 'ln faint' }, r);
  E('path', { d: 'M200 92 V316 M196 92 H204 M196 316 H204', class: 'ln faint' }, r);
  const att = SC.map((s, i) => {
    const y = AY(i);
    const fan = E('path', { d: `M144 182 C176 182 182 ${y + 10} 210 ${y + 10}`, class: 'ln faint', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
    const fanA = s ? E('path', { d: `M144 182 C176 182 182 ${y + 10} 210 ${y + 10}`, class: 'acc', stroke: acc, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1, opacity: 0 }, r) : null;
    const g = E('g', null, r); const ink = E('rect', { x: 210, y, width: 90, height: 20, rx: 3, fill: '#fff', opacity: 0 }, g);
    E('rect', { x: 210, y, width: 90, height: 20, rx: 3, class: 'ln', 'stroke-dasharray': '4 3' }, g); const lab = T(g, 220, y + 14, 'attempt ' + (i + 1), 'tiny nh');
    const sc = T(r, 338, y + 14, String(s), 'mono-i', { 'text-anchor': 'middle' });
    const adv = (s - mean) / sd; const len = Math.abs(adv) * 34;
    const bar = E('rect', { x: adv >= 0 ? 410 : 410 - len, y: y + 4, width: len, height: 12, rx: 2, fill: s ? 'url(#gAccF)' : 'rgba(255,255,255,.38)' }, r);
    return { fan, fanA, g, ink, lab, sc, bar, adv, len, s };
  });
  const a = anchorRect(r, 30, 30, 1);
  const path1 = cubicPts([144, 182], [176, 182], [182, AY(1) + 10], [210, AY(1) + 10], 16).filter(q => q[0] <= 190).concat([[192, AY(1) + 10]]);
  const trk = makeTrack([[0.3, 0.45, path1]]);
  return { anchor: a, render(p) {
    op(pip[0], 0.35 * bump(p, 0, 0.13)); op(pip[1], 0.35 * bump(p, 0.12, 0.25)); op(pip[2], 0.35 * seg(p, 0.24, 0.28));
    const ink = seg(p, 0.77, 0.86);
    att.forEach((t, i) => {
      const d = seg(p, 0.27 + i * 0.015, 0.4 + i * 0.015); t.fan.style.strokeDashoffset = (1 - d).toFixed(4); op(t.g, d);
      if (t.fanA) { t.fanA.style.strokeDashoffset = (1 - d).toFixed(4); op(t.fanA, ink); }
      op(t.sc, seg(p, 0.52 + i * 0.012, 0.58 + i * 0.012));
      const bw = t.len * seg(p, 0.62 + i * 0.01, 0.72 + i * 0.01); t.bar.setAttribute('width', bw.toFixed(2)); if (t.adv < 0) t.bar.setAttribute('x', (410 - bw).toFixed(2));
      if (t.s) { op(t.ink, ink); t.lab.style.fill = ink > 0.5 ? '#123A63' : ''; } else op(t.g, d * (1 - 0.28 * ink));
    });
    op(axis, seg(p, 0.6, 0.66));
    kl.style.strokeDashoffset = (1 - seg(p, 0.82, 0.92)).toFixed(4); op(klT, seg(p, 0.86, 0.94)); op(upd, seg(p, 0.84, 0.92)); op(pglow, 0.3 * seg(p, 0.84, 0.9));
    const q = trk.at(p); place(a, q.x, q.y);
  } };
}

/* ---------- Chapter 4: the tower (training / inference) ---------- */
function offsetPoly(pts, o) {
  const P = pts.filter((q, i) => i === 0 || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]); const n = P.length, out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  for (let i = 0; i < n; i++) {
    const n1 = i > 0 ? nrm(P[i - 1], P[i]) : nrm(P[0], P[1]), n2 = i < n - 1 ? nrm(P[i], P[i + 1]) : n1;
    let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const ml = Math.hypot(mx, my); if (ml < 1e-6) { mx = n1[0]; my = n1[1]; } else { mx /= ml; my /= ml; }
    const d = Math.max(0.4, mx * n1[0] + my * n1[1]); out.push([P[i][0] + mx * o / d, P[i][1] + my * o / d]);
  }
  return out;
}
function buildS4(svg) {
  const acc = grad(svg, 'acc-s4', 0, 1400, 0, 0, '#4ea5b8', '#9fc4d7');
  const cuG = grad(svg, 'cu-s4', 0, 0, 0, 1400, '#F2A65A', '#E5672F');
  const W = E('g', null, svg);
  const base = E('g', null, W), flow = E('g', null, W), DET = E('g', null, W), OV = E('g', { class: 'ov' }, W), TG = E('g', null, W);
  const L = (d, c, g) => E('path', { d, class: c || 'ln' }, g || base);
  const R = (x, y, w, h, c, rx) => E('rect', { x, y, width: w, height: h, rx: rx == null ? 4 : rx, class: c || 'ln' }, base);
  const X = (x, y, s, c, a, g) => T(g || DET, x, y, s, c || 'w-lab', a ? { 'text-anchor': a } : null);
  const oplus = (cx, cy) => { E('circle', { cx, cy, r: 12, class: 'ln' }, base); L(`M${cx - 7} ${cy} H${cx + 7} M${cx} ${cy - 7} V${cy + 7}`); };
  for (const y of [20, 110, 370, 800, 1100, 1250]) L(`M-40 ${y} H640`, 'ln cons');
  for (const x of [110, 160, 440]) L(`M${x} -10 V1420`, 'ln cons');
  L('M594 254 V1222 M586 254 H602 M586 1222 H602', 'ln');
  X(614, 738, '61 layers · each its own weights', 'w-sm', 'middle').setAttribute('transform', 'rotate(90 614 738)');
  L('M160 1324 V1340 M440 1324 V1340 M160 1332 H440', 'ln faint'); X(370, 1358, 'd_model 7,168', 'w-tiny', 'middle');
  R(160, 20, 280, 60);
  const topT = E('g', null, DET), topI = E('g', null, DET);
  T(topT, 176, 46, 'LOSS', 'w-lab'); T(topT, 176, 68, 'vs real next token “ on”', 'w-sm');
  T(topI, 176, 46, 'TO SAMPLER', 'w-lab'); T(topI, 176, 68, 'picks the next token', 'w-sm');
  L('M410 110 V80');
  R(160, 110, 280, 46); X(176, 131, 'LM HEAD'); X(176, 149, '4 streams → 7,168 → 129,280 logits', 'w-tiny');
  L('M410 186 V156'); R(160, 186, 280, 34); X(176, 208, 'RMSNorm · final', 'w-sm');
  L('M110 370 V240 H410 V220');
  const plates = []; const plate = y => { R(160, y, 280, 10, 'ln', 2); L(`M110 ${y + 5} H160`, 'ln faint'); plates.push(y); };
  for (let k = 0; k < 6; k++) plate(254 + k * 16);
  X(104, 300, 'layers i+1…61', 'w-tiny', 'end');
  R(140, 370, 320, 730, 'ln dash', 8); X(152, 394, 'LAYER i · ONE DECODER BLOCK', 'w-tiny');
  L('M110 1100 V370'); X(104, 1010, 'mHC 4-stream', 'w-tiny', 'end');
  L('M110 1080 H300 V1064'); R(200, 1030, 200, 34); X(212, 1052, 'RMSNorm', 'w-sm'); L('M300 1030 V1004');
  R(160, 800, 280, 204); X(172, 824, 'CSA / HCA'); X(428, 824, 'hybrid attn', 'w-tiny', 'end');
  R(222, 858, 104, 104, 'ln faint', 2); R(216, 852, 104, 104, 'ln faint', 2);
  const TK = ['The', 'cat', 'sat', 'on']; const attRow = [];
  for (let i = 0; i < 4; i++) { X(204, 846 + i * 26 + 18, TK[i], 'w-tiny', 'end');
    for (let j = 0; j < 4; j++) { const x = 210 + j * 26, y = 846 + i * 26; if (j <= i) { E('rect', { x, y, width: 26, height: 26, class: 'ln', fill: 'rgba(255,255,255,.05)' }, base); if (i === 2) attRow.push(E('rect', { x: x + 2, y: y + 2, width: 22, height: 22, rx: 2, fill: 'url(#gAccF)', opacity: 0 }, base)); }
      else { E('rect', { x, y, width: 26, height: 26, class: 'ln faint', 'data-mark': 'mask' }, base); L(`M${x} ${y + 26} L${x + 26} ${y}`, 'ln faint'); } } }
  X(172, 994, 'causal mask', 'w-tiny');
  X(386, 990, 'x', 'w-sm', 'middle'); L('M386 978 V974'); R(346, 950, 80, 24); X(386, 967, 'W_kv', 'w-tiny', 'middle'); L('M386 950 V934');
  R(350, 908, 72, 26); X(386, 926, '4|128 → 1', 'w-tiny', 'middle'); L('M386 908 V890'); R(346, 866, 80, 24); X(386, 883, 'entry', 'w-tiny', 'middle'); X(386, 856, 'K = V', 'w-tiny', 'middle');
  const latA = E('rect', { x: 350, y: 908, width: 72, height: 26, rx: 4, fill: 'url(#gAccF)', opacity: 0 }, base);
  L('M300 800 V790 H122'); oplus(110, 780); X(316, 790, 'W_o → 7,168', 'w-tiny');
  L('M110 760 H300 V746'); R(200, 712, 200, 34); X(212, 734, 'RMSNorm', 'w-sm'); L('M300 712 V704');
  R(160, 572, 280, 132); X(172, 692, 'ROUTER');
  const routerLabel = X(428, 692, 'top-6 of 384', 'w-tiny', 'end');
  const renderRouter = localRouterDrawing(base, routerLabel);
  R(160, 500, 56, 44); X(188, 527, 'shared', 'w-tiny', 'middle'); L('M188 572 V544', 'ln faint');
  L('M188 500 L300 476', 'ln faint');
  E('circle', { cx: 300, cy: 462, r: 14, class: 'ln' }, base); X(322, 466, 'Σ weighted sum', 'w-tiny');
  L('M300 448 V420 H122'); oplus(110, 410);
  for (let k = 0; k < 6; k++) plate(1132 + k * 16);
  [[1138, 'layers 4…i−1', 'MoE'], [1200, 'layers 1–3', 'Hash-MoE']].forEach(([y, l1, l2]) => { const t2 = X(104, y, '', 'w-tiny', 'end'); const a1 = E('tspan', { x: 104 }, t2); a1.textContent = l1; const a2 = E('tspan', { x: 104, dy: '1.15em' }, t2); a2.textContent = l2; });
  L('M110 1240 V1100');
  R(160, 1250, 280, 56); for (let y = 1258; y < 1306; y += 8) L(`M160 ${y} H440`, 'ln faint');
  const embA = E('rect', { x: 161, y: 1274, width: 278, height: 8, fill: 'url(#gAccF)', opacity: 0 }, base);
  X(172, 1271, 'EMBEDDING'); X(428, 1271, '129,280 rows', 'w-tiny', 'end');
  L('M300 1250 V1240 H110');
  X(318, 1396, 'token id · “ sat”', 'w-sm');
  const kvG = E('g', null, base); E('path', { d: 'M426 921 H470', class: 'ln', 'marker-end': 'url(#mW)' }, kvG);
  const kvCells = []; for (let i = 0; i < 6; i++) { E('rect', { x: 476, y: 836 + i * 26, width: 84, height: 20, rx: 3, class: 'ln' }, kvG); kvCells.push(E('rect', { x: 478, y: 838 + i * 26, width: 0.1, height: 16, rx: 2, fill: 'url(#gAccF)' }, kvG)); }
  const kvPl = plates.map(y => { E('rect', { x: 452, y, width: 40, height: 10, rx: 2, class: 'ln faint' }, kvG); return E('rect', { x: 453, y: y + 1, width: 0.1, height: 8, rx: 1.5, fill: 'url(#gAccF)' }, kvG); });
  const kvT = X(560, 813, '', 'w-tiny', 'end'); [['KV cache', 813], ['compressed', 827]].forEach(([l, y]) => { const ts = E('tspan', { x: 560, y }, kvT); ts.textContent = l; });
  const TAGS = [[448, 138], [448, 208], [448, 300], [448, 526], [448, 640], [408, 734], [448, 900], [408, 1052], [448, 1176], [448, 1282]];
  const tags = TAGS.map(([x, y]) => { const t = T(TG, x, y, 'Δw', 'w-sm'); t.style.fill = '#F2A65A'; return { t, f: (y - 20) / 1380 }; });
  const ovLoss = T(OV, 96, 58, 'LOSS', 'w-ov', { 'text-anchor': 'end' }), ovSamp = T(OV, 96, 58, 'SAMPLER', 'w-ov', { 'text-anchor': 'end' });
  T(OV, 96, 142, 'LM head', 'w-ov', { 'text-anchor': 'end' }); T(OV, 96, 306, '61 layers', 'w-ov', { 'text-anchor': 'end' });
  T(OV, 96, 760, 'one block', 'w-ov', { 'text-anchor': 'end' }); T(OV, 96, 1288, 'embedding', 'w-ov', { 'text-anchor': 'end' });
  const ovF = T(OV, 96, 560, 'forward ↑', 'w-ov', { 'text-anchor': 'end' }); ovF.style.fill = '#9fc4d7';
  const ovB = T(OV, 478, 470, 'gradients ↓', 'w-ov'); ovB.style.fill = '#F2A65A';
  const ovK = T(OV, 478, 820, 'KV cache', 'w-ov'); ovK.style.fill = '#9fc4d7';
  const fwd = makeTrack([
    [0.02, 0.06, [[300, 1390], [300, 1306], [300, 1278]]],
    [0.07, 0.1, [[300, 1278], [300, 1240], [110, 1240]]],
    [0.12, 0.17, [[110, 1240], [110, 1080], [300, 1080], [300, 1047]]],
    [0.18, 0.22, [[300, 1047], [300, 1004], [275, 911]]],
    [0.34, 0.39, [[275, 911], [300, 800], [300, 790], [110, 790], [110, 780]]],
    [0.4, 0.43, [[110, 780], [110, 760], [300, 760], [300, 729]]],
    [0.45, 0.49, [[300, 729], [300, 704], localRouterCenter(141)]],
    [0.5, 0.53, [localRouterCenter(141), [314, 522]]],
    [0.535, 0.56, [[314, 522], [300, 462]]],
    [0.57, 0.62, [[300, 462], [300, 420], [110, 420], [110, 240], [410, 240]]],
    [0.68, 0.72, [[410, 240], [410, 203], [410, 133]]],
    [0.73, 0.76, [[410, 133], [410, 50]]]
  ]);
  const fPath = E('path', { d: fwd.d, class: 'acc', stroke: acc }, flow);
  const rev = fwd.pts.slice().reverse();
  const bPath = E('path', { d: '', class: 'acc', stroke: cuG }, flow);
  const SPC = 200, NF = Math.ceil(fwd.total / SPC) + 1, NB = NF + 2, fChev = [], bChev = [];
  const chev = col => E('path', { d: CHEV, fill: 'none', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', stroke: col }, flow);
  for (let i = 0; i < NF; i++) fChev.push(chev('#9fc4d7'));
  for (let i = 0; i < NB; i++) bChev.push(chev('#F2A65A'));
  const a = anchorRect(W, 30, 30, 1); a.dataset.lab = '0';
  const KF = [[0, 300, 700, 0], [0.06, 290, 1290, 420], [0.11, 280, 1180, 440], [0.2, 300, 960, 420], [0.27, 360, 910, 470], [0.33, 360, 910, 470], [0.4, 280, 790, 420], [0.47, 300, 640, 420], [0.55, 300, 540, 420], [0.6, 300, 700, 0], [0.66, 300, 700, 0], [0.71, 320, 160, 420], [0.765, 320, 130, 420], [0.8, 300, 700, 0], [1, 300, 700, 0]];
  let bw = null, bwZoom = -1;
  const self = { anchor: a, timeAnim: true, m: 0, mt: 0, aspect: 2, mobile: false, cw: 400 };
  // Overview and detail labels share the same places, so one set replaces the other; the camera may rest at any zoom.
  const DETAIL_ZOOM = 0.56;
  DET.style.transition = OV.style.transition = RM ? 'none' : 'opacity .25s';
  self.render = function (p, time) {
    let k = 0; while (k < KF.length - 2 && p > KF[k + 1][0]) k++;
    const A0 = KF[k], A1 = KF[k + 1], u = RM ? (p >= A1[0] - 1e-6 ? 1 : 0) : sstep(lin(p, A0[0], A1[0]));
    const wFull = Math.max(840, 1480 / self.aspect), wBase = lerp(A0[3] || wFull, A1[3] || wFull, u);
    const kvExpand = self.m > 0.25 && wBase < 520 ? clamp(self.m) : 0;
    const minX = -28, maxX = self.m > 0.25 ? 596 : 486;
    const w = Math.max(wBase + kvExpand * 96, maxX - minX);
    const h = w * self.aspect;
    const rawCx = lerp(A0[1], A1[1], u) + kvExpand * 26;
    const cx = clamp(rawCx, maxX - w / 2, minX + w / 2);
    const cy = lerp(A0[2], A1[2], u);
    svg.setAttribute('viewBox', `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    const zoom = self.cw / w; svg.style.setProperty('--sw', (1.25 / zoom).toFixed(3) + 'px'); svg.style.setProperty('--fs', (1 / zoom).toFixed(4));
    const det = zoom >= DETAIL_ZOOM ? 1 : 0; op(DET, det); op(OV, 1 - det); OV.style.fontSize = Math.max(30, 12.5 / zoom).toFixed(1) + 'px';
    const m = clamp(self.m), trainA = 1 - m;
    const q = fwd.at(p); place(a, q.x, q.y);
    fPath.style.strokeDasharray = `${q.L.toFixed(1)} ${(fwd.total + 10).toFixed(1)}`;
    const top = p >= 0.76;
    if (!bw || Math.abs(zoom - bwZoom) / zoom > 0.01) { bwZoom = zoom; bw = makePoly(offsetPoly(rev, 6 / zoom)); bPath.setAttribute('d', bw.d); }
    const ph = RM ? 0.5 : (time * 0.55) % 1, cs = (1 / zoom * 1.1).toFixed(3);
    for (let i = 0; i < NF; i++) { const L0 = (i + ph) * SPC, c = fChev[i]; if (L0 > q.L || L0 > fwd.total) { op(c, 0); continue; } const s = fwd.poly.at(L0); tr(c, `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${(s.ang * 57.2958 - 90).toFixed(1)}) scale(${cs})`); op(c, top ? 0.95 : 0.55); }
    const wf = RM ? (p >= 0.8 ? 1 : 0) : seg(p, 0.8, 0.88), bwL = wf * bw.total, bwOn = top ? trainA : 0;
    bPath.style.strokeDasharray = `${bwL.toFixed(1)} ${(bw.total + 10).toFixed(1)}`; op(bPath, bwOn);
    for (let i = 0; i < NB; i++) { const L0 = (i + ph) * SPC, c = bChev[i]; if (L0 > bwL || L0 > bw.total) { op(c, 0); continue; } const s = bw.at(L0); tr(c, `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${(s.ang * 57.2958 - 90).toFixed(1)}) scale(${cs})`); op(c, bwOn); }
    const tfs = (Math.max(11, Math.min(15, 12 * zoom)) / zoom).toFixed(2) + 'px';
    tags.forEach(t => { op(t.t, bwOn * clamp((wf - t.f) * 12)); t.t.style.fontSize = tfs; });
    op(ovB, bwOn * clamp(wf * 3)); op(ovLoss, trainA); op(ovSamp, m); op(ovK, m); op(ovF, 1);
    op(embA, seg(p, 0.04, 0.07)); attRow.forEach((n, j) => op(n, seg(p, 0.19 + j * 0.012, 0.23 + j * 0.012))); op(latA, 0.5 * seg(p, 0.25, 0.3));
    renderRouter(seg(p, .45, .49), seg(p, .495, .525));
    op(topT, trainA); op(topI, m);
    const kvF = m * (p < 0.88 ? 1 : (RM ? 1 : seg(p, 0.89, 0.96)));
    op(kvG, m); op(kvT, m); kvCells.forEach((c, i) => c.setAttribute('width', Math.max(0.1, 80 * clamp(kvF * 6 - i)).toFixed(1))); kvPl.forEach((c, i) => c.setAttribute('width', Math.max(0.1, 38 * clamp(kvF * 1.2 - i * 0.015)).toFixed(1)));
  };
  return self;
}

/* ---------- Chapter 5: serving schematic ---------- */
const P5 = { LOOP: [[66, 80], [402, 80], [402, 290], [66, 290], [66, 80]], NODES: [] };
function buildS5(svg) {
  const r = E('g', null, svg);
  const d = E('defs', null, svg); const pat = E('pattern', { id: 'dots5', width: 24, height: 24, patternUnits: 'userSpaceOnUse' }, d); E('circle', { cx: 12, cy: 12, r: 1, fill: '#CDD3DF' }, pat);
  E('rect', { x: -480, y: -400, width: 1440, height: 1200, fill: 'url(#dots5)' }, r);
  const segs = [[111, 80, 133, 80], [223, 80, 245, 80], [335, 80, 357, 80], [402, 100, 402, 268], [357, 290, 335, 290], [245, 290, 223, 290], [133, 290, 113, 290], [66, 270, 66, 102]];
  segs.forEach(([x1, y1, x2, y2]) => E('path', { d: `M${x1} ${y1} L${x2} ${y2}`, class: 'ln strong', 'marker-end': 'url(#mD)' }, r));
  E('path', { d: 'M332 182 H400', class: 'ln strong', 'marker-end': 'url(#mD)', 'marker-start': 'url(#mD)' }, r); const fwdLab = T(r, 366, 172, 'forward ↑', 'tiny', { 'text-anchor': 'middle' });
  E('path', { d: 'M290 270 C290 240 380 240 380 268', class: 'ln strong', 'marker-end': 'url(#mD)' }, r); const nextLab = T(r, 335, 234, 'next token', 'tiny', { 'text-anchor': 'middle' });
  T(r, 464, 50, 'often compute-limited', 'tiny', { 'text-anchor': 'end' });
  const NODES = [['client', 24, 60], ['gate', 136, 60], ['batch', 248, 60], ['prefill', 360, 60], ['decode', 360, 270], ['sampler', 248, 270], ['guardrail', 136, 270], ['stream', 24, 270]];
  P5.NODES = NODES.map(([, x, y]) => [x - 3, y - 3, x + 87, y + 43]);
  const nodes = {}; NODES.forEach(([n, x, y]) => { const g = E('g', null, r); E('rect', { x: x - 3, y, width: 90, height: 40, rx: 10, fill: '#fff', stroke: '#CFD5E1' }, g); const hl = E('rect', { x: x - 3, y, width: 90, height: 40, rx: 10, fill: 'url(#gAccF)', opacity: 0 }, g); const t = T(g, x + 42, y + 25, n, 'lab', { 'text-anchor': 'middle', 'font-size': 14 }); nodes[n] = { hl, t }; });
  const mG = E('g', null, r);
  const mShadow = E('rect', { x: 172, y: 156, width: 156, height: 62, rx: 12, fill: 'rgba(18,58,99,.22)', filter: 'url(#fBlur)', opacity: 0 }, mG);
  E('rect', { x: 170, y: 148, width: 160, height: 68, rx: 12, fill: '#fff', stroke: '#123A63' }, mG);
  const mHl = E('rect', { x: 170, y: 148, width: 160, height: 68, rx: 12, fill: 'none', stroke: 'url(#gAccF)', 'stroke-width': 2, opacity: 0 }, mG);
  E('rect',{x:174,y:150,width:52,height:63,fill:'transparent','data-port':''},mG);
  tower(mG, 180, 154, 30, 56, '#123A63', 5);
  const mBus = E('line', { x1: 182.1, y1: 210, x2: 182.1, y2: 154, stroke: '#2b5b84', 'stroke-width': 1.6, 'stroke-dasharray': '3 5', opacity: 0 }, mG);
  T(mG, 276, 182, 'MODEL', 'disp', { 'text-anchor': 'middle', 'font-size': 16 }); const mSub = T(mG, 276, 200, '61 layers', 'tiny', { 'text-anchor': 'middle' });
  const inset = E('g', { opacity: 0 }, mG);
  for (let i = 0; i < 5; i++) E('rect', { x: 216, y: 163 + i * 8.4, width: 10, height: 5, rx: 1, fill: 'none', stroke: '#7b8c9f', 'stroke-width': 0.6 }, inset);
  const insetKV = []; for (let i = 0; i < 5; i++) insetKV.push(E('rect', { x: 216.5, y: 163.5 + i * 8.4, width: 0.1, height: 4, rx: 1, fill: 'url(#gAccF)' }, inset));
  T(inset, 221, 159, 'KV', 'tiny', { 'text-anchor': 'middle', 'font-size': 6 });
  T(inset, 276, 208, 'inference · frozen', 'tiny', { 'text-anchor': 'middle', 'font-size': 6.5 });
  const PW = [44, 50, 50, 42], PL = ['The', 'cat', '', 'on']; let px = 24; const pchips = [];
  PW.forEach((w, i) => { E('rect', { x: px, y: 12, width: w, height: 24, rx: 12, fill: i === 2 ? 'none' : '#EEF1F7' }, r); const h = E('rect', { x: px, y: 12, width: w, height: 24, rx: 12, fill: 'url(#gAccF)', opacity: 0 }, r);
    if (PL[i]) { const t = T(r, px + w / 2, 28, '', 'mono-i', { 'text-anchor': 'middle' }); if (i > 0) { const sp = E('tspan', { fill: '#2b5b84', 'font-size': 10 }, t); sp.textContent = '␣'; } const ts = E('tspan', null, t); ts.textContent = PL[i]; }
    pchips.push({ x: px, w, h }); px += w + 6; });
  T(r, px + 6, 28, 'prompt', 'tiny');
  T(r, 252, 326, 'KV CACHE · inference only', 'tiny').style.letterSpacing = '0';
  E('rect', { x: 256, y: 334, width: 218, height: 48, rx: 10, fill: '#F4F6FA', stroke: '#D5DAE5' }, r);
  const KVL = ['The', 'cat', '', 'on', 'the', 'mat']; const kv = KVL.map((l, i) => { const x = 260 + i * 35; E('rect', { x, y: 346, width: 32, height: 24, rx: 6, fill: '#E6EAF2' }, r); const f = E('rect', { x, y: 346, width: 32, height: 24, rx: 6, fill: 'url(#gAccF)', opacity: 0 }, r); const t = l ? T(r, x + 16, 362, l, 'tiny', { 'text-anchor': 'middle' }) : null; return { f, t }; });
  /* Word conveyor under the stream node. The sentence rolls along the belt as each token arrives: earlier words slide left, the new one drops on at the head and takes the orange highlight. The travelling "sat" token rides its own tile. */
  const CV = { x: 24, y: 316, w: 212, h: 34, head: 228 }, CGAP = 5;
  const CW = [34, 42, 50, 36, 42, 42], CL = ['The', 'cat', 'sat', 'on', 'the', 'mat'], CT = [0.56, 0.595, 0.63, 0.665, 0.82, 0.86], SATI = 2;
  const cdefs = svg.querySelector('defs') || E('defs', null, svg);
  E('rect', { x: CV.x + 2, y: CV.y + 2, width: CV.w - 4, height: CV.h - 4, rx: 15 }, E('clipPath', { id: 'clip-conv' }, cdefs));
  const belt = E('g', { id: 'wordConveyor', 'data-shift': '0', 'data-tokens': '0' }, r);
  E('rect', { x: CV.x, y: CV.y, width: CV.w, height: CV.h, rx: 17, fill: '#F4F6FA', stroke: '#D5DAE5' }, belt);
  const roll = E('line', { x1: CV.x + 16, y1: CV.y + CV.h - 3.5, x2: CV.x + CV.w - 16, y2: CV.y + CV.h - 3.5, stroke: '#B9C1D0', 'stroke-width': 1.5, 'stroke-dasharray': '3 6', 'stroke-linecap': 'round' }, belt);
  const tilesG = E('g', { 'clip-path': 'url(#clip-conv)' }, belt);
  const tiles = CL.map((l, i) => { const g = E('g', null, tilesG); if (i === SATI) return { g, w: CW[i] };
    E('rect', { x: 0, y: CV.y + 4, width: CW[i], height: 24, rx: 12, fill: '#E6EAF2' }, g);
    const hot = E('rect', { x: 0, y: CV.y + 4, width: CW[i], height: 24, rx: 12, fill: '#e5672f', opacity: 0 }, g);
    const t = T(g, CW[i] / 2, CV.y + 20, '', 'mono-i', { 'text-anchor': 'middle' }); if (i > 0) { const sp = E('tspan', { fill: '#2b5b84', 'font-size': 10 }, t); sp.textContent = '␣'; } const ts = E('tspan', null, t); ts.textContent = l;
    return { g, hot, t, w: CW[i] }; });
  const check = E('path', { d: 'M200 262 l4 4 l9 -9', fill: 'none', stroke: '#2b5b84', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
  const lefts = [T(r, 24, 372, 'example PD pools · small-batch decode', 'tiny'), T(r, 24, 396, 'TTFT 0.2 s · 180 tok/s (illustrative)', 'tiny')];
  const a = anchorRect(r, 50, 24, 50 / 72);
  const ptr = makeTrack([[0.42, 0.53, [[155, 24], [470, 24], [470, 392], [340, 392], [340, 358]]]]);
  const ACT = [['client', 'gate'], ['batch'], ['prefill'], ['decode'], ['sampler', 'guardrail', 'stream']];
  const self = { anchor: a, timeAnim: true, mobile: false, aspect: 400 / 480 };
  self.render = function (p, time) {
    const fk = parseFloat(svg.style.getPropertyValue('--fs')) || 0; lefts[0].textContent = fk > 1.05 ? 'example PD pools' : 'example PD pools · small-batch decode'; lefts.forEach(n => op(n, 1)); if (svg.getAttribute('viewBox') !== '0 0 480 400') svg.setAttribute('viewBox', '0 0 480 400');
    const n = 5; const hlv = {};
    ACT.forEach((names, k) => { const v = RM ? (Math.min(4, Math.floor(p * n)) === k ? 1 : 0) : bump(p, k / n, (k + 1) / n, 0.035); names.forEach(nm => { hlv[nm] = Math.max(hlv[nm] || 0, v); }); });
    Object.keys(nodes).forEach(nm => { const v = hlv[nm] || 0; op(nodes[nm].hl, v); nodes[nm].t.style.fill = v > 0.5 ? '#fff' : ''; });
    pchips.forEach((c, i) => op(c.h, i === 2 ? 0 : bump(p, 0.42, 0.58, 0.04)));
    kv.forEach((c, i) => { const v = i < 4 ? seg(p, 0.46, 0.54) : seg(p, i === 4 ? 0.64 : 0.72, i === 4 ? 0.68 : 0.76); op(c.f, v); if (c.t) c.t.style.fill = v > 0.5 ? '#fff' : ''; });
    const arr = CT.map(t0 => RM ? (p >= t0 ? 1 : 0) : seg(p, t0, t0 + 0.035)); let C = 0, satCx = CV.head;
    const L = arr.reduce((s, v, i) => s + v * (CW[i] + CGAP), 0);
    tiles.forEach((tl, i) => { C += CW[i] + CGAP; const right = CV.head - (L - C), v = arr[i];
      tr(tl.g, `translate(${(right - tl.w).toFixed(2)} ${(RM ? 0 : -16 * (1 - v)).toFixed(2)})`); op(tl.g, Math.min(1, v * 1.6));
      if (i === SATI) satCx = right - tl.w / 2;
      else { const hv = v * (1 - (arr[i + 1] || 0)); op(tl.hot, hv); tl.t.style.fill = hv > 0.5 ? '#141c27' : ''; } });
    roll.setAttribute('stroke-dashoffset', (-(L + (RM ? 0 : time * 8))).toFixed(1)); belt.dataset.shift = L.toFixed(1); belt.dataset.tokens = arr.reduce((s, v) => s + v, 0).toFixed(2);
    check.style.strokeDashoffset = (1 - seg(p, 0.85, 0.9)).toFixed(4);
    const z = RM ? (p >= 0.4 && p < 0.8 ? 1 : 0) : seg(p, 0.4, 0.47) * (1 - seg(p, 0.77, 0.83));
    const s = 1 + 0.78 * z; tr(mG, `translate(250 182) scale(${s.toFixed(4)}) translate(-250 -182)`);
    op(inset, z); op(mShadow, z); op(mSub, 1 - z); op(fwdLab, 1 - z); op(nextLab, 1 - z); if (fk > 0) mG.style.setProperty('--fsl', (fk / s).toFixed(3)); op(mHl, Math.max(hlv.prefill || 0, hlv.decode || 0));
    op(mBus, z); mBus.style.strokeDashoffset = RM ? 0 : (-(time * 16) % 8).toFixed(2);
    insetKV.forEach(c => c.setAttribute('width', Math.max(0.1, 9 * seg(p, 0.46, 0.54)).toFixed(2)));
    const u = sseg(p, 0.42, 0.53), aw = lerp(lerp(50, 32, u), 46, sseg(p, 0.56, 0.63)); a.setAttribute('width', aw.toFixed(1)); a.dataset.u = aw.toFixed(1); a.dataset.k = (aw / 72).toFixed(3);
    let q = ptr.at(p); const hand = sseg(p, 0.55, 0.64); if (hand > 0) q = { x: lerp(q.x, satCx, hand), y: lerp(q.y, CV.y + CV.h / 2, hand) };
    place(a, q.x, q.y);
  };
  return self;
}

/* ---------- Chapter 6: agent loop ---------- */
function buildS6(svg) {
  const r = E('g', null, svg);
  const NODES = [['Model', 'server', 0, 34], ['Your app', 'app / MCP', 290, 34], ['Tool', 'client / hosted', 290, 180], ['New request', 'messages + result', 0, 180]];
  const nodes = NODES.map(([n, s, x, y]) => { const g = E('g', null, r); E('rect', { x, y, width: 190, height: 60, rx: 12, fill: '#fff', stroke: '#CFD5E1' }, g); const hl = E('rect', { x, y, width: 190, height: 60, rx: 12, fill: 'url(#gAccF)', opacity: 0 }, g); const t = T(g, x + 95 + (n === 'Model' ? 12 : 0), y + 26, n, 'lab', { 'text-anchor': 'middle' }); const t2 = T(g, x + 95 + (n === 'Model' ? 12 : 0), y + 50, s, 'tiny', { 'text-anchor': 'middle' }); return { hl, t, t2 }; });
  tower(r, 12, 42, 14, 36, '#123A63', 4);
  const arc = E('path', { d: 'M190 64 C226 2 254 2 290 64', class: 'ln strong', 'marker-end': 'url(#mD)', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
  T(r, 240, 116, 'stop_reason: tool_use', 'tiny', { 'text-anchor': 'middle' });
  E('path', { d: 'M385 94 V178', class: 'ln strong', 'marker-end': 'url(#mD)' }, r); T(r, 377, 152, 'runs it', 'tiny', { 'text-anchor': 'end' });
  E('path', { d: 'M290 210 H192', class: 'ln strong', 'marker-end': 'url(#mD)' }, r); T(r, 240, 266, '+ tool_call + result', 'tiny', { 'text-anchor': 'middle' });
  E('path', { d: 'M95 180 V96', class: 'ln strong', 'marker-end': 'url(#mD)' }, r);
  { const ec = T(r, 103, 146, '', 'tiny'); const e1 = E('tspan', { x: 103 }, ec); e1.textContent = 'example'; const e2 = E('tspan', { x: 103, dy: '1.15em' }, ec); e2.textContent = 'cache hit'; }
  E('circle', { cx: 240, cy: 150, r: 20, class: 'ln faint', 'stroke-dasharray': '3 4' }, r); T(r, 240, 154, 'loop', 'tiny', { 'text-anchor': 'middle' });
  { const tc = T(r, 4, 372, '', 'tiny'); const c1 = E('tspan', { x: 4 }, tc); c1.textContent = 'turn 2 · the whole conversation'; const c2 = E('tspan', { x: 4, dy: '1.15em' }, tc); c2.textContent = 'is sent again'; }
  const CL = [['sys', 8, 36], ['…', 47, 36], ['The', 86, 36], ['cat', 125, 36], ['', 164, 36], ['on', 203, 36], ['the', 242, 36], ['mat', 281, 36], ['call', 320, 52], ['result', 375, 70]];
  const cells = CL.map(([l, x, w], i) => { const isNew = i >= 8; const b = E('rect', { x, y: 284, width: w, height: 26, rx: 6, fill: isNew ? '#fff' : (i === 4 ? 'none' : '#E9EDF5'), stroke: isNew ? '#987237' : 'none' }, r);
    const c = E('rect', { x, y: 284, width: w, height: 26, rx: 6, fill: isNew ? 'url(#gAccF)' : '#D5E2EC', opacity: 0 }, r); const t = l ? T(r, x + w / 2, 301, l, 'tiny', { 'text-anchor': 'middle' }) : null; return { b, c, t, isNew }; });
  const br1 = E('g', null, r); E('path', { d: 'M8 318 V324 H317 V318', class: 'ln' }, br1); T(br1, 4, 346, 'cached prefix · reused', 'tiny');
  const br2 = E('g', null, r); E('path', { d: 'M320 318 V324 H445 V318', class: 'ln' }, br2); T(br2, 478, 346, 'new · prefill these', 'tiny', { 'text-anchor': 'end' });
  const a = anchorRect(r, 56, 26, 56 / 72);
  const trk = makeTrack([
    [0.08, 0.2, cubicPts([190, 64], [226, 2], [254, 2], [290, 64], 18).slice(0, 10)],
    [0.28, 0.42, cubicPts([190, 64], [226, 2], [254, 2], [290, 64], 18).slice(9).concat([[290, 110], [385, 110], [385, 140]])],
    [0.53, 0.66, [[385, 140], [385, 210], [240, 210]]],
    [0.76, 0.84, [[240, 210], [172, 210], [172, 262]]],
    [0.86, 0.94, [[172, 262], [215, 262], [215, 297]]]
  ]);
  const ACT = [[0], [1, 2], [1, 3], [0]];
  return { anchor: a, render(p) {
    arc.style.strokeDashoffset = (1 - seg(p, 0, 0.1)).toFixed(4);
    const hv = [0, 0, 0, 0]; ACT.forEach((ix, k) => { const v = RM ? (Math.min(3, Math.floor(p * 4)) === k ? 1 : 0) : bump(p, k / 4, (k + 1) / 4, 0.035); ix.forEach(i => { hv[i] = Math.max(hv[i], v); }); });
    nodes.forEach((n, i) => { op(n.hl, hv[i]); const w = hv[i] > 0.5; n.t.style.fill = w ? '#fff' : ''; n.t2.style.fill = w ? '#fff' : ''; });
    const nw = seg(p, 0.55, 0.65), hit = seg(p, 0.78, 0.84), pre = seg(p, 0.88, 0.95);
    cells.forEach(c => { if (c.isNew) { op(c.b, nw); if (c.t) op(c.t, nw); op(c.c, pre); if (c.t) c.t.style.fill = pre > 0.5 ? '#fff' : ''; } else op(c.c, hit); });
    op(br1, hit); op(br2, Math.max(nw, pre));
    const sm = sseg(p, 0.86, 0.94), w = lerp(56, 26, sm); a.setAttribute('width', w.toFixed(1)); a.dataset.u = w.toFixed(1); a.dataset.k = (w / 72).toFixed(3);
    const q = trk.at(p); place(a, q.x, q.y);
  } };
}

/* ---------- Bridges ---------- */
function buildB12(svg) {
  const r = E('g', null, svg); const W = [64, 72, 72, 58], LB = ['The', 'cat', '', 'on']; let x = 83; const chips = [];
  const acc = grad(svg, 'acc-b12', 80, 0, 400, 0, '#2b5b84', '#987237');
  const CHIP = [238, 241, 247], ACCM = [43, 91, 132], LW = lumOf(WHITE), LD = lumOf(DARKI);
  W.forEach((w, i) => { const cx = x + w / 2; const trail = E('line', { x1: cx, y1: 186, x2: cx, y2: 214, stroke: acc, 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0 }, r); const g = E('g', null, r);
    let hot = null, t = null;
    if (i !== 2) { E('rect', { x, y: 150, width: w, height: 36, rx: 18, fill: rgb(CHIP) }, g); hot = E('rect', { x, y: 150, width: w, height: 36, rx: 18, fill: 'url(#gAccF)', opacity: 0 }, g);
      t = T(g, cx, 174, '', 'disp', { 'text-anchor': 'middle', 'font-size': 20 }); if (i > 0) { const sp = E('tspan', { 'font-size': 12, opacity: 0.7 }, t); sp.textContent = '␣'; } const ts = E('tspan', null, t); ts.textContent = LB[i]; }
    chips.push({ g, hot, t, trail, cx }); x += w + 16; });
  const a = anchorRect(r, 72, 36, 1);
  return { anchor: a, render(t) {
    const b = RM ? (t < 0.5 ? 0 : 1) : blendOf(t);
    const chipC = mixOK(CHIP, ACCM, b), lc = lumOf(chipC), ink = cr(lc, LW) >= cr(lc, LD) ? '#fff' : '#1D2433';
    chips.forEach((c, i) => { const e = RM ? b : expo(clamp((t - 0.1 - i * 0.05) / 0.7)); const dy = -104 * e; tr(c.g, `translate(0 ${dy.toFixed(2)})`);
      if (c.hot) op(c.hot, b); if (c.t) c.t.style.fill = ink;
      c.trail.setAttribute('y1', (186 + dy).toFixed(1)); op(c.trail, 0.7 * e); if (i === 2) place(a, c.cx, 168 + dy); });
  } };
}
function buildB23(svg) {
  const r = E('g', null, svg); const acc = grad(svg, 'acc-b23', 40, 0, 440, 0, '#4ea5b8', '#e6bf80');
  const ink = [60, 110, 160].map(y => E('line', { x1: 40, y1: y, x2: 440, y2: y, stroke: '#fff', 'stroke-width': 1.25, opacity: 0, 'stroke-dasharray': '2 6' }, r));
  const L = []; for (let i = 0; i < 7; i++) { const x = 60 + i * 60; L.push({ a: E('path', { d: `M${x} 204 V16`, stroke: acc, 'stroke-width': 1.8, 'stroke-linecap': 'round', fill: 'none' }, r), w: E('path', { d: `M${x} 204 V16`, stroke: '#fff', 'stroke-width': 1.25, fill: 'none', opacity: 0 }, r), off: i * 11 }); }
  const a = anchorRect(r, 14, 14, 14 / 12); place(a, 240, 22);
  let off = 0;
  return { anchor: a, timeAnim: true, render(t, time, dt) {
    const s = sstep(clamp(t)); off += (RM ? 0 : 1) * (dt || 0) * 110 * Math.pow(1 - s, 2);
    const dash = lerp(12, 190, s), gap = Math.max(0.01, lerp(26, 0, s));
    L.forEach(l => { const da = `${dash.toFixed(1)} ${gap.toFixed(2)}`; l.a.setAttribute('stroke-dasharray', da); l.w.setAttribute('stroke-dasharray', da); const o = (-(off + l.off)).toFixed(1); l.a.setAttribute('stroke-dashoffset', o); l.w.setAttribute('stroke-dashoffset', o); op(l.a, 1 - s); op(l.w, 0.88 * s); });
    ink.forEach(n => op(n, 0.55 * s));
    const k = lerp(14 / 12, 1, s); a.dataset.k = k.toFixed(3); a.setAttribute('width', lerp(14, 30, s).toFixed(1)); a.setAttribute('height', lerp(14, 30, s).toFixed(1)); a.dataset.u = a.getAttribute('width'); place(a, 240, 22);
  } };
}
function buildB34(svg) {
  const r = E('g', null, svg);
  const fan = E('g', null, r); for (let i = 0; i < 8; i++) E('path', { d: `M290 110 C320 110 320 ${30 + i * 22} 350 ${30 + i * 22} H420`, class: 'ln faint' }, fan);
  const g = E('g', null, r);
  E('rect', { x: 190, y: 80, width: 100, height: 60, rx: 4, class: 'ln' }, g);
  tower(g, 196, 84, 22, 52, '#fff', 5);
  const lab = E('g', null, g); T(lab, 256, 108, 'POLICY', 'mono-i', { 'text-anchor': 'middle', 'font-size': 11 }); T(lab, 256, 122, 'the tower', 'tiny', { 'text-anchor': 'middle', 'font-size': 9 });
  const a = anchorRect(r, 30, 30, 1);
  return { anchor: a, render(t) {
    const e = expo(clamp((t - 0.1) / 0.8)); const s = lerp(1, 3.6, e); const cx = lerp(240, 211, e);
    tr(g, `translate(240 110) scale(${s.toFixed(4)}) translate(${(-cx).toFixed(2)} -110)`); svg.style.setProperty('--sw', (1.25 / s / (svg.__sc || 1)).toFixed(3) + 'px');
    op(lab, 1 - clamp(e * 1.8)); op(fan, 1 - e);
    place(a, 240, lerp(110, 40, e));
  } };
}
function buildB45(svg) {
  const r = E('g', null, svg);
  const wires = E('g', null, r); E('path', { d: 'M20 114 H150 M330 114 H460', stroke: '#9AA3B5', 'stroke-width': 1.25, fill: 'none' }, wires);
  E('rect', { x: 20, y: 98, width: 70, height: 32, rx: 10, fill: '#fff', stroke: '#CFD5E1' }, wires); T(wires, 55, 119, 'prefill', 'lab', { 'text-anchor': 'middle', 'font-size': 13 }).style.fill = '#141824';
  E('rect', { x: 390, y: 98, width: 70, height: 32, rx: 10, fill: '#fff', stroke: '#CFD5E1' }, wires); T(wires, 425, 119, 'decode', 'lab', { 'text-anchor': 'middle', 'font-size': 13 }).style.fill = '#141824';
  const shadow = E('rect', { x: 154, y: 90, width: 172, height: 62, rx: 12, fill: 'rgba(18,58,99,.3)', filter: 'url(#fBlur)' }, r);
  const card = E('rect', { x: 150, y: 80, width: 180, height: 68, rx: 12, fill: '#fff' }, r);
  const outline = E('rect', { x: 150, y: 80, width: 180, height: 68, rx: 12, fill: 'none', 'stroke-width': 1.25 }, r);
  const tg = E('g', null, r); const tw = tower(tg, 210, 20, 60, 180, '#fff', 7); const twl = tw.querySelectorAll('.gl');
  const l1 = T(r, 240, 216, 'THE TOWER · 61 LAYERS', 'tiny', { 'text-anchor': 'middle', 'font-size': 11 });
  const l2 = T(r, 268, 120, 'MODEL', 'disp', { 'text-anchor': 'middle', 'font-size': 17 });
  const a = anchorRect(r, 30, 30, 1);
  const LW = lumOf(WHITE), LD = lumOf([20, 24, 36]);
  return { anchor: a, render(t) {
    const b = RM ? (t < 0.5 ? 0 : 1) : blendOf(t), e = RM ? b : expo(clamp((t - 0.1) / 0.75)), s = lerp(1, 0.31, e);
    tr(tg, `translate(${lerp(0, 164 - 210 * s, e).toFixed(2)} ${lerp(0, 86 - 20 * s, e).toFixed(2)}) scale(${s.toFixed(4)})`);
    const col = rgb(mixOK(WHITE, NAVY, b)), sw = (1.25 / s / (svg.__sc || 1)).toFixed(3) + 'px'; twl.forEach(n => { n.setAttribute('stroke', col); n.style.strokeWidth = sw; });
    const cf = sstep(clamp((b - 0.3) / 0.4)), show = sstep(clamp((b - 0.58) / 0.06)), hide = sstep(clamp((b - 0.36) / 0.06));
    op(card, cf); op(shadow, cf * 0.5); outline.setAttribute('stroke', rgba(mixOK(WHITE, [207, 213, 225], b), cf));
    const lb = lumOf(styleAt(4 + b).bg); l1.style.fill = cr(lb, LW) >= cr(lb, LD) ? '#fff' : '#141824'; op(l1, 1 - hide);
    op(l2, show); l2.style.fill = '#141824'; op(wires, show);
    place(a, lerp(240, 268, e), lerp(110, 136, e)); a.dataset.k = lerp(1, 0.75, show).toFixed(3);
  } };
}
function buildB56(svg) {
  const r = E('g', null, svg);
  E('rect', { x: 20, y: 150, width: 90, height: 36, rx: 10, fill: '#fff', stroke: '#CFD5E1' }, r); T(r, 65, 173, 'stream', 'lab', { 'text-anchor': 'middle', 'font-size': 14 });
  E('rect', { x: 370, y: 34, width: 90, height: 36, rx: 10, fill: '#fff', stroke: '#CFD5E1' }, r); T(r, 415, 57, 'your app', 'lab', { 'text-anchor': 'middle', 'font-size': 14 });
  const d = 'M110 168 C190 168 236 196 250 150 C264 104 204 84 212 124 C220 164 306 156 330 104 C342 78 352 52 368 52';
  const w = E('path', { d, class: 'ln strong', fill: 'none', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1, 'marker-end': 'url(#mD)' }, r);
  const meas = E('path', { d, fill: 'none', stroke: 'none' }, r); let len = 0;
  const a = anchorRect(r, 56, 26, 56 / 72);
  return { anchor: a, render(t) {
    const e = sseg(t, 0.1, 0.85); w.style.strokeDashoffset = (1 - e).toFixed(4); if (!len) len = meas.getTotalLength();
    const q = meas.getPointAtLength(len * e); place(a, q.x, q.y);
  } };
}


/* ---------- Bridges between the remaining scenes: intro -> Training Line, Training Line -> ch1, release -> ch4, ch6 -> summary ---------- */
function sentenceStrip(r, y) {
  const W = [64, 72, 72, 58], LB = ['The', 'cat', '', 'on']; let x = 83, slotCx = 0;
  W.forEach((w, i) => { const cx = x + w / 2;
    if (i === 2) slotCx = cx;
    else { E('rect', { x, y, width: w, height: 36, rx: 18, class: 'chip' }, r); const t = T(r, cx, y + 24, '', 'disp', { 'text-anchor': 'middle', 'font-size': 20 }); if (i > 0) { const sp = E('tspan', { 'font-size': 12, opacity: 0.7 }, t); sp.textContent = '␣'; } const ts = E('tspan', null, t); ts.textContent = LB[i]; }
    x += w + 16; });
  return slotCx;
}
function buildB0T(svg) {
  const r = E('g', null, svg); const acc = grad(svg, 'acc-b0t', 60, 0, 420, 0, '#2b5b84', '#4ea5b8');
  const slotCx = sentenceStrip(r, 24);
  const slot = E('rect', { x: slotCx - 36, y: 24, width: 72, height: 36, rx: 18, class: 'ln dash' }, r);
  const X = [60, 150, 240, 330, 420];
  E('line', { x1: 60, y1: 168, x2: 420, y2: 168, class: 'ln faint' }, r);
  const prog = E('path', { d: 'M60 168 H420', class: 'acc', stroke: acc, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
  const dots = X.map((x, i) => { E('circle', { cx: x, cy: 168, r: 11, class: 'chip' }, r); const hl = E('circle', { cx: x, cy: 168, r: 11, fill: 'url(#gAccF)', opacity: 0 }, r); E('circle', { cx: x, cy: 168, r: 11, class: 'ln' }, r); const t = T(r, x, 172, String(i + 1), 'mono-i', { 'text-anchor': 'middle' }); return { hl, t }; });
  T(r, 240, 206, 'Training Line · Stations 1–5', 'tiny', { 'text-anchor': 'middle' });
  const a = anchorRect(r, 72, 36, 1);
  const trk = makeTrack([[0.1, 0.8, cubicPts([slotCx, 42], [slotCx, 118], [60, 92], [60, 168], 24)]]);
  return { anchor: a, render(t) {
    op(slot, seg(t, 0.12, 0.3)); const pr = sseg(t, 0.6, 0.96); prog.style.strokeDashoffset = (1 - pr).toFixed(4);
    dots.forEach((d, i) => { const v = lin(pr, i / 4 - 0.04, i / 4 + 0.04); op(d.hl, i === 0 ? sseg(t, 0.7, 0.8) : v); d.t.style.fill = (i === 0 ? t > 0.75 : v > 0.5) ? '#fff' : ''; });
    const aw = lerp(72, 40, sseg(t, 0.3, 0.85)); a.setAttribute('width', aw.toFixed(1)); a.setAttribute('height', (aw / 2).toFixed(1)); a.dataset.u = aw.toFixed(1); a.dataset.k = (aw / 72).toFixed(3);
    const q = trk.at(t); place(a, q.x, q.y);
  } };
}
function buildBT1(svg) {
  const r = E('g', null, svg);
  const X = [60, 150, 240, 330, 420], NAMES = ['Corpus', 'Tokenizer', 'Pretrain', 'Post-train', 'Freeze θ*'];
  const line = E('line', { x1: 60, y1: 70, x2: 420, y2: 70, class: 'ln' }, r);
  const nodes = X.map((x, i) => { const g = E('g', null, r); E('circle', { cx: x, cy: 70, r: 16, class: 'chip' }, g); E('circle', { cx: x, cy: 70, r: 16, class: 'ln strong' }, g); T(g, x, 76, String(i + 1), 'mono-i', { 'text-anchor': 'middle' }); const lab = T(g, x, 108, NAMES[i], 'tiny', { 'text-anchor': 'middle' }); return { g, lab }; });
  const a = anchorRect(r, 44, 22, 44 / 72);
  const trk = makeTrack([[0.06, 0.55, cubicPts([420, 70], [392, 6], [88, 6], [60, 70], 24)]]);
  return { anchor: a, render(t) {
    const e = RM ? (t < 0.5 ? 0 : 1) : expo(clamp((t - 0.55) / 0.4)), s = lerp(1, 3, e);
    tr(nodes[0].g, `translate(${(lerp(60, 240, e) - 60 * s).toFixed(2)} ${(lerp(70, 118, e) - 70 * s).toFixed(2)}) scale(${s.toFixed(4)})`);
    svg.style.setProperty('--sw', (1.25 / s / (svg.__sc || 1)).toFixed(3) + 'px');
    nodes.forEach((n, i) => { if (i) op(n.g, 1 - e); }); op(nodes[0].lab, 1 - clamp(e * 3)); op(line, 1 - e);
    const q = trk.at(t); const x = lerp(q.x, 240, e), y = lerp(q.y, 118, e);
    const aw = lerp(44, 60, e); a.setAttribute('width', aw.toFixed(1)); a.setAttribute('height', (aw / 2).toFixed(1)); a.dataset.u = aw.toFixed(1); a.dataset.k = (aw / 72).toFixed(3);
    place(a, x, y);
  } };
}
function buildBR4(svg) {
  const r = E('g', null, svg);
  const box = E('g', null, r); E('rect', { x: 36, y: 76, width: 96, height: 76, rx: 10, class: 'ln strong' }, box); E('rect', { x: 36, y: 76, width: 96, height: 76, rx: 10, fill: 'rgba(255,255,255,.07)' }, box);
  T(box, 84, 124, 'θ*', 'disp', { 'text-anchor': 'middle', 'font-size': 38 }); T(box, 84, 142, 'frozen', 'tiny', { 'text-anchor': 'middle' });
  const arrow = E('path', { d: 'M140 114 H262', class: 'ln strong', 'marker-end': 'url(#mD)', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, r);
  const tg = E('g', null, r); tower(tg, 300, 14, 64, 190, '#fff', 7);
  const lab = T(r, 338, 216, 'THE TOWER', 'tiny', { 'text-anchor': 'middle' });
  const a = anchorRect(r, 64, 32, 64 / 72);
  const trk = makeTrack([[0.12, 0.78, [[84, 114], [196, 114], [292, 191], [338, 191]]]]);
  return { anchor: a, render(t) {
    arrow.style.strokeDashoffset = (1 - seg(t, 0.1, 0.5)).toFixed(4);
    const tw = seg(t, 0.2, 0.55); op(tg, tw); op(lab, tw); op(box, 1 - 0.6 * sseg(t, 0.5, 0.9));
    const aw = lerp(64, 36, sseg(t, 0.2, 0.8)); a.setAttribute('width', aw.toFixed(1)); a.setAttribute('height', (aw / 2).toFixed(1)); a.dataset.u = aw.toFixed(1); a.dataset.k = (aw / 72).toFixed(3);
    const q = trk.at(t); place(a, q.x, q.y);
  } };
}
function buildB67(svg) {
  const r = E('g', null, svg);
  const WS = [56, 56, 72, 48, 56, 62], LB = ['The', 'cat', '', 'on', 'the', 'mat'], GAP = 12;
  let x = 240 - (WS.reduce((s, w) => s + w, 0) + GAP * 5) / 2, slotCx = 0; const chips = [];
  WS.forEach((w, i) => { const cx = x + w / 2; const g = E('g', null, r);
    if (i === 2) { slotCx = cx; E('rect', { x, y: 92, width: w, height: 36, rx: 18, class: 'ln dash' }, g); chips.push(null); }
    else { E('rect', { x, y: 92, width: w, height: 36, rx: 18, class: 'chip' }, g); const hot = E('rect', { x, y: 92, width: w, height: 36, rx: 18, fill: '#e5672f', opacity: 0 }, g);
      const t = T(g, cx, 116, '', 'disp', { 'text-anchor': 'middle', 'font-size': 20 }); if (i > 0) { const sp = E('tspan', { 'font-size': 12, opacity: 0.7 }, t); sp.textContent = '␣'; } const ts = E('tspan', null, t); ts.textContent = LB[i]; chips.push({ g, hot, t, fresh: i >= 4 }); }
    x += w + GAP; });
  T(r, 240, 176, 'The cat sat on the mat', 'tiny', { 'text-anchor': 'middle' });
  const a = anchorRect(r, 72, 36, 1);
  const trk = makeTrack([[0.05, 0.6, cubicPts([24, 196], [130, 196], [slotCx - 110, 110], [slotCx, 110], 24)]]);
  return { anchor: a, render(t) {
    const e = [4, 5].map(i => RM ? (t < 0.5 ? 0 : 1) : seg(t, 0.62 + (i - 4) * 0.14, 0.8 + (i - 4) * 0.14));
    chips.forEach((c, i) => { if (!c || !c.fresh) return; const k = i - 4, ek = e[k], nxt = k === 0 ? e[1] : 0; tr(c.g, `translate(0 ${(-34 * (1 - ek)).toFixed(2)})`); op(c.g, ek); const h = ek * (1 - nxt); op(c.hot, h); c.t.style.fill = h > 0.5 ? '#141c27' : ''; });
    const q = trk.at(t); place(a, q.x, q.y);
  } };
}

/* ---------- Dedicated TR-6: Eval & Release Gate 2D blueprint ---------- */
function buildTR6(svg) {
  const acc = grad(svg, 'acc-tr6', 40, 0, 440, 0, '#4ea5b8', '#e6bf80');
  const r = E('g', null, svg);
  for (const y of [44, 150, 256, 336]) E('line', { x1: 0, y1: y, x2: 480, y2: y, class: 'ln cons' }, r);
  E('rect', { x: 166, y: 344, width: 308, height: 50, class: 'ln' }, r);
  E('line', { x1: 166, y1: 372, x2: 474, y2: 372, class: 'ln faint' }, r);
  T(r, 466, 364, 'TR-6 · EVAL & RELEASE GATE', 'tiny', { 'text-anchor': 'end' });
  T(r, 466, 388, 'V4-PRO · THINK MAX REPORTS', 'tiny', { 'text-anchor': 'end' });
  E('rect', { x: 6, y: 146, width: 120, height: 64, rx: 6, class: 'ln' }, r);
  T(r, 66, 170, 'CANDIDATE', 'mono-i', { 'text-anchor': 'middle', 'font-size': 11 });
  T(r, 66, 197, 'θ (OPD)', 'tiny', { 'text-anchor': 'middle' });
  const EVALS = [
    ['SWE-bench Verified', '80.6%', 72],
    ['MRCR 1M (MMR)', '83.5%', 156],
    ['Red-team safety', 'No cited result', 240]
  ];
  EVALS.forEach(([nm, sc, y]) => {
    E('path', { d: `M126 178 C140 178 136 ${y + 27} 150 ${y + 27}`, class: 'ln' }, r);
    E('rect', { x: 152, y, width: 184, height: 54, rx: 5, class: 'ln', fill: 'rgba(255,255,255,.04)' }, r);
    T(r, 160, y + 21, nm, 'mono-i', { 'font-size': 11 });
    T(r, 160, y + 45, sc, 'tiny');
    E('path', { d: `M336 ${y + 27} C346 ${y + 27} 340 178 350 178`, class: 'acc', stroke: acc }, r);
  });
  E('rect', { x: 352, y: 118, width: 122, height: 120, rx: 6, class: 'ln', fill: 'rgba(59,168,116,.18)' }, r);
  { const so = T(r, 413, 144, '', 'mono-i', { 'text-anchor': 'middle', 'font-size': 11 });
    [['SIGN-OFF', 'mono-i'], ['freeze θ*', 'tiny'], ['(FP4+8)', 'tiny'], ['→ serving', 'tiny'], ['tier', 'tiny']].forEach(([w, c], k) => { const ts = E('tspan', { x: 413, class: c }, so); if (k) ts.setAttribute('dy', '1.15em'); ts.textContent = w; }); }
  E('path', { d: 'M243 294 V320 H226', class: 'ln dash' }, r);
  E('rect', { x: 6, y: 302, width: 220, height: 36, rx: 5, class: 'ln dash' }, r);
  T(r, 116, 326, 'FAIL → QUARANTINE', 'tiny', { 'text-anchor': 'middle' });
  const a = anchorRect(r, 24, 24, 1);
  place(a, 352, 178);
  return { anchor: a, render() {} };
}
const SL = { bg: hex('#ECEAE3'), gl: [28, 36, 64, 0.1], gd: [28, 36, 64, 0.2], R: 1.5, dots: 1, maj: 0, th: [1, 0, 0] };
const SD = { bg: hex('#101720'), gl: [255, 255, 255, 0.055], gd: [255, 255, 255, 0], R: 18, dots: 0, maj: 0, th: [0, 1, 0] };
const SB = { bg: hex('#1b3043'), gl: [255, 255, 255, 0.1], gd: [255, 255, 255, 0], R: 18, dots: 0, maj: 1, th: [0, 0, 1] };
const ST = [SL, SL, SD, SB, SB, SL, SL];
function styleAt(c) {
  const k = Math.floor(c), f = RM ? Math.round(c - k) : c - k; const A = ST[Math.min(6, k)], B = ST[Math.min(6, k + 1)];
  const tint = A === B ? 0 : 0.05, mixA = (x, y) => mixOK(x.slice(0, 3), y.slice(0, 3), f).concat([lerp(x[3], y[3], f)]);
  return { bg: mixOK(A.bg, B.bg, f, tint), gl: mixA(A.gl, B.gl), gd: mixA(A.gd, B.gd), R: lerp(A.R, B.R, f), dots: lerp(A.dots, B.dots, f), maj: lerp(A.maj, B.maj, f), th: mixC(A.th, B.th, f) };
}

function ensureDefs(targetDoc = document) {
  let holder = targetDoc.getElementById('journeyDefs');
  if (!holder) {
    holder = targetDoc.createElementNS(NS, 'svg');
    holder.id = 'journeyDefs';
    holder.setAttribute('width', '0');
    holder.setAttribute('height', '0');
    holder.style.position = 'absolute';
    holder.setAttribute('aria-hidden', 'true');
    holder.setAttribute('focusable', 'false');
    targetDoc.body.prepend(holder);
  }
  if (!holder.querySelector('defs')) {
    holder.innerHTML = '<defs>' + window.JourneyDrawings.defs.replace(/^<defs>|<\/defs>$/g, '') + '</defs>';
  }
  return holder;
}

window.JourneyDrawings = Object.freeze({
  ensureDefs,
  setReducedMotion,
  SKINS: Object.freeze({ light: SL, dark: SD, blueprint: SB }),
  styleAt,
  lumOf,
  mixOK,
  routerCenter: localRouterCenter,
  chapters: { ch1: buildS1, ch2: buildS2, ch3: buildS3, ch4: buildS4, ch5: buildS5, ch6: buildS6 },
  bridges: { b0t: buildB0T, bt1: buildBT1, b12: buildB12, b23: buildB23, b34: buildB34, br4: buildBR4, b45: buildB45, b56: buildB56, b67: buildB67 },
  releaseGate: buildTR6,
  stops: [{"i":0,"ch":0,"p":0.155,"skin":"light","ids":["TR-1"]},{"i":1,"ch":0,"p":0.405,"skin":"light","ids":["TR-1"]},{"i":2,"ch":0,"p":0.655,"skin":"light","ids":["TR-2"]},{"i":3,"ch":0,"p":0.905,"skin":"light","ids":["TR-2"]},{"i":4,"ch":1,"p":0.155,"skin":"keynote","ids":["TR-3"]},{"i":5,"ch":1,"p":0.405,"skin":"keynote","ids":["MD-1","MD-2i","MD-4"]},{"i":6,"ch":1,"p":0.655,"skin":"keynote","ids":["TR-7"]},{"i":7,"ch":1,"p":0.905,"skin":"keynote","ids":["TR-4"]},{"i":8,"ch":2,"p":0.155,"skin":"blueprint","ids":["TR-5"]},{"i":9,"ch":2,"p":0.405,"skin":"blueprint","ids":["TR-5"]},{"i":10,"ch":2,"p":0.655,"skin":"blueprint","ids":["TR-5"]},{"i":11,"ch":2,"p":0.905,"skin":"blueprint","ids":["TR-5"]},{"i":12,"ch":3,"p":0.07,"skin":"blueprint","ids":["MD-1"]},{"i":13,"ch":3,"p":0.2,"skin":"blueprint","ids":["MD-2a","MD-2d"]},{"i":14,"ch":3,"p":0.29,"skin":"blueprint","ids":["MD-2b","MD-2c"]},{"i":15,"ch":3,"p":0.42,"skin":"blueprint","ids":["MD-2e","MD-2f"]},{"i":16,"ch":3,"p":0.54,"skin":"blueprint","ids":["MD-2g","MD-2h"]},{"i":17,"ch":3,"p":0.62,"skin":"blueprint","ids":["MD-2i"]},{"i":18,"ch":3,"p":0.72,"skin":"blueprint","ids":["MD-3","MD-4"]},{"i":19,"ch":3,"p":0.85,"skin":"blueprint","ids":["MD-4"]},{"i":20,"ch":3,"p":0.97,"skin":"blueprint","ids":["MD-2d"]},{"i":21,"ch":4,"p":0.124,"skin":"light","ids":["IN-1","IN-2","IN-3","IN-4"]},{"i":22,"ch":4,"p":0.324,"skin":"light","ids":["IN-5","IN-12"]},{"i":23,"ch":4,"p":0.524,"skin":"light","ids":["IN-6"]},{"i":24,"ch":4,"p":0.724,"skin":"light","ids":["IN-7"]},{"i":25,"ch":4,"p":0.924,"skin":"light","ids":["IN-8","IN-9","IN-10"]},{"i":26,"ch":5,"p":0.155,"skin":"light","ids":["IN-8","IN-11"]},{"i":27,"ch":5,"p":0.405,"skin":"light","ids":["IN-11"]},{"i":28,"ch":5,"p":0.655,"skin":"light","ids":["IN-11","IN-6"]},{"i":29,"ch":5,"p":0.905,"skin":"light","ids":["IN-6","IN-12"]}],
  stations: [{"step":"1.1","g":0.24,"maxG":0.98},{"step":"2.1","g":1.28,"maxG":1.98},{"step":"3.2","g":2.42,"maxG":2.98},{"step":"4.2","g":3.48,"maxG":3.98},{"step":"5.3","g":4.88,"maxG":5}],
  bridgeInfo: {"b0t":{"caption":"The weights are trained before any prompt arrives.","skin":"skin-light","viewBox":"0 0 480 220"},"bt1":{"caption":"Now the line, one station at a time.","skin":"skin-light","viewBox":"0 0 480 220"},"b12":{"caption":"As an ID, “ sat” joins the batches that train the model.","skin":null,"viewBox":"0 0 480 220"},"b23":{"caption":"Pretraining is done; post-training teaches it to answer well.","skin":null,"viewBox":"0 0 480 220"},"b34":{"caption":"Post-training is done; the weights go to the release gate.","skin":null,"viewBox":"0 0 480 220"},"br4":{"caption":"The frozen weights are the tower.","skin":"skin-bp","viewBox":"0 0 480 220"},"b45":{"caption":"Now a real request: the frozen tower goes to work behind an API.","skin":null,"viewBox":"0 0 480 220"},"b56":{"caption":"The reply asks for a tool, so the loop runs out to your app.","skin":"skin-light","viewBox":"0 0 480 220"},"b67":{"caption":"From training text to the answer on your screen.","skin":"skin-light","viewBox":"0 0 480 220"}},
  chapterSvgs: {"ch1":{"viewBox":"0 0 480 400","par":"xMidYMid meet"},"ch2":{"viewBox":"0 0 480 400","par":"xMidYMid meet"},"ch3":{"viewBox":"0 0 480 400","par":"xMidYMid meet"},"ch4":{"viewBox":"0 0 600 1400","par":"xMidYMid meet"},"ch5":{"viewBox":"0 0 480 400","par":"xMidYMid meet"},"ch6":{"viewBox":"0 0 480 400","par":"xMidYMid meet"}},
  defs: "<defs>\n    <linearGradient id=\"gAccF\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#2b5b84\"/><stop offset=\"1\" stop-color=\"#4ea5b8\"/></linearGradient>\n    <linearGradient id=\"gCuF\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#E5672F\"/><stop offset=\"1\" stop-color=\"#F2A65A\"/></linearGradient>\n    <marker id=\"mW\" viewBox=\"0 0 8 8\" refX=\"7\" refY=\"4\" markerWidth=\"8\" markerHeight=\"8\" markerUnits=\"userSpaceOnUse\" orient=\"auto-start-reverse\"><path d=\"M0 0 L8 4 L0 8 z\" fill=\"#FFFFFF\"/></marker>\n    <marker id=\"mD\" viewBox=\"0 0 8 8\" refX=\"7\" refY=\"4\" markerWidth=\"8\" markerHeight=\"8\" markerUnits=\"userSpaceOnUse\" orient=\"auto-start-reverse\"><path d=\"M0 0 L8 4 L0 8 z\" fill=\"#7D8597\"/></marker>\n    <filter id=\"fBlur\" x=\"-30%\" y=\"-30%\" width=\"160%\" height=\"160%\"><feGaussianBlur stdDeviation=\"9\"/></filter>\n  </defs>"
});
})();
