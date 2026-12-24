// Every object on the page is a cloud of points. Each builder returns
// {pos: xyz+tone, nrm: normal+weight, hx, hy, gap, ...how it should behave}.
// Model units: +x right, +y up, +z towards the visitor.

const TAU = Math.PI * 2;
const sheetOf = (w, h) => { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const frac = v => v - Math.floor(v);
const rnd = i => frac(Math.sin(i * 12.9898) * 43758.5453);
// Evenly spread pairs (R2 sequence): far fewer clumps than Math.random.
const r2 = i => [frac(.5 + i * .7548776662), frac(.5 + i * .5698402910)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

let order = null;                      // one fixed shuffle, so drawing fewer points thins evenly
function shuffle(n) {
  if (order && order.length === n) return order;
  order = new Uint32Array(n); for (let i = 0; i < n; i++) order[i] = i;
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd(i + .37) * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
  return order;
}

// list of [x,y,z,tone,nx,ny,nz,weight] -> typed arrays of exactly n points.
// Points are matched left-to-right between shapes, so a change flows instead of tangling.
function pack(list, n, meta) {
  const pos = new Float32Array(n * 4), nrm = new Float32Array(n * 4), ord = shuffle(n);
  if (list.length > n) { const step = list.length / n; list = Array.from({ length: n }, (_, i) => list[Math.floor(i * step)]); }
  const real = list.length, span = (meta.hx || 1) * .3;
  list = list.map((p, i) => [p[0] + (rnd(i + 3.1) - .5) * span, p]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  for (let i = 0; i < n; i++) {
    const k = ord[i] * 4, p = list[Math.floor(i * real / n)], extra = real < n && i > 0 && Math.floor((i - 1) * real / n) === Math.floor(i * real / n);
    pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2]; pos[k + 3] = p[3];
    nrm[k] = p[4]; nrm[k + 1] = p[5]; nrm[k + 2] = p[6]; nrm[k + 3] = extra ? 0 : p[7];
  }
  return Object.assign({ pos, nrm, hx: 1, hy: 1, gap: .01, lit: 1, cull: 1, wave: 0, yaw: 0, pitch: 0, follow: .35, spin: 0, k: 46 }, meta);
}

// Share n points between surface patches by area, then place them evenly.
function surfaces(patches, n, meta) {
  const total = patches.reduce((s, p) => s + p.area * (p.dense || 1), 0), out = [];
  let seed = 1;
  for (const p of patches) {
    const want = Math.round(n * p.area * (p.dense || 1) / total); let made = 0, tries = 0;
    while (made < want && tries < want * 14) { const [u, v] = r2(seed++); tries++; const q = p.at(u, v); if (q) { out.push(q); made++; } }
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + .91) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return pack(out, n, { gap: Math.sqrt(total / n), ...meta });
}

const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
const box = poly => { const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
const areaOf = poly => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

const flat = (poly, z, nz, tone = 0, w = 1) => { const [a, b, c, d] = box(poly); return { area: areaOf(poly), at(u, v) { const x = a + (c - a) * u, y = b + (d - b) * v; if (!inside(poly, x, y)) return null; const zz = typeof z === 'function' ? z(x, y) : z; const t = typeof tone === 'function' ? tone(x, y) : tone; return [x, y, zz, t, 0, 0, nz, typeof w === 'function' ? w(x, y) : w]; } }; };
const quad = (o, a, b, tone = 0, w = 1) => { const c = cross(a, b), n = unit(c); return { area: len(c), at(u, v) { return [o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + a[2] * u + b[2] * v, typeof tone === 'function' ? tone(u, v) : tone, ...n, typeof w === 'function' ? w(u, v) : w]; } }; };
const tube = (r, z0, z1, { tone = 0, w = 1, from = 0, to = TAU, r1 = r, dense = 1 } = {}) => ({ dense, area: (to - from) * (r + r1) / 2 * Math.abs(z1 - z0), at(u, v) { const a = from + (to - from) * u, q = r + (r1 - r) * v; const n = unit([Math.cos(a), Math.sin(a), (r - r1) / (z1 - z0)]); return [Math.cos(a) * q, Math.sin(a) * q, z0 + (z1 - z0) * v, tone, ...n, typeof w === 'function' ? w(a, v) : w]; } });
const disc = (r0, r1, z, nz, { tone = 0, w = 1, dense = 1 } = {}) => ({ dense, area: Math.PI * (r1 * r1 - r0 * r0), at(u, v) { const a = u * TAU, q = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * v); return [Math.cos(a) * q, Math.sin(a) * q, z, typeof tone === 'function' ? tone(a, q) : tone, 0, 0, nz, typeof w === 'function' ? w(a, q) : w]; } });
const place = (p, f, nf = f) => ({ ...p, at(u, v) { const q = p.at(u, v); if (!q) return null; const a = f([q[0], q[1], q[2]]), b = nf([q[4], q[5], q[6]]); return [...a, q[3], ...b, q[7]]; } });

/* ---------- from a drawing: red = first ink, blue = second ink ---------- */
function drawing(n, w, h, draw, { depth = .3, puff = 22, hx = w / h, hy = 1, ...meta } = {}) {
  const cv = sheetOf(w, h);
  const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); draw(c, w, h);
  const px = c.getImageData(0, 0, w, h).data, N = w * h, m = new Float32Array(N);
  for (let i = 0; i < N; i++) m[i] = Math.max(px[i * 4], px[i * 4 + 2]) / 255;
  const soft = blur(m, w, h, puff), z = soft.map((v, i) => m[i] > .3 ? Math.sqrt(Math.max(0, (v - .3) / .7)) : 0), zz = blur(z, w, h, Math.max(2, puff >> 2));
  let ink = 0; for (let i = 0; i < N; i++) ink += m[i] > .5 ? 1 : 0;
  const step = Math.sqrt(ink / n / .866) * 1.006, list = [];
  let row = 0;
  for (let y = 1; y < h - 1; y += step * .866, row++) for (let x = (row % 2) * step / 2 + 1; x < w - 1; x += step) {
    const i = (y | 0) * w + (x | 0); if (m[i] < .5) continue;
    const nx = (zz[i - 1] - zz[i + 1]) * 34, ny = (zz[i + w] - zz[i - w]) * 34, q = unit([nx, -ny * -1, 1]);
    list.push([(x / w * 2 - 1) * hx, (1 - y / h * 2) * hy, zz[i] * depth, px[i * 4 + 2] > px[i * 4] ? 1 : 0, ...q, 1]);
  }
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + .5) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return pack(list, n, { hx, hy, gap: step / w * 2 * hx, cull: 0, ...meta });
}
function blur(a, w, h, r) {
  let s = Float32Array.from(a), d = new Float32Array(a.length);
  for (let k = 0; k < 2; k++) for (const [n1, n2, s1, s2] of [[h, w, w, 1], [w, h, 1, w]]) {
    for (let i = 0; i < n1; i++) { let acc = 0; const at = j => s[i * s1 + (j < 0 ? 0 : j >= n2 ? n2 - 1 : j) * s2]; for (let j = -r; j <= r; j++) acc += at(j); for (let j = 0; j < n2; j++) { d[i * s1 + j * s2] = acc / (2 * r + 1); acc += at(j + r + 1) - at(j - r); } }
    [s, d] = [d, s];
  }
  return s;
}
const A = '#f00', B = '#00f';

/* ---------- the portrait: a two-ink halftone with depth ---------- */
export function portrait(n, img) {
  const w = img.naturalWidth, h = img.naturalHeight, cv = sheetOf(w, h);
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const px = c.getImageData(0, 0, w, h).data; let ink = 0; for (let i = 0; i < w * h; i++) ink += px[i * 4 + 1] > 110 ? 1 : 0;
  const step = Math.sqrt(ink / n / .866) * 1.01, list = [], ang = .26, ca = Math.cos(ang), sa = Math.sin(ang), R = Math.hypot(w, h) / 2;
  for (let v = -R; v < R; v += step * .866) { const odd = Math.round((v + R) / (step * .866)) % 2; for (let u = -R + odd * step / 2; u < R; u += step) {
    const x = w / 2 + u * ca - v * sa, y = h / 2 + u * sa + v * ca; if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
    const i = ((y | 0) * w + (x | 0)) * 4; if (px[i + 1] < 110) continue;
    const l = px[i] / 255, fade = Math.min(1, (h - y) / (h * .16), x / (w * .05)), light = l > .5;
    const s = light ? .3 + Math.pow((l - .5) * 2, .8) * .95 : .3 + Math.pow((.5 - l) * 2, .75) * .98;
    list.push([(x / w * 2 - 1) * w / h, 1 - y / h * 2, (px[i + 2] / 255 - .45) * .62, light ? 0 : 1, 0, 0, 1, s * Math.max(0, fade)]);
  } }
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + .5) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return pack(list, n, { hx: w / h, hy: 1, gap: step / h * 2, lit: 0, cull: 0, follow: .42, k: 62 });
}

/* ---------- Sportworks: a club shirt with an empty space for a sponsor ---------- */
export const shirt = (n, brand = '') => drawing(n, 420, 400, (c, w, h) => {
  c.fillStyle = A; c.beginPath();
  c.moveTo(150, 34); c.quadraticCurveTo(210, 84, 270, 34); c.lineTo(318, 52); c.lineTo(404, 140); c.lineTo(346, 194); c.lineTo(312, 162);
  c.lineTo(316, 366); c.quadraticCurveTo(210, 384, 104, 366); c.lineTo(108, 162); c.lineTo(74, 194); c.lineTo(16, 140); c.lineTo(102, 52); c.closePath(); c.fill();
  c.lineWidth = 11; c.strokeStyle = B; c.beginPath(); c.moveTo(150, 34); c.quadraticCurveTo(210, 84, 270, 34); c.stroke();
  c.beginPath(); c.moveTo(27, 129); c.lineTo(84, 184); c.moveTo(393, 129); c.lineTo(336, 184); c.stroke();
  c.fillStyle = '#000'; c.fillRect(128, 176, 164, 66); 
  if (brand) { c.font = '900 50px "Anybody"'; c.textAlign = 'center'; c.textBaseline = 'middle'; const m = c.measureText(brand).width; c.save(); c.translate(210, 212); c.scale(Math.min(1.25, 156 / m), 1.12); c.fillStyle = B; c.fillText(brand, 0, 0); c.restore(); }
  else { c.fillStyle = B; c.fillRect(134, 182, 152, 54); }
  c.fillStyle = B; c.beginPath(); c.arc(264, 128, 13, 0, TAU); c.fill();
}, { depth: .42, puff: 30, wave: 1, yaw: -.3, follow: .6 });

/* ---------- LotIQ: a car in a parking bay ---------- */
export function car(n) {
  const body = [[-1.5, -.34], [-1.52, -.02], [-1.42, .13], [-.98, .2], [.5, .2], [1.18, .1], [1.46, -.03], [1.52, -.34]];
  const cab = [[-1.12, .19], [-.76, .56], [.08, .58], [.66, .19]], glass = [[-.95, .235], [-.7, .5], [-.36, .515], [-.36, .235]], glass2 = [[-.28, .235], [-.28, .515], [.05, .51], [.5, .235]];
  const wheels = [[-.93, -.34], [.94, -.34]], W = .62, side = y => W - .16 * Math.max(0, (y - .19) / .39);
  const arch = (x, y) => wheels.some(([a, b]) => Math.hypot(x - a, y - b) < .335), p = [];
  for (const s of [-1, 1]) {
    p.push({ area: areaOf(body) * .86, at(u, v) { const q = flat(body, s * W, s).at(u, v); if (!q || arch(q[0], q[1])) return null; if (Math.abs(q[0] - .02) < .012 && q[1] > -.24 || Math.abs(q[1] - .1) < .008 && q[0] < .4 && q[0] > -.98) q[7] = 0; return q; } });
    p.push({ area: areaOf(cab), at(u, v) { const q = flat(cab, 0, s).at(u, v); if (!q) return null; q[2] = s * side(q[1]); q[5] = .38; if (inside(glass, q[0], q[1]) || inside(glass2, q[0], q[1])) q[3] = 1; return q; } });
    for (const [a, b] of wheels) {
      p.push(place(disc(.13, .3, s * (W + .02), s, { w: 1.15, dense: 1.3 }), q => [q[0] + a, q[1] + b, q[2]], q => q));
      p.push(place(disc(0, .15, s * (W + .035), s, { tone: 1, w: (t, r) => r < .04 || Math.abs(frac(t / TAU * 5) - .5) < .27 ? 1.1 : 0 }), q => [q[0] + a, q[1] + b, q[2]], q => q));
      p.push(place(tube(.3, s * (W - .22), s * (W + .02)), q => [q[0] + a, q[1] + b, q[2]], q => q));
    }
  }
  const strip = (poly, a, b, tone, w0, dense = 1) => { for (let i = a; i < b; i++) { const [x0, y0] = poly[i], [x1, y1] = poly[i + 1], z0 = w0(y0), z1 = w0(y1), n = unit([-(y1 - y0), x1 - x0, 0]); p.push({ dense, area: Math.hypot(x1 - x0, y1 - y0) * (z0 + z1), at(u, v) { const z = (z0 + (z1 - z0) * u) * (v * 2 - 1); const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u; const t = tone(i, u, v, x, y, z); return t < 0 ? [x, y, z, 0, ...n, 0] : [x, y, z, t, ...n, 1]; } }); } };
  const lamp = (y, z) => y > -.16 && y < .02 && Math.abs(z) > .34;
  const plate = (y, z) => y > -.27 && y < -.17 && Math.abs(z) < .2;
  strip(body, 0, 7, (i, u, v, x, y, z) => (i === 0 || i === 6) && (lamp(y, z) || plate(y, z)) ? 1 : 0, () => W);
  strip(cab, 0, 3, (i, u, v) => i !== 1 && Math.abs(v - .5) < .42 && u > .1 && u < .92 ? 1 : 0, side);
  // painted bay
  const line = (x0, z0, x1, z1, t = .05) => p.push({ dense: 1.2, area: Math.hypot(x1 - x0, z1 - z0) * t * 2, at(u, v) { const l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l, o = (v - .5) * t * 2; return [x0 + (x1 - x0) * u + nx * o, -.65, z0 + (z1 - z0) * u + nz * o, 1, 0, 1, 0, 1]; } });
  line(-1.9, -1, 1.9, -1); line(-1.9, 1, 1.9, 1); line(-1.9, -1, -1.9, 1);
  return surfaces(p, n, { hx: 1.75, hy: 1.02, yaw: -.62, pitch: .3, follow: .7, k: 40 });
}

/* ---------- Propel: an answer sheet, ticked ---------- */
export function sheet(n) {
  const w = 300, h = 400, hx = .75, cv = sheetOf(w, h); const c = cv.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#400'; c.fillRect(0, 0, w, h);                       // paper: small dots
  c.fillStyle = A; const lines = [[44, .8], [66, .62], [120, .86], [142, .8], [164, .44], [226, .84], [248, .7], [302, .86], [324, .74], [346, .52]];
  for (const [y, l] of lines) for (let x = 30, i = 0; x < 30 + l * 200; i++) { const t = 12 + rnd(i * 7 + y) * 30; c.fillRect(x, y, t, 9); x += t + 8; }
  c.strokeStyle = B; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round';
  for (const [x, y, s] of [[244, 56, 1], [244, 142, 1], [244, 240, 1]]) { c.beginPath(); c.moveTo(x - 17 * s, y); c.lineTo(x - 4 * s, y + 15 * s); c.lineTo(x + 24 * s, y - 24 * s); c.stroke(); }
  c.beginPath(); c.lineWidth = 11; c.moveTo(230, 312); c.lineTo(262, 346); c.moveTo(262, 312); c.lineTo(230, 346); c.stroke();
  const px = c.getImageData(0, 0, w, h).data;
  const bend = (x, y) => .2 * Math.sin((x / hx) * 1.5 + .4) - .1 * y * y, area = hx * 2 * 2;
  return surfaces([{ area, at(u, v) { const i = ((v * h | 0) * w + (u * w | 0)) * 4, x = (u * 2 - 1) * hx, y = 1 - v * 2, b = px[i + 2] > 120, a = px[i] > 160; const e = .01, nx = -(bend(x + e, y) - bend(x - e, y)) / (2 * e), ny = -(bend(x, y + e) - bend(x, y - e)) / (2 * e); return [x, y, bend(x, y) + (b ? .07 : 0), b ? 1 : 0, ...unit([nx, ny, 1]), b ? 1.5 : a ? 1.15 : .42]; } }], n, { hx: .95, hy: 1.08, cull: 0, lit: .6, wave: .6, yaw: .42, pitch: -.08, follow: .75 });
}

/* ---------- Rubric: a pencil finishing a line of handwriting ---------- */
export function pencil(n) {
  const p = [], R = .17, hex = a => R * Math.cos(Math.PI / 6) / Math.cos(((a % (TAU / 6)) + TAU / 6) % (TAU / 6) - Math.PI / 6);
  const T = q => { const [x, y, z] = q, a = .72, c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, y * .98 + z * 0, -x * s + z * c]; }; // lean
  const lean = (q, move) => { // pencil axis z -> up-right on screen
    const [x, y, z] = q, ax = [.6, .74, .3], u = unit(ax), side = unit(cross(u, [0, 0, 1])), up = cross(side, u);
    const o = move ? [-.28, -.42, .12] : [0, 0, 0]; return [o[0] + side[0] * x + up[0] * y + u[0] * z, o[1] + side[1] * x + up[1] * y + u[1] * z, o[2] + side[2] * x + up[2] * y + u[2] * z];
  };
  const P = q => lean(q, true), Nn = q => lean(q, false);
  const barrel = { area: TAU * R * 1.15, dense: 1.2, at(u, v) { const a = u * TAU, r = hex(a), f = (Math.floor(a / (TAU / 6)) + .5) * TAU / 6; const e = frac(a / (TAU / 6)); return [Math.cos(a) * r, Math.sin(a) * r, .38 + v * 1.12, 0, Math.cos(f), Math.sin(f), 0, e < .035 || e > .965 ? 0 : 1]; } };
  p.push(place(barrel, P, Nn));
  p.push(place(tube(.035, .07, .38, { r1: R * .93, w: .55 }), P, Nn)); p.push(place(tube(.002, 0, .085, { r1: .042, dense: 6, w: 1.2 }), P, Nn));
  p.push(place(tube(R * .96, 1.5, 1.63, { w: (a, v) => frac(v * 3) < .3 ? 0 : 1 }), P, Nn)); p.push(place(tube(R * .92, 1.63, 1.82, { tone: 1, dense: 1.4 }), P, Nn)); p.push(place(disc(0, R * .92, 1.82, 1, { tone: 1, dense: 1.4 }), P, Nn));
  // handwriting: loops that run up to the pencil tip, then a red underline
  // loops of uneven height, like joined-up letters
  const pen = (x0, y0, w, loops, h, end) => t => { const k = t * loops * TAU, tall = h * (.55 + .75 * rnd(Math.floor(t * loops) + loops) * (end ? 1 : 1)) * (end && t > .93 ? .6 : 1); return [x0 + t * w - .045 * Math.sin(k), y0 + tall * (.5 - .5 * Math.cos(k)), .1]; };
  const ink = (f, area, r, w) => p.push({ area, at(u, v) { const q = f(u), a = v * TAU, s = r * Math.sqrt(rnd(u * 9e3 + v)); return [q[0] + Math.cos(a) * s, q[1] + Math.sin(a) * s, q[2], 0, 0, 0, 1, w]; } });
  ink(pen(-1.25, .2, .5, 5, .2), .22, .013, .9); ink(pen(-.67, .2, .32, 3, .2), .15, .013, .9);
  ink(pen(-1.25, -.1, .3, 3, .2), .14, .013, .9); ink(pen(-.87, -.1, .42, 4, .2), .18, .013, .9);
  ink(pen(-1.25, -.42, .38, 4, .24), .2, .015, 1); ink(pen(-.79, -.42, .51, 5, .24, true), .24, .015, 1);
  p.push({ area: .3, dense: 1.2, at(u, v) { return [-1.27 + u * 1.05, -.68 + .03 * Math.sin(u * 7) + (v - .5) * .045, .05, 1, 0, 0, 1, 1.1]; } });
  return surfaces(p, n, { hx: 1.34, hy: 1.02, yaw: 0, follow: .5 });
}

/* ---------- AwareCam: a camera that follows the visitor ---------- */
export function camera(n) {
  const p = [], led = (a, r) => { for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; if (Math.hypot(Math.cos(a) * r - Math.cos(t) * .4, Math.sin(a) * r - Math.sin(t) * .4) < .042) return true; } return false; };
  p.push(tube(.52, -.85, .72, { w: (a, v) => Math.abs(v - .16) < .012 || Math.abs(v - .82) < .01 ? 0 : 1 }));
  p.push(disc(.47, .52, .72, 1, { w: 1.2 }), disc(.3, .47, .66, 1, { tone: (a, r) => led(a, r) ? 1 : 0, w: (a, r) => led(a, r) ? 1.5 : .5, dense: 1.3 }));
  p.push(disc(.26, .3, .7, 1, { w: 1.3, dense: 1.6 }));
  p.push({ dense: 1.7, area: .34, at(u, v) { const a = u * TAU, q = Math.sqrt(v) * .25, z = Math.sqrt(Math.max(0, .3 * .3 - q * q)); const glint = Math.hypot(Math.cos(a) * q + .085, Math.sin(a) * q - .095) < .05; return [Math.cos(a) * q, Math.sin(a) * q, .5 + z, q < .13 || glint ? 1 : 0, Math.cos(a) * q / .3, Math.sin(a) * q / .3, z / .3, glint ? 1.8 : q < .13 ? 1.3 : .38]; } });
  p.push(tube(.58, -.5, 1.02, { from: .32, to: Math.PI - .32, dense: 1.1 })); p.push(disc(0, .52, -.85, -1));
  const up = q => [q[0], q[2], q[1] - .1];                                 // ceiling mount
  p.push(place(tube(.085, .55, 1.02), up, q => [q[0], q[2], q[1]])); p.push(place(tube(.3, 1.02, 1.1), up, q => [q[0], q[2], q[1]])); p.push(place(disc(0, .3, 1.02, -1), up, q => [q[0], q[2], q[1]]));
  return surfaces(p, n, { hx: 1.02, hy: 1.12, follow: 1.9, pitch: .06, yaw: 0, k: 58, cy: .22 });
}

/* ---------- PiDeck: birds on two wires. Each bird is a group the page can move ---------- */
export const PERCH = [[-1.12, .36, 1], [-.52, .27, -1], [.26, .27, 1], [.95, .38, -1], [-.86, -.5, 1], [-.02, -.6, 1], [.72, -.5, -1]];
export function birds(n) {
  const size = .29, sit = mask(120, 100, c => {
    c.beginPath(); c.moveTo(6, 74); c.lineTo(42, 52); c.quadraticCurveTo(46, 26, 74, 24); c.quadraticCurveTo(80, 10, 94, 13); c.quadraticCurveTo(103, 15, 104, 23); c.lineTo(117, 28); c.lineTo(103, 32); c.quadraticCurveTo(102, 62, 72, 70); c.quadraticCurveTo(56, 74, 44, 66); c.lineTo(12, 81); c.closePath(); c.fill(); c.fillRect(66, 68, 4, 20); c.fillRect(75, 66, 4, 22);
  }), fly = mask(200, 100, c => {
    c.beginPath(); c.moveTo(62, 58); c.quadraticCurveTo(96, 40, 126, 47); c.lineTo(142, 53); c.lineTo(127, 58); c.quadraticCurveTo(100, 72, 66, 63); c.lineTo(38, 70); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(84, 52); c.quadraticCurveTo(66, 20, 24, 6); c.quadraticCurveTo(74, 4, 114, 50); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(98, 50); c.quadraticCurveTo(120, 14, 176, 4); c.quadraticCurveTo(140, 24, 120, 52); c.closePath(); c.fill();
  });
  const each = Math.floor(n * .82 / PERCH.length), list = [];
  PERCH.forEach(([x, y, d], k) => {
    const a = sit(each), b = fly(each).sort((p, q) => p[0] - q[0]); a.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < each; i++) {
      const s = a[i], f = b[i]; // perched pose in xyz, flying pose in the normal slot
      list.push([x + d * (s[0] - .6) * 1.2 * size * 1.5, y + (.88 - s[1]) * size * 1.5, 0, (k + 1) * 2, d * (f[0] - .5) * 2 * size * 1.75, (.55 - f[1]) * size * 1.75, Math.max(0, .5 - f[1]) * 2, 1]);
    }
  });
  const wire = (x, w) => w ? -.52 + .07 * (x * x) - .09 : .33 + .05 * (x * x) - .06, rest = n - list.length;
  for (let i = 0; i < rest; i++) { const w = i % 2, x = -2.6 + 5.2 * frac(i * .61803); list.push([x, wire(x, w) + (rnd(i) - .5) * .012, 0, 0, 0, 0, 0, .55]); }
  PERCH.forEach((q, k) => { const lift = wire(q[0], k > 3) - q[1]; for (let i = 0; i < each; i++) list[k * each + i][1] += lift; });
  return pack(list, n, { hx: 1.35, hy: .85, gap: Math.sqrt(size * size * 2.25 * .4 * PERCH.length / (n * .82)), lit: 0, cull: 0, birds: 1, follow: .12, k: 80 });
}
function mask(w, h, draw) {
  const cv = sheetOf(w * 3, h * 3); const c = cv.getContext('2d', { willReadFrequently: true }); c.scale(3, 3); c.fillStyle = '#fff'; draw(c);
  const px = c.getImageData(0, 0, w * 3, h * 3).data;
  return n => { const o = []; for (let i = 1; o.length < n && i < n * 60; i++) { const [u, v] = r2(i); if (px[((v * h * 3 | 0) * w * 3 + (u * w * 3 | 0)) * 4 + 3] > 120) o.push([u, v]); } while (o.length < n) o.push(o[o.length % 50] || [.5, .5]); return o; };
}

/* ---------- small things for the list ---------- */
export const lock = n => drawing(n, 300, 380, c => {
  c.strokeStyle = A; c.lineWidth = 34; c.beginPath(); c.moveTo(84, 190); c.lineTo(84, 116); c.arc(150, 116, 66, Math.PI, 0); c.lineTo(216, 190); c.stroke();
  c.fillStyle = '#000'; c.fillRect(20, 170, 260, 12); c.fillStyle = A; c.beginPath(); c.roundRect(32, 178, 236, 184, 30); c.fill();
  // a face where the keyhole would be
  c.strokeStyle = B; c.lineWidth = 13; c.lineCap = 'round'; const s = 26; for (const [x, y, a, b] of [[88, 214, 1, 1], [212, 214, -1, 1], [88, 326, 1, -1], [212, 326, -1, -1]]) { c.beginPath(); c.moveTo(x + a * s, y); c.lineTo(x, y); c.lineTo(x, y + b * s); c.stroke(); }
  c.fillStyle = B; c.beginPath(); c.arc(126, 256, 10, 0, TAU); c.arc(174, 256, 10, 0, TAU); c.fill(); c.beginPath(); c.arc(150, 274, 30, .35, Math.PI - .35); c.stroke();
}, { depth: .5, puff: 26, yaw: .25, follow: .8 });

export function fridge(n) {
  const x = .62, y = 1, z = .5, seam = .28, p = [];
  const code = (u, v) => { const a = (u - .3) / .4, b = (v - .28) / .27; if (a < 0 || b < 0 || a > 1 || b > 1) return 0; const i = Math.floor(a * 9), j = Math.floor(b * 9), eye = (i < 3 && j < 3) || (i > 5 && j < 3) || (i < 3 && j > 5); return eye ? ((i % 6 === 1 && j % 6 === 1) || i % 3 !== 1 || j % 3 !== 1 ? 1 : 2) : rnd(i * 13 + j * 7 + 2) > .48 ? 1 : 2; };
  p.push(quad([-x, -y, z], [2 * x, 0, 0], [0, 2 * y, 0], (u, v) => code(u, v) === 1 || (u > .85 && u < .9 && ((v > .4 && v < .58) || (v > .7 && v < .82))) ? 1 : 0, (u, v) => Math.abs(v * 2 - 1 - seam) < .012 ? 0 : code(u, v) === 2 ? 0 : code(u, v) === 1 ? 1.3 : u > .85 && u < .9 && ((v > .4 && v < .58) || (v > .7 && v < .82)) ? 1.4 : .9));
  p.push(quad([x, -y, z], [0, 0, -2 * z], [0, 2 * y, 0]), quad([-x, -y, -z], [0, 0, 2 * z], [0, 2 * y, 0]), quad([x, -y, -z], [-2 * x, 0, 0], [0, 2 * y, 0]), quad([-x, y, z], [2 * x, 0, 0], [0, 0, -2 * z]));
  return surfaces(p, n, { hx: .95, hy: 1.12, yaw: -.55, pitch: .16, follow: .8, spin: 0 });
}
export function pages(n) {
  const p = []; for (let k = 0; k < 6; k++) { const o = k * .15 - .4, r = (rnd(k + 5) - .5) * .22, c = Math.cos(r), s = Math.sin(r); p.push(place({ area: 1.4, at(u, v) { const line = v > .1 && v < .9 && frac(v * 11) < .42 && u > .12 && u < .55 + rnd(Math.floor(v * 11) + k * 20) * .36, edge = u < .02 || u > .98 || v < .015 || v > .985; return [(u * 2 - 1) * .62, (v * 2 - 1) * .8, 0, line && k === 5 ? 1 : 0, 0, 0, 1, edge ? 1.3 : line ? 1.25 : k === 5 ? .3 : .16]; } }, q => [q[0] * c - q[1] * s + o * .35, q[0] * s + q[1] * c + o * .28, o * 1.1], q => q)); }
  return surfaces(p, n, { hx: 1, hy: 1.05, lit: 0, cull: 0, yaw: -.5, pitch: .28, follow: .8 });
}
export function ball(n) {
  const g = (1 + Math.sqrt(5)) / 2, V = []; for (const a of [-1, 1]) for (const b of [-g, g]) V.push(unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a]));
  const F = []; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) { const d = (a, b) => len(sub(V[a], V[b])); if (d(i, j) < 1.1 && d(j, k) < 1.1 && d(i, k) < 1.1) F.push(unit([V[i][0] + V[j][0] + V[k][0], V[i][1] + V[j][1] + V[k][1], V[i][2] + V[j][2] + V[k][2]])); }
  return surfaces([{ area: TAU * 2, at(u, v) { const y = 1 - 2 * v, r = Math.sqrt(1 - y * y), a = u * TAU, q = [Math.cos(a) * r, y, Math.sin(a) * r]; let b1 = -1, b2 = -1, pent = false; V.forEach(c => { const d = q[0] * c[0] + q[1] * c[1] + q[2] * c[2] - .0245; if (d > b1) { b2 = b1; b1 = d; pent = true; } else if (d > b2) b2 = d; }); F.forEach(c => { const d = q[0] * c[0] + q[1] * c[1] + q[2] * c[2]; if (d > b1) { b2 = b1; b1 = d; pent = false; } else if (d > b2) b2 = d; }); return [...q, pent ? 1 : 0, ...q, b1 - b2 < .013 ? 0 : 1]; } }], n, { hx: 1.08, hy: 1.08, spin: .35, pitch: .3, follow: 1 });
}
export const chat = n => drawing(n, 420, 340, c => {
  c.fillStyle = A; c.beginPath(); c.roundRect(20, 18, 380, 240, 58); c.fill(); c.beginPath(); c.moveTo(92, 240); c.lineTo(80, 326); c.lineTo(176, 246); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.ellipse(210, 138, 122, 70, 0, 0, TAU); c.fill(); c.fillStyle = B; c.beginPath(); c.moveTo(98, 138); c.quadraticCurveTo(210, 30, 322, 138); c.quadraticCurveTo(210, 246, 98, 138); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.arc(210, 138, 42, 0, TAU); c.fill(); c.fillStyle = A; c.beginPath(); c.arc(210, 138, 27, 0, TAU); c.fill();
}, { depth: .45, puff: 28, yaw: -.2, follow: .9 });
export const merge = n => drawing(n, 340, 380, c => {
  c.strokeStyle = A; c.lineWidth = 26; c.lineCap = 'round'; c.beginPath(); c.moveTo(90, 96); c.lineTo(90, 284); c.moveTo(90, 120); c.bezierCurveTo(96, 220, 160, 226, 224, 226); c.stroke();
  for (const [x, y, k] of [[90, 62, A], [90, 318, A], [262, 226, B]]) { c.fillStyle = k; c.beginPath(); c.arc(x, y, 46, 0, TAU); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, 19, 0, TAU); c.fill(); }
}, { depth: .45, puff: 18, yaw: .3, follow: .9 });

/* ---------- About: the hills behind Islamabad, with the sun coming up ---------- */
export function hills(n) {
  const list = [], rows = 46, sun = Math.floor(n * .16), per = Math.floor((n - sun) / rows);
  const ridge = (x, d) => { const f = 1 - d; return (.5 + .5 * Math.sin(x * 1.3 + d * 5.1)) * .34 * d + (.5 + .5 * Math.sin(x * 2.9 - d * 3.7 + 1)) * .17 * d + Math.abs(Math.sin(x * 5.3 + d * 9)) * .06 * d + .016 * Math.sin(x * 17 + d * 31) - .02 * f; };
  for (let i = 0; i < sun; i++) { const a = i * 2.399963, r = Math.sqrt(i / sun) * .42, y = .42 + Math.sin(a) * r; if (Math.abs(frac(y * 13) - .5) < .5 - Math.max(0, .42 - y) * .9) list.push([.72 + Math.cos(a) * r, y, -1.2, 1, 0, 0, 1, 1.15]); }
  for (let j = 0; j < rows; j++) { const d = j / (rows - 1), y0 = -1 + Math.pow(d, .72) * 1.02, wide = 2.9; for (let i = 0; i < per; i++) { const x = -wide + 2 * wide * ((i + rnd(j) * .9) / per), y = y0 + ridge(x, d); list.push([x, y, .5 - d * 1.6, 0, 0, 0, 1, .95 - d * .5]); } }
  return pack(list, n, { hx: 2.1, hy: .95, cover: 1, gap: .0125, lit: 0, cull: 0, follow: .14, wave: 0, sea: 1, k: 34 });
}
/* ---------- Contact ---------- */
export const word = (n, text, font) => drawing(n, 760, 260, (c, w, h) => {
  c.font = `900 190px ${font}`; try { c.fontStretch = 'expanded'; } catch {} c.textAlign = 'center'; c.textBaseline = 'middle';
  const m = c.measureText(text).width, k = Math.min(1, (w - 30) / m); c.save(); c.translate(w / 2, h / 2 + 8); c.scale(k, 1); c.fillStyle = A; c.fillText(text, 0, 0); c.restore();
}, { hx: 760 / 260, hy: 1, depth: .5, puff: 12, follow: .5, k: 40 });

/* ---------- the box a detector draws, in CSS pixels, around a real picture ---------- */
export function frame(n, w, h, touch) {
  const pos = new Float32Array(n * 4), nrm = new Float32Array(n * 4), ord = shuffle(n), P = 2 * (w + h), arm = Math.min(w, h) * .2, off = touch ? 7 : 13;
  for (let i = 0; i < n; i++) {
    const k = ord[i] * 4, corner = i % 100 < 46, dust = i % 100 >= 88; let x, y, s = corner ? 1 : .55, o = off + (corner ? (rnd(i) - .5) * 9 : (rnd(i) - .5) * 2);
    if (corner) { const c = i % 4, t = rnd(i + .2) * arm, sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1; if ((i >> 2) & 1) { x = sx * (w / 2 + off + 4.5 - t); y = sy * (h / 2 + o); } else { x = sx * (w / 2 + o); y = sy * (h / 2 + off + 4.5 - t); } }
    else { if (dust) { o = off + 6 + Math.pow(rnd(i + .7), 3) * 58; s = .5; } let d = rnd(i + .4) * P; if (d < w) { x = d - w / 2; y = h / 2 + o; } else if ((d -= w) < h) { x = w / 2 + o; y = d - h / 2; } else if ((d -= h) < w) { x = d - w / 2; y = -h / 2 - o; } else { d -= w; x = -w / 2 - o; y = d - h / 2; } if (!dust && i % 3) s = 0; }
    pos[k] = x; pos[k + 1] = y; pos[k + 3] = corner ? 1 : 0; nrm[k + 2] = 1; nrm[k + 3] = s;
  }
  return { pos, nrm, px: 1, gap: 2.6, lit: 0, cull: 0, wave: 0, yaw: 0, pitch: 0, follow: .34, spin: 0, k: 54, hx: 1, hy: 1 };
}
/* ---------- the visitor, from their own camera ---------- */
export function screen(n) {
  const a = .74, step = Math.sqrt(a * 4 / n / .866), list = []; let r = 0;
  for (let y = -1; y < 1; y += step * .866, r++) for (let x = -a + (r % 2) * step / 2; x < a; x += step) {
    const e = Math.pow(Math.abs(x / a), 3.2) + Math.pow(Math.abs(y), 3.2); if (e < 1) list.push([x, y, 0, 0, 0, 0, 1, Math.min(1, (1 - e) * 5)]);
  }
  return pack(list, n, { hx: a, hy: 1, gap: step, lit: 0, cull: 0, follow: .35, cam: 1, k: 90 });
}
