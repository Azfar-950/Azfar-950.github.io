import { createDots } from './dots.js';
import * as S from './shapes.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
const phone = () => innerWidth < 900;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// bg, text, first ink, second ink, and whether the dots are darker than the paper
const LOOK = {
  hero:       ['#ff4a1c', '#17100c', '#fff3e0', '#17100c', 0],
  sportworks: ['#2b1670', '#fff0f5', '#fff0f5', '#ff5a36', 0],
  lotiq:      ['#ffc61a', '#17130a', '#17130a', '#ffffff', 1],
  propel:     ['#5c0f24', '#ffe8dc', '#ffe8dc', '#5be38c', 0],
  rubric:     ['#f3ebdd', '#1b1a17', '#1b1a17', '#e4321b', 1],
  awarecam:   ['#0c3b2e', '#e4fbe8', '#cff5d8', '#ff5a40', 0],
  pideck:     ['#8fd0ff', '#0b1b2b', '#0b1b2b', '#0b1b2b', 1],
  more:       ['#17100c', '#fff3e0', '#fff3e0', '#ff4a1c', 0],
  about:      ['#ffd0b5', '#33122b', '#6b1f45', '#ff4a1c', 1],
  contact:    ['#ff4a1c', '#17100c', '#fff3e0', '#17100c', 0]
};
// what the detector thinks the visitor is, depending on where they are
const LABEL = { hero: 'you', sportworks: 'fan', lotiq: 'parked', propel: 'student', rubric: 'candidate', awarecam: 'visitor', pideck: 'scarecrow', more: 'you', about: 'you', contact: 'you' };

const N = still ? 24000 : phone() || !fine ? 16000 : 42000;
const dots = createDots($('#dots'), { count: N, still, perch: S.PERCH });

if (!dots) plain();
else start();

function paint(key) { const l = LOOK[key]; root.style.setProperty('--bg', l[0]); root.style.setProperty('--ink', l[1]); root.style.setProperty('--pop', l[2]); $('meta[name=theme-color]').content = l[0]; return l; }

// No WebGL here? Then this is a normal page: a photo, the real screenshots and the same colours.
function plain() {
  root.classList.remove('wait', 'gl'); root.classList.add('nogl');
  $('.hero .stage').innerHTML = '<img class="plain" src="img/azfar-cut.webp" alt="Azfar in a brown suit and white shirt, looking to the side" width="920" height="948">';
  const all = $$('[data-scene]'), on = () => { let s = all[0]; for (const e of all) if (e.getBoundingClientRect().top <= innerHeight * .56) s = e; s.classList.add('live'); paint(s.dataset.scene); };
  addEventListener('scroll', on, { passive: true }); on();
}

async function start() {
  const map = new Image(); map.src = 'img/me-map.webp';
  try { await map.decode(); } catch { return plain(); }

  /* ---------- shapes, built when first needed and kept ---------- */
  let brand = '', said = 'hello';
  const kept = new Map(), make = {
    portrait: () => S.portrait(N, map), shirt: () => S.shirt(N, brand), car: () => S.car(N), sheet: () => S.sheet(N), pencil: () => S.pencil(N), camera: () => S.camera(N), birds: () => S.birds(N),
    lock: () => S.lock(N), fridge: () => S.fridge(N), pages: () => S.pages(N), ball: () => S.ball(N), chat: () => S.chat(N), merge: () => S.merge(N), hills: () => S.hills(N), word: () => S.word(N, said, '"Anybody"'), screen: () => S.screen(N)
  };
  const shape = k => { if (!kept.has(k)) kept.set(k, make[k]()); return kept.get(k); };
  const frameFor = r => { const w = Math.round(r.width), h = Math.round(r.height), k = `f${w}x${h}`; if (!kept.has(k)) kept.set(k, S.frame(N, w, h, phone())); return kept.get(k); };

  const first = shape('portrait');
  root.classList.add('gl'); root.classList.remove('wait');

  const scenes = $$('[data-scene]').map(el => ({ el, key: el.dataset.scene, obj: $('.obj', el), shot: $('.shot', el), stage: $('.stage', el) }));
  const rows = $$('.more li'); let hoverRow = null, row = rows[0];

  /* ---------- the visitor ---------- */
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, on: false, moved: 0, still: 0 }; let heat = 0, lastX = 0, lastY = 0, over = null, shots = 0;
  const move = (x, y) => { if (!mouse.on) { lastX = x; lastY = y; } mouse.x = x; mouse.y = y; mouse.on = true; mouse.moved = performance.now(); };
  if (fine) {
    addEventListener('pointermove', e => { move(e.clientX, e.clientY); over = e.target.closest?.('a,button,input,[data-say]') || null; }, { passive: true });
    root.addEventListener('pointerleave', () => { mouse.on = false; });
  } else {
    addEventListener('touchstart', e => move(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    addEventListener('touchend', () => { mouse.on = false; }, { passive: true }); addEventListener('touchcancel', () => { mouse.on = false; }, { passive: true });
  }
  addEventListener('pointerdown', e => { if (e.target.closest?.('a,button,input,label')) return; dots.shock(e.clientX, e.clientY, 1); shots++; if (scene?.key === 'pideck') flock.forEach(b => scare(b, e.clientX, true)); });

  /* ---------- letters that stretch towards the cursor ---------- */
  const name = $('.name'), letters = $$('span', name), wd = letters.map(() => 50), base = () => phone() ? 58 : 100; let nameW = 0, born = 0, settled = false;
  function stretch(dt, t) {
    if (scene?.key !== 'hero') return;
    const near = mouse.on && !still, want = letters.map((_, i) => { const c = (i + .5) / 5 * innerWidth, d = (mouse.x - c) / (innerWidth * .17); return near ? 1 + 1.25 * Math.exp(-d * d) : 1 + (still ? 0 : .16 * Math.sin(t * .8 + i * 1.3)); });
    const mean = want.reduce((a, b) => a + b) / 5, B = base(); let change = 0;
    letters.forEach((el, i) => { const late = t - born > i * .09; const to = late || still ? clamp(want[i] / mean * B, 50, 150) : 50, d = (to - wd[i]) * (still ? 1 : 1 - Math.exp(-dt * 7)); wd[i] += d; change += Math.abs(d); el.style.fontVariationSettings = `"wdth" ${wd[i].toFixed(1)}`; });
    if (change > .02 || !settled) { const w = letters.reduce((s, el) => s + el.offsetWidth, 0); if (w) name.style.transform = `scaleX(${(innerWidth * (phone() ? .955 : .965) / w).toFixed(4)})`; settled = true; }
  }

  /* ---------- the detector box ---------- */
  const you = $('#you'), tag = $('b', you), box = { x: mouse.x, y: mouse.y, w: 46, h: 46 }; let said0 = '';
  function follow(dt) {
    if (!fine) return; you.classList.toggle('on', mouse.on); if (!mouse.on) return;
    let to = { x: mouse.x - 23, y: mouse.y - 23, w: 46, h: 46 }, text = label();
    if (over?.isConnected) { const r = over.getBoundingClientRect(); if (r.width) { to = { x: r.left - 8, y: r.top - 6, w: r.width + 16, h: r.height + 12 }; text = over.dataset.say || (over.host ? 'opens a new page' : 'link'); if (over.getAttribute('href')?.startsWith('#')) text = over.dataset.say || 'go there'; if (over.getAttribute('href')?.startsWith('tel')) text = 'call me'; } }
    const e = still ? 1 : 1 - Math.exp(-dt * (over ? 16 : 22)); for (const k in box) box[k] += (to[k] - box[k]) * e;
    you.style.transform = `translate(${box.x.toFixed(1)}px,${box.y.toFixed(1)}px)`; you.style.width = box.w.toFixed(1) + 'px'; you.style.height = box.h.toFixed(1) + 'px';
    if (text !== said0) tag.textContent = said0 = text;
    you.classList.toggle('flipx', box.x > innerWidth - 230); you.classList.toggle('flipy', box.y + box.h > innerHeight - 40);
  }
  function label() {
    const k = scene?.key; if (cam) return 'you, twice';
    if (k === 'lotiq') { const s = Math.floor(mouse.still); return s < 2 ? 'moving' : s < 8 ? `parked, ${s} s` : 'tow truck called'; }
    if (k === 'awarecam') return mouse.still > 3 ? 'visitor, standing still' : 'visitor';
    if (k === 'pideck') return chased ? `scarecrow, ${chased} bird${chased > 1 ? 's' : ''}` : 'scarecrow';
    return LABEL[k] || 'you';
  }

  /* ---------- birds ---------- */
  const flock = S.PERCH.map((p, i) => ({ p, i, x: 0, y: 0, vx: 0, vy: 0, f: 0, dir: p[2], away: 0, t: 0 })); let chased = 0;
  function scare(b, x, all) { if (b.away > 0) return; const [ax] = dots.anchor, side = Math.sign(b.p[0] * dots.scale + ax - x) || 1; b.away = 4.5 + Math.random() * 3; b.t = all ? Math.random() * .15 : 0; b.dir = side; b.tx = side * (1.4 + Math.random() * 1.4); b.ty = 1.5 + Math.random() * .8; chased++; }
  function fly(dt, t) {
    const [ax, ay] = dots.anchor, sc = dots.scale;
    for (const b of flock) {
      const bx = ax + b.p[0] * sc, by = ay - (b.p[1] + .15) * sc, d = Math.hypot(mouse.x - bx, mouse.y - by);
      if (mouse.on && d < Math.max(105, sc * .42) && b.away <= 0 && b.f < .1) scare(b, mouse.x);
      if (b.away > 0) { b.away -= dt; if (b.away <= 0 && mouse.on && d < 220) b.away = 1; }
      const out = b.away > 0, tx = out ? b.tx : 0, ty = out ? b.ty + Math.sin(t * 2 + b.i) * .1 : 0, k = out ? 1.5 : 2.6;
      b.vx += ((tx - b.x) * k - b.vx * (out ? 1.1 : 2.6)) * dt; b.vy += ((ty - b.y) * k - b.vy * (out ? 1.1 : 2.6)) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const airborne = out || Math.hypot(b.x, b.y) > .05; b.f += ((airborne ? 1 : 0) - b.f) * (1 - Math.exp(-dt * (airborne ? 14 : 9)));
      if (Math.abs(b.vx) > .05 && airborne) b.dir = Math.sign(b.vx); if (!airborne) { b.x *= .9; b.y *= .9; }
      const g = dots.birds[b.i]; g[0] = b.x; g[1] = b.y; g[2] = b.dir * Math.max(.01, 1); g[3] = b.f;
    }
  }

  /* ---------- the visitor's own camera (only if they ask) ---------- */
  const eye = $('#eye'), see = $('#see'), hint = $('#hint'), pic = document.createElement('canvas'); pic.width = 160; pic.height = 120; const pc = pic.getContext('2d', { willReadFrequently: true }); let cam = null, lo = .5, gain = 1.4, camT = 0;
  const greet = () => { const count = dots.live.toLocaleString('en'); hint.textContent = still ? `That's me, drawn with ${count} dots.` : fine ? `That's me, drawn with ${count} dots. Push them around, or click.` : `That's me, drawn with ${count} dots. Drag a finger through them.`; }; greet();
  if (!navigator.mediaDevices?.getUserMedia || still) see.remove();
  function shut(msg) { cam?.getTracks().forEach(t => t.stop()); cam = null; eye.srcObject = null; see.textContent = 'Let it see you'; see.dataset.say = 'uses your camera, if you allow it'; if (msg) hint.textContent = msg; else greet(); }
  see.addEventListener('click', async () => {
    if (cam) return shut();
    try { hint.textContent = 'Your browser will ask first. The picture stays on your device.'; const s = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false }); eye.srcObject = s; await eye.play(); shape('screen'); cam = s; see.textContent = 'Stop the camera'; see.dataset.say = 'turns it off'; hint.textContent = "That's you now. Wave. Nothing is recorded or sent, it stays in your browser."; if (phone()) scrollTo({ top: 0, behavior: 'smooth' }); }
    catch { shut('No camera then. Pushing the dots around works too.'); }
  });
  function look(now) {
    if (now - camT < 33 || eye.readyState < 2) return; camT = now; const vw = eye.videoWidth, vh = eye.videoHeight, s = Math.max(160 / vw, 120 / vh); pc.drawImage(eye, (160 - vw * s) / 2, (120 - vh * s) / 2, vw * s, vh * s);
    const d = pc.getImageData(0, 0, 160, 120).data; let a = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 28) { const l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255; a += l; b += l * l; n++; } a /= n; const sd = Math.sqrt(Math.max(.0004, b / n - a * a)); lo += (a - lo) * .1; gain += (clamp(.27 / sd, .9, 3.4) - gain) * .1; dots.video(pic, lo, gain);
  }

  /* ---------- things to type ---------- */
  const brandIn = $('#brand'), wordIn = $('#word'); let tB = 0, tW = 0;
  brandIn.addEventListener('input', () => { clearTimeout(tB); tB = setTimeout(() => { brand = brandIn.value.trim().toUpperCase(); kept.delete('shirt'); hold = performance.now() + 60000; }, 160); });
  brandIn.addEventListener('focus', () => { hold = performance.now() + 60000; }); brandIn.addEventListener('blur', () => { hold = performance.now() + 1500; });
  wordIn.addEventListener('input', () => { clearTimeout(tW); tW = setTimeout(() => { said = wordIn.value.trim() || 'hello'; kept.delete('word'); }, 160); });
  $$('form').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); const r = dots.anchor; dots.shock(r[0], r[1], .8); }));
  let hold = 0;

  rows.forEach(r => { if (fine) { r.addEventListener('pointerenter', () => { hoverRow = r; }); r.addEventListener('pointerleave', () => { if (hoverRow === r) hoverRow = null; }); } });

  /* ---------- which scene, which shape, where ---------- */
  let scene = null, anchorEl = null;
  function choose(now) {
    const H = innerHeight; let s = scenes[0], top = 0;
    for (const c of scenes) { const y = c.el.getBoundingClientRect().top; if (y <= H * .56) { s = c; top = y; } }
    if (s !== scene) {
      const l = paint(s.key), firstTime = !scene; scene = s; dots.inks(rgb(l[2]), rgb(l[3]), l[4], firstTime);
      s.el.classList.add('live'); if (cam && s.key !== 'hero') shut();
    }
    let el = s.stage, key = el.dataset.dots;
    if (s.key === 'hero' && cam) key = 'screen';
    if (s.shot) {
      const showing = phone() ? s.shot.getBoundingClientRect().top < H * .66 : -top / (s.el.offsetHeight - H) > .4 && now > hold;
      el = showing ? s.shot : s.obj; key = el.dataset.dots; s.shot.classList.toggle('on', showing);
    }
    if (s.key === 'more') {
      let best = rows[0], bd = 1e9; for (const r of rows) { const b = r.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - H * .5); if (d < bd) { bd = d; best = r; } }
      const r = hoverRow || best; if (r !== row || !r.classList.contains('live')) { rows.forEach(q => q.classList.toggle('live', q === r)); row = r; }
      key = r.dataset.shape; el = phone() ? $('.mini', r) : $('#moreStage');
    }
    return [el, key];
  }

  /* ---------- the loop ---------- */
  let last = 0, sy = scrollY, wind = 0, slow = 0, crawl = 0, frames = 0, acc = 0, prevShape = null, barY = scrollY; const bar = $('.bar');
  function tick(now) {
    requestAnimationFrame(tick); const raw = (now - last) / 1000 || .016; last = now; const dt = Math.min(raw, .05), t = now / 1000;
    if (!born) born = t;
    // speed of the visitor's hand
    const ix = (mouse.x - lastX) / Math.max(dt, .008), iy = (mouse.y - lastY) / Math.max(dt, .008); lastX = mouse.x; lastY = mouse.y; const m = 1 - Math.exp(-dt * 18); mouse.vx += (ix - mouse.vx) * m; mouse.vy += (iy - mouse.vy) * m;
    const sp = Math.hypot(mouse.vx, mouse.vy); mouse.still = sp < 12 ? mouse.still + dt : 0; heat += (clamp(sp / 700, 0, 1) - heat) * (1 - Math.exp(-dt * (sp / 700 > heat ? 14 : 2.2)));
    const dy = scrollY - sy; sy = scrollY; wind += (clamp(-dy / Math.max(dt, .008) * 1.1, -3600, 3600) - wind) * (1 - Math.exp(-dt * 10));
    if (Math.abs(scrollY - barY) > 8) { bar.classList.toggle('away', scrollY > barY && scrollY > innerHeight * .5); barY = scrollY; }

    const [el, key] = choose(now), r = el.getBoundingClientRect(), s = key === 'frame' ? frameFor(r) : shape(key), fresh = el !== anchorEl || s !== prevShape; anchorEl = el;
    if (fresh) { dots.set(s); prevShape = s; }
    if (s.birds) fly(dt, t); if (cam) look(now);
    dots.wind(wind);
    const reach = fine ? clamp(innerWidth * .11, 110, 190) : 95;
    dots.frame(Math.min(raw, .1), t, { x: r.left, y: r.top, w: r.width, h: r.height, fresh }, mouse, reach * (s.birds ? .55 : 1), s.birds ? .25 : (fine ? .16 : .5) + heat * .95);
    if (key === 'frame') el.style.transform = `perspective(1500px) rotateX(${(-dots.pitch).toFixed(4)}rad) rotateY(${dots.yaw.toFixed(4)}rad)`;
    stretch(dt, t); follow(dt);

    // Keep it smooth on slow computers: fewer dots first. If it still crawls, show finished pictures until it recovers.
    if (!document.hidden && raw < 3) {
      acc += raw; frames++;
      if (frames >= 50 || acc > 1.6) {
        const ms = acc / frames * 1000; frames = 0; acc = 0; slow = ms > 23 ? slow + 1 : 0; crawl = ms > 140 ? crawl + 1 : 0;
        if (slow >= 2) { dots.live = Math.round(dots.live * clamp(23 / ms, .5, .82) / 100) * 100; slow = 0; if (!cam && scene.key === 'hero') greet(); }
        if (!still) { if (crawl >= 2) dots.calm = true; else if (dots.calm && ms < 45) dots.calm = false; }
      }
    }
  }
  dots.set(first);
  addEventListener('resize', () => { dots.resize(); settled = false; });
  document.fonts?.ready.then(() => { kept.delete('word'); settled = false; });
  requestAnimationFrame(tick);

  // build the rest in the background while the visitor is looking at the first one
  const rest = ['shirt', 'car', 'sheet', 'pencil', 'camera', 'birds', 'lock', 'fridge', 'pages', 'ball', 'chat', 'merge', 'hills'];
  const slowly = () => { const k = rest.find(q => !kept.has(q)); if (!k) return; shape(k); setTimeout(slowly, 260); };
  try {
    const w = new Worker('builder.js', { type: 'module' }); let left = rest.length;
    w.onmessage = ({ data }) => { if (data.s && !kept.has(data.key)) kept.set(data.key, data.s); if (!--left) { w.terminate(); (window.requestIdleCallback || setTimeout)(() => shape('word')); } };
    w.onerror = () => { w.terminate(); setTimeout(slowly, 1500); }; rest.forEach(key => w.postMessage({ key, n: N }));
  } catch { setTimeout(slowly, 1500); }
  root.dots = dots; // for the curious: document.documentElement.dots
}
