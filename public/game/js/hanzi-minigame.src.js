/* HANZI MASTER v2 — menulis aksara Mandarin (Sedaya Games)
   Judul (mode pameran) → Pilih Tingkat → 5 huruf → Hasil → Judul. Menulis memakai HanziWriter.quiz (dicek urutan & arah goresan). */
import { gambarSvg } from './hanzi-gambar.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = {
  get(k, d) { try { const v = localStorage.getItem('sbgame:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sbgame:' + k, JSON.stringify(v)); } catch (e) {} }
};
const INFO = window.SB_HZ_INFO || [];
const HZ = window.SB_HANZI || {};

/* ================= SUARA ================= */
const AU = { ctx: null, master: null, bufs: {}, muted: store.get('mute', false), music: {}, cur: null, want: null, vol: 0.45, duck: 1 };
(function () {
  try { const AC = window.AudioContext || window.webkitAudioContext; AU.ctx = new AC(); AU.master = AU.ctx.createGain(); AU.master.connect(AU.ctx.destination); AU.master.gain.value = AU.muted ? 0 : 1; } catch (e) { AU.ctx = null; }
  const S = window.SB_SFX || {};
  if (AU.ctx) for (const k in S) { try { const bin = atob(S[k]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); AU.ctx.decodeAudioData(u.buffer, (b) => { AU.bufs[k] = b; }, () => {}); } catch (e) {} }
  const probe = document.createElement('audio'); const ext = probe.canPlayType && probe.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
  for (const n of ['hanzi-judul', 'hanzi']) { const a = new Audio(); a.src = 'assets/audio/musik-' + n + '.' + ext; a.loop = true; a.preload = 'auto'; a.volume = 0; a.muted = AU.muted; AU.music[n] = a; }
})();
function sfx(name, o = {}) {
  if (!AU.ctx || AU.muted) return; const b = AU.bufs[name]; if (!b) return;
  try { const s = AU.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1; const g = AU.ctx.createGain(); g.gain.value = o.vol == null ? 1 : o.vol; s.connect(g); g.connect(AU.master); s.start(AU.ctx.currentTime + (o.delay || 0)); } catch (e) {}
}
function jingle(name) { sfx(name, { vol: 0.95 }); const b = AU.bufs[name]; AU.duck = 0.15; clearTimeout(AU.dt); AU.dt = setTimeout(() => { AU.duck = 1; }, (b ? b.duration : 2.5) * 1000 - 200); }
function music(n) { AU.want = n; startMusic(); }
function startMusic() {
  const el = AU.music[AU.want]; if (!el || AU.muted) return;
  if (AU.cur !== AU.want) { const old = AU.music[AU.cur]; AU.cur = AU.want; if (old) old.dataset.out = '1'; el.dataset.out = ''; try { el.currentTime = 0; } catch (e) {} }
  if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
}
setInterval(() => {
  for (const k in AU.music) {
    const a = AU.music[k]; const t = (!AU.muted && k === AU.cur && !a.dataset.out) ? AU.vol * AU.duck : 0;
    const v = a.volume + (t - a.volume) * 0.18; try { a.volume = clamp(Math.abs(t - v) < 0.004 ? t : v, 0, 1); } catch (e) {}
    if (a.dataset.out && a.volume <= 0.005 && !a.paused) a.pause();
  }
}, 40);
function unlock() { if (AU.ctx && AU.ctx.state !== 'running') { try { AU.ctx.resume(); } catch (e) {} } if (AU.want) startMusic(); }
['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
document.addEventListener('visibilitychange', () => { const el = AU.music[AU.cur]; if (document.hidden) { if (el) el.pause(); } else if (el && !AU.muted) { const p = el.play(); if (p && p.catch) p.catch(() => {}); } });
function setMute(m) {
  AU.muted = m; store.set('mute', m); if (AU.master) AU.master.gain.value = m ? 0 : 1;
  for (const k in AU.music) AU.music[k].muted = m;
  $$('.js-mute i').forEach((i) => { i.className = 'fa-solid ' + (m ? 'fa-volume-xmark' : 'fa-volume-high'); });
  if (!m) startMusic();
}
$$('.js-mute').forEach((b) => b.addEventListener('click', () => { setMute(!AU.muted); if (!AU.muted) sfx('klik'); }));
setMute(AU.muted);
// suara pelafalan (rekaman penutur asli)
const voice = {};
function getVoice(it) { if (!voice[it.c]) { const a = new Audio(); a.src = 'assets/audio/hanzi/' + it.f; a.preload = 'auto'; voice[it.c] = a; } return voice[it.c]; }
function say(it, vol = 1) { if (AU.muted) return; const a = getVoice(it); try { a.currentTime = 0; a.volume = vol; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} AU.duck = 0.35; clearTimeout(AU.vt); AU.vt = setTimeout(() => { AU.duck = 1; }, 1200); }

/* ================= GAMBAR AKSARA (dari data goresan, tidak butuh font Mandarin) ================= */
function charSvg(ch, cls = '', fill = '#2b2145') {
  const d = HZ[ch]; if (!d) return '';
  return `<svg class="${cls}" viewBox="0 0 1024 1024" aria-label="${ch}"><g transform="scale(1,-1) translate(0,-900)" fill="${fill}">${d.strokes.map((p) => `<path d="${p}"/>`).join('')}</g></svg>`;
}
const STAR_D = (() => { const v = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.52 : 1, a = -Math.PI / 2 + i * Math.PI / 5; v.push([Math.cos(a) * r, Math.sin(a) * r, i % 2 === 0]); } let d = ''; v.forEach((P, i) => { const A = v[(i + 9) % 10], B = v[(i + 1) % 10], t = P[2] ? 0.3 : 0.16; const a = [P[0] + (A[0] - P[0]) * t, P[1] + (A[1] - P[1]) * t], b = [P[0] + (B[0] - P[0]) * t, P[1] + (B[1] - P[1]) * t]; d += (i ? 'L' : 'M') + (a[0] * 54).toFixed(1) + ' ' + (a[1] * 54).toFixed(1) + 'Q' + (P[0] * 54).toFixed(1) + ' ' + (P[1] * 54).toFixed(1) + ' ' + (b[0] * 54).toFixed(1) + ' ' + (b[1] * 54).toFixed(1); }); return d + 'Z'; })();
function starSvg(on) {
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  return `<svg viewBox="-62 -62 124 124"><defs><linearGradient id="${id}" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="${on ? '#fff07a' : '#3a4c8f'}"/><stop offset="1" stop-color="${on ? '#ffad0a' : '#22306a'}"/></linearGradient></defs><path d="${STAR_D}" fill="url(#${id})" stroke="${on ? '#c26a00' : '#4c5fae'}" stroke-width="7" stroke-linejoin="round"/></svg>`;
}
$$('path.sbstar').forEach((p) => p.setAttribute('d', STAR_D));

/* ================= LATAR: pita goresan warna-warni melayang ================= */
const bg = $('#bg'), bgc = bg.getContext('2d'); let BW = 0, BH = 0, BDPR = 1; const ribbons = []; const dots = [];
function bgSize() { BDPR = Math.min(window.devicePixelRatio || 1, 1.5); BW = innerWidth; BH = innerHeight; bg.width = BW * BDPR; bg.height = BH * BDPR; bgc.setTransform(BDPR, 0, 0, BDPR, 0, 0); }
(function () {
  const cols = ['#ff7ab6', '#7ff0ff', '#ffd23a', '#9f8bff', '#5ff0b0', '#ff9a5c'];
  const all = []; for (const c in HZ) HZ[c].strokes.forEach((s) => all.push(s));
  for (let i = 0; i < 16; i++) { let p = null; try { p = new Path2D(pick(all)); } catch (e) {} ribbons.push({ p, x: Math.random(), y: Math.random(), s: rnd(0.05, 0.11), r: rnd(0, 6.28), vr: rnd(-0.25, 0.25), vy: rnd(0.006, 0.018), c: pick(cols), a: rnd(0.16, 0.32) }); }
  for (let i = 0; i < 70; i++) dots.push({ x: Math.random(), y: Math.random(), r: rnd(0.6, 2), ph: rnd(0, 6.28), s: rnd(0.6, 2) });
})();
let bgLast = 0, bgSkip = false;
function bgDraw(t) {
  requestAnimationFrame(bgDraw); if (document.hidden) return; bgSkip = !bgSkip; if (bgSkip) return;
  const dt = Math.min(0.1, (t - (bgLast || t)) / 1000); bgLast = t; const tt = t / 1000;
  const g = bgc.createLinearGradient(0, 0, 0, BH); g.addColorStop(0, '#1a0c44'); g.addColorStop(0.55, '#2c1060'); g.addColorStop(1, '#3d1268');
  bgc.fillStyle = g; bgc.fillRect(0, 0, BW, BH);
  const rg = bgc.createRadialGradient(BW * 0.5, BH * 0.55, 0, BW * 0.5, BH * 0.55, Math.max(BW, BH) * 0.6); rg.addColorStop(0, 'rgba(255,120,200,.16)'); rg.addColorStop(1, 'rgba(255,120,200,0)'); bgc.fillStyle = rg; bgc.fillRect(0, 0, BW, BH);
  for (const d of dots) { bgc.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.35 * Math.sin(tt * d.s + d.ph)).toFixed(2) + ')'; bgc.beginPath(); bgc.arc(d.x * BW, d.y * BH, d.r, 0, 7); bgc.fill(); }
  const base = Math.min(BW, BH);
  for (const r of ribbons) {
    r.y -= r.vy * dt; r.r += r.vr * dt; if (r.y < -0.15) { r.y = 1.15; r.x = Math.random(); }
    if (!r.p) continue; const sc = r.s * base / 1024 * 3;
    bgc.save(); bgc.translate(r.x * BW, r.y * BH); bgc.rotate(r.r); bgc.scale(sc, -sc); bgc.translate(-512, -400); bgc.globalAlpha = r.a; bgc.fillStyle = r.c; bgc.fill(r.p); bgc.restore();
  }
  bgc.globalAlpha = 1;
}

/* ================= KONFETI ================= */
const fx = $('#fx'), fxc = fx.getContext('2d'); let conf = [], fxLast = performance.now();
function fxSize() { const r = Math.min(2, window.devicePixelRatio || 1); fx.width = innerWidth * r; fx.height = innerHeight * r; fxc.setTransform(r, 0, 0, r, 0, 0); }
function confetti(n, big) {
  const cols = ['#ffcb2e', '#38e8ff', '#ff5fa2', '#3ef0b0', '#ff8a1f', '#ffffff', '#8f7bff']; const W = innerWidth, H = innerHeight;
  for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, top = big && i % 3 === 0; conf.push({ x: top ? rnd(0, W) : (side < 0 ? -10 : W + 10), y: top ? -20 : H * rnd(0.45, 0.75), vx: top ? rnd(-60, 60) : -side * rnd(250, 720), vy: top ? rnd(80, 200) : -rnd(500, 1100), w: rnd(6, 12), h: rnd(9, 17), r: rnd(0, 6.28), vr: rnd(-9, 9), c: pick(cols), sh: Math.random() < 0.25, t: 0, ph: rnd(0, 6) }); }
}
function fxLoop() {
  requestAnimationFrame(fxLoop); const now = performance.now(); const dt = Math.min(0.05, (now - fxLast) / 1000); fxLast = now;
  const W = innerWidth, H = innerHeight; fxc.clearRect(0, 0, W, H); if (!conf.length) return;
  conf = conf.filter((p) => p.y < H + 40 && p.t < 6);
  for (const p of conf) { p.t += dt; p.vy += 900 * dt; p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.1 * dt); p.vy = Math.min(p.vy, 260); p.x += (p.vx + Math.sin(p.t * 6 + p.ph) * 40) * dt; p.y += p.vy * dt; p.r += p.vr * dt; fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.r); fxc.scale(Math.cos(p.t * 8 + p.ph), 1); fxc.fillStyle = p.c; if (p.sh) { fxc.beginPath(); fxc.arc(0, 0, p.w * 0.5, 0, 7); fxc.fill(); } else fxc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fxc.restore(); }
}
// percikan kilau kecil di atas papan tulis (DOM)
function sparkle(x, y, n = 10, cols = ['#ffd23a', '#fff', '#7ff0ff', '#ff7ab6']) {
  const host = $('#fxl'); if (!host) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i'); const a = rnd(0, 6.28), d = rnd(30, 80), sz = rnd(8, 16);
    s.style.cssText = `left:${x}px;top:${y}px;width:${sz}px;height:${sz}px;background:${pick(cols)}`;
    host.appendChild(s);
    s.animate([{ transform: 'translate(-50%,-50%) scale(0) rotate(0deg)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1) rotate(${rnd(90, 270)}deg)`, opacity: 1, offset: 0.6 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.2}px), calc(-50% + ${Math.sin(a) * d * 1.2 + 20}px)) scale(.3)`, opacity: 0 }], { duration: rnd(600, 900), easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => s.remove();
  }
}

/* ================= STATUS ================= */
// lives = kesempatan salah sebelum gagal (Mudah: gagal di salah ke-6, Sedang ke-3, Sulit ke-2)
// stars[m] = bintang bila salah m kali; slow = batas detik per goresan (lebih lama → bintang −1)
const TIERS = {
  mudah: { name: 'MUDAH', mult: 1, speed: 0.5, gap: 750, fx: true, nums: true, tutColor: '#7a3cff', lives: 6, stars: [3, 2, 2, 1, 1, 1], slow: 0, hint: 2 },
  sedang: { name: 'SEDANG', mult: 1.5, speed: 0.85, gap: 420, fx: true, nums: true, tutColor: '#7a3cff', lives: 3, stars: [3, 2, 1], slow: 4.5, hint: false },
  sulit: { name: 'SULIT', mult: 2, speed: 0.85, gap: 420, fx: false, nums: false, tutColor: '#2b2145', lives: 2, stars: [3, 2], slow: 3.5, hint: false }
};
const SESI = 5;
const G = { state: 'boot', tier: 'mudah', list: [], i: 0, stars: 0, score: 0, miss: 0, usedDemo: false, idle: 0, gen: 0, writer: null, demoWriter: null };
const ui = { hud: $('#hud'), play: $('#play'), sTitle: $('#sTitle'), sSel: $('#sSel'), banner: $('#banner'), pWin: $('#pWin'), pEnd: $('#pEnd'), pLose: $('#pLose') };
function setState(s) { G.state = s; G.idle = 0; document.body.dataset.state = s; }
const show = (el, on) => el.classList.toggle('off', !on);
const screen = (el, on) => el.classList.toggle('on', on);
function closePops() { [ui.pWin, ui.pEnd, ui.pLose].forEach((p) => p.classList.remove('on')); clearInterval(G.autoT); }
function hud() { $('#hTier').textContent = TIERS[G.tier].name; $('#hLv').textContent = (G.i + 1) + '/' + G.list.length; $('#hStar').textContent = G.stars; }

/* ================= PENULIS (HanziWriter) ================= */
const loader = (c, ok) => ok(HZ[c]);
function padSize() {
  const land = innerWidth / innerHeight >= 21 / 20;
  const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  const top = (Math.max(12, 0) + 62) * ui;
  const availH = innerHeight - top - (land ? 150 : 270) * ui;
  const availW = land ? innerWidth - clamp(innerWidth * 0.24, 220, 300) * ui - 110 : innerWidth - 28;
  return Math.round(clamp(Math.min(availW, availH, 560 * ui), 200, 760));
}
function makeWriter(it, opt) {
  const host = $('#writer'); host.innerHTML = '';
  const size = padSize(); $('#pad2').style.setProperty('--s', size + 'px');
  G.size = size; G.padding = Math.round(size * 0.06);
  return HanziWriter.create(host, it.c, {
    width: size, height: size, padding: G.padding, charDataLoader: loader, renderer: 'svg',
    showOutline: true, showCharacter: false, strokeColor: opt.color || '#2b2145', outlineColor: 'rgba(120,90,60,.2)', radicalColor: null,
    highlightColor: '#ffb020', drawingColor: '#7a3cff', drawingWidth: Math.max(14, size * 0.05), highlightCompleteColor: '#ffcb2e',
    strokeAnimationSpeed: opt.speed || 1, delayBetweenStrokes: 160, strokeHighlightSpeed: 2
  });
}
// titik akhir goresan (koordinat data → piksel papan)
function strokeEnd(ch, idx) {
  const m = HZ[ch].medians[idx]; const p = m[m.length - 1]; const s = (G.size - 2 * G.padding) / 1024;
  return [G.padding + p[0] * s, G.padding + (900 - p[1]) * s];
}
function dotsRender(done, n) { $('#dots').innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k < done ? 'ok' : k === done ? 'now' : ''}"></i>`).join(''); }

/* ================= LAYAR ================= */
function toTitle() {
  G.gen++; closePops(); setState('title'); stopWriters();
  screen(ui.sTitle, true); screen(ui.sSel, false); show(ui.hud, false); show(ui.play, false);
  music('hanzi-judul'); demoLoop(G.gen);
}
function toSelect() { G.gen++; closePops(); setState('select'); stopWriters(); screen(ui.sTitle, false); screen(ui.sSel, true); show(ui.hud, false); show(ui.play, false); music('hanzi-judul'); }
function stopWriters() { if (G.writer) { try { G.writer.cancelQuiz(); } catch (e) {} } G.writer = null; }
async function demoLoop(gen) {
  const host = $('#demoWriter'); if (!host) return;
  let k = Math.floor(Math.random() * INFO.length);
  while (gen === G.gen) {
    const it = INFO[k % INFO.length]; k += 1 + Math.floor(Math.random() * 3);
    $('#demoPic').innerHTML = gambarSvg(it.c, 'pic-svg'); $('#demoPy').textContent = it.py; $('#demoArti').textContent = it.en + ' · ' + it.id;
    $('#demoCard').classList.remove('hop'); void $('#demoCard').offsetWidth; $('#demoCard').classList.add('hop');
    host.innerHTML = ''; const s = Math.round(clamp(Math.min(innerWidth * 0.36, innerHeight * 0.34), 130, 300));
    const w = HanziWriter.create(host, it.c, { width: s, height: s, padding: 8, charDataLoader: loader, showOutline: true, showCharacter: false, strokeColor: '#2b2145', outlineColor: 'rgba(120,90,60,.22)', strokeAnimationSpeed: 1.6, delayBetweenStrokes: 120 });
    await wait(500); if (gen !== G.gen) return;
    await new Promise((r) => w.animateCharacter({ onComplete: r })); if (gen !== G.gen) return;
    await wait(1600);
  }
}
function startSession(tier) {
  G.gen++; closePops(); G.tier = tier; G.i = 0; G.stars = 0; G.score = 0;
  const pool = INFO.filter((x) => x.t === tier).slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  G.list = pool.slice(0, SESI); G.list.forEach(getVoice);
  screen(ui.sSel, false); screen(ui.sTitle, false); music('hanzi');
  startChar();
}
function strokePt(ch, idx, first) {
  const m = HZ[ch].medians[idx]; const p = first ? m[0] : m[m.length - 1]; const s = (G.size - 2 * G.padding) / 1024;
  return [G.padding + p[0] * s, G.padding + (900 - p[1]) * s];
}
function livesRender() {
  const T = TIERS[G.tier]; const left = T.lives - G.miss;
  $('#lives').innerHTML = Array.from({ length: T.lives }, (_, k) => `<i class="fa-solid fa-heart${k < left ? '' : ' habis'}"></i>`).join('');
  demoBtn();
}
// tombol Contoh redup kalau nyawa tinggal 1
function demoBtn() { const T = TIERS[G.tier]; $('#bDemo').classList.toggle('mati', T.lives - G.miss <= 1); }
function numBadge(ch, k) {
  const host = $('#fxl'); const [x, y] = strokePt(ch, k, true);
  const b = document.createElement('b'); b.className = 'nomor'; b.textContent = k + 1; b.style.left = x + 'px'; b.style.top = y + 'px'; host.appendChild(b);
  b.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: 'translate(-50%,-50%) scale(1.25)', offset: 0.6 }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
  return b;
}
function clearBadges() { $$('#fxl .nomor').forEach((b) => { b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = () => b.remove(); }); }
async function startChar(retry) {
  G.gen++; const gen = G.gen; closePops(); stopWriters(); setState('intro');
  const it = G.list[G.i]; const T = TIERS[G.tier]; G.miss = 0; G.usedDemo = false; G.done = 0;
  hud(); show(ui.hud, true); show(ui.play, true);
  $('#pic').innerHTML = gambarSvg(it.c, 'pic-svg'); $('#hzChar').innerHTML = charSvg(it.c, 'hz-svg'); $('#py').textContent = it.py; $('#en').textContent = it.en; $('#idn').textContent = it.id;
  $('#info').classList.remove('hop'); void $('#info').offsetWidth; $('#info').classList.add('hop');
  dotsRender(0, it.n); livesRender(); $('#tip2').innerHTML = ''; $('#fxl').innerHTML = '';
  $('#pad2').classList.remove('menang', 'gagal');
  G.writer = makeWriter(it, { color: T.tutColor, speed: T.speed });
  if (!retry) {
    $('#bn1').textContent = 'HURUF ' + (G.i + 1) + ' DARI ' + G.list.length + ' · ' + T.name; $('#bn2').innerHTML = 'Tulis: ' + charSvg(it.c, 'bn-hz', '#fff') + ' <span>' + it.id + '</span>';
    ui.banner.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.18 }, { opacity: 1, transform: 'scale(1)', offset: 0.3 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: 'translateY(-30px)' }], { duration: 1900, easing: 'ease-out' });
    sfx('muncul', { vol: 0.6 });
    await wait(700); if (gen !== G.gen) return;
  }
  say(it);
  await wait(retry ? 700 : 1100); if (gen !== G.gen) return;
  if (!(await tutorial(it, gen))) return;
  beginQuiz(it, gen);
}
// tutorial: goresan digambar satu per satu sesuai urutan (Mudah/Sedang: berwarna + nomor + kilau + bunyi; Sulit: hitam polos)
async function tutorial(it, gen) {
  const T = TIERS[G.tier]; const w = G.writer;
  setState('intro'); $('#tip2').innerHTML = 'Perhatikan urutan goresannya…';
  try { w.updateColor('strokeColor', T.tutColor, { duration: 0 }); } catch (e) {}
  w.hideCharacter(); await wait(250);
  for (let k = 0; k < it.n; k++) {
    if (gen !== G.gen) return false;
    if (T.nums) { numBadge(it.c, k); sfx('tap', { vol: 0.45, rate: 0.85 + k * 0.06 }); await wait(260); }
    await new Promise((r) => w.animateStroke(k, { onComplete: r }));
    if (gen !== G.gen) return false;
    if (T.fx) { const [x, y] = strokePt(it.c, k); sparkle(x, y, 12); sfx('bintang', { vol: 0.55, rate: 1 + k * 0.07 }); }
    dotsRender(k + 1, it.n);
    await wait(T.gap);
  }
  await wait(500); if (gen !== G.gen) return false;
  clearBadges(); w.hideCharacter(); await wait(350);
  try { w.updateColor('strokeColor', '#2b2145', { duration: 0 }); } catch (e) {}
  G.done = 0; dotsRender(0, it.n);
  return gen === G.gen;
}
function beginQuiz(it, gen) {
  const T = TIERS[G.tier]; setState('write'); G.t0 = performance.now();
  $('#tip2').innerHTML = `Sekarang giliranmu! Goresan <b>${G.done + 1}</b> dari ${it.n}`;
  G.writer.quiz({
    showHintAfterMisses: T.hint, markStrokeCorrectAfterMisses: false, leniency: 1.15, highlightOnComplete: true,
    onCorrectStroke: (d) => {
      if (gen !== G.gen) return; G.done = d.strokeNum + 1; G.idle = 0;
      sfx('tap', { vol: 0.85, rate: 0.9 + G.done * 0.06 }); sfx('bintang', { vol: 0.25, rate: 1.2 + G.done * 0.05 });
      const [x, y] = strokeEnd(it.c, d.strokeNum); sparkle(x, y, 9);
      dotsRender(G.done, it.n);
      if (G.done < it.n) $('#tip2').innerHTML = `Bagus! Goresan <b>${G.done + 1}</b> dari ${it.n}`;
    },
    onMistake: () => {
      if (gen !== G.gen) return; G.miss++; G.idle = 0; livesRender();
      const left = T.lives - G.miss;
      $('#pad2').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 260 });
      const h = $$('#lives i')[left]; if (h) h.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 400 });
      if (left <= 0) { sfx('salah', { vol: 0.7 }); fail(it, gen); return; }
      sfx('salah', { vol: 0.5 });
      $('#tip2').innerHTML = `Urutannya belum tepat. Sisa kesempatan <b>${left}</b>`;
    },
    onComplete: () => { if (gen !== G.gen) return; win(it, gen); }
  });
}
async function fail(it, gen) {
  G.gen++; setState('result'); try { G.writer.cancelQuiz(); } catch (e) {}
  $('#pad2').classList.add('gagal'); $('#tip2').innerHTML = '';
  await wait(700);
  $('#lMsg').innerHTML = `Nyawamu habis di huruf ${charSvg(it.c, 'l-hz', '#fff')}. Perhatikan contohnya, lalu coba sekali lagi!`;
  ui.pLose.classList.add('on'); jingle('jingle-gagal');
}
async function win(it, gen) {
  setState('celebrate'); dotsRender(it.n, it.n); $('#tip2').innerHTML = '';
  const T = TIERS[G.tier]; const secs = (performance.now() - G.t0) / 1000;
  $('#pad2').classList.add('menang'); sfx('koin', { vol: 0.9 }); sfx('kilau', { vol: 0.6, delay: 0.05 });
  sparkle(G.size / 2, G.size / 2, 26);
  await wait(450); if (gen !== G.gen) return;
  say(it);
  let stars = T.stars[Math.min(G.miss, T.stars.length - 1)];
  const slow = T.slow && secs > T.slow * it.n; if (slow) stars = Math.max(1, stars - 1);
  const pts = Math.round([0, 300, 600, 1000][stars] * T.mult);
  G.stars += stars; G.score += pts; hud(); G.lastSlow = slow;
  await wait(700); if (gen !== G.gen) return;
  showWin(it, stars, pts);
}
function countUp(el, to, dur = 900) { const t0 = performance.now(); let last = -1; const f = () => { const p = Math.min(1, (performance.now() - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('id-ID'); if (Math.floor(p * 12) !== last) { last = Math.floor(p * 12); if (p < 1) sfx('detak', { vol: 0.3, rate: 1 + p * 0.5 }); } if (p < 1) requestAnimationFrame(f); }; f(); }
function autoCount(el, sec, txt, fn) { clearInterval(G.autoT); let s = sec; el.textContent = txt(s); G.autoT = setInterval(() => { s--; if (s <= 0) { clearInterval(G.autoT); fn(); } else el.textContent = txt(s); }, 1000); }
function showWin(it, stars, pts) {
  setState('result');
  $('#wRib').textContent = stars === 3 ? 'SEMPURNA!' : stars === 2 ? 'HEBAT!' : 'BERHASIL!';
  $('#wChar').innerHTML = gambarSvg(it.c, 'w-pic') + '<div class="w-hz">' + charSvg(it.c, 'w-hz-svg') + '</div>';
  $('#wMsg').innerHTML = `<b>${it.py}</b> · ${it.en} · ${it.id}` + (stars < 3 ? `<br><small>${G.miss ? 'Salah ' + G.miss + 'x' : ''}${G.miss && G.lastSlow ? ' · ' : ''}${G.lastSlow ? 'Menulisnya agak lama' : ''}</small>` : '');
  const box = $('#wStars'); box.innerHTML = [0, 1, 2].map((i) => starSvg(i < stars)).join('');
  $('#wScore').textContent = '0';
  $('#bNext').innerHTML = G.i >= G.list.length - 1 ? '<i class="fa-solid fa-trophy"></i> LIHAT HASIL' : 'LANJUT <i class="fa-solid fa-arrow-right"></i>';
  ui.pWin.classList.add('on'); sfx('muncul', { vol: 0.6 }); jingle(stars === 3 ? 'jingle-sempurna' : 'jingle-menang');
  confetti(stars === 3 ? 140 : 90);
  [...box.children].forEach((s, i) => setTimeout(() => { s.classList.add('in'); if (i < stars) sfx('bintang', { vol: 0.8, rate: 1 + i * 0.18 }); }, 450 + i * 260));
  setTimeout(() => countUp($('#wScore'), pts), 600);
  autoCount($('#wAuto'), 9, (s) => 'Lanjut otomatis dalam ' + s + ' detik', () => $('#bNext').click());
}
function showEnd() {
  setState('end'); const tot = G.stars, T = TIERS[G.tier];
  const MX = G.list.length * 3;
  $('#eRank').textContent = tot >= MX ? 'Sempurna!' : tot >= Math.ceil(MX * 0.6) ? 'Hebat!' : 'Baik!'; $('#eStarN').textContent = tot;
  $('#eChars').innerHTML = G.list.map((it) => `<span>${charSvg(it.c, 'e-hz')}<small>${it.py}</small></span>`).join('');
  $('#eScore').textContent = '0';
  ui.pEnd.classList.add('on'); jingle('jingle-tamat'); confetti(220, true);
  setTimeout(() => countUp($('#eScore'), G.score, 1400), 700);
  clearInterval(G.autoT); $('#eAuto').innerHTML = '<i style="animation-duration:25s"></i>'; let s = 25; G.autoT = setInterval(() => { if (--s <= 0) { clearInterval(G.autoT); toTitle(); } }, 1000);
}

/* ================= TOMBOL ================= */
$('#bPlay').addEventListener('click', () => { sfx('pilih'); unlock(); toSelect(); });
$('#bSelBack').addEventListener('click', () => { sfx('klik'); toTitle(); });
$$('.card[data-tier]').forEach((c) => c.addEventListener('click', () => { sfx('pilih'); startSession(c.dataset.tier); }));
$('#bHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bNext').addEventListener('click', () => { if (!ui.pWin.classList.contains('on')) return; sfx('klik'); closePops(); if (G.i >= G.list.length - 1) { showEnd(); return; } G.i++; startChar(); });
$('#bRetry').addEventListener('click', () => { if (!ui.pLose.classList.contains('on')) return; sfx('klik'); closePops(); startChar(true); });
$('#bLoseMenu').addEventListener('click', () => { sfx('klik'); toSelect(); });
$('#bAgain').addEventListener('click', () => { sfx('pilih'); startSession(G.tier); });
$('#bEndMenu').addEventListener('click', () => { sfx('klik'); toSelect(); });
$('#bEndHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bSpeak').addEventListener('click', () => { const it = G.list[G.i]; if (it) say(it); });
// Contoh = memakai 1 nyawa (dihitung seperti 1 kesalahan); nyawa terakhir tidak bisa dipakai
$('#bDemo').addEventListener('click', async () => {
  if (G.state !== 'write' || !G.writer) return; const it = G.list[G.i]; const T = TIERS[G.tier];
  const left = T.lives - G.miss;
  if (left <= 1) { sfx('salah', { vol: 0.4 }); $('#bDemo').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 260 }); $('#tip2').innerHTML = 'Nyawa tinggal <b>1</b>, contoh tidak bisa dipakai'; return; }
  G.gen++; const gen = G.gen; G.usedDemo = true; G.miss++; sfx('klik');
  livesRender();
  const hh = $$('#lives i')[T.lives - G.miss]; if (hh) hh.animate([{ transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 450 });
  try { G.writer.cancelQuiz(); } catch (e) {}
  if (await tutorial(it, gen)) beginQuiz(it, gen);
});
$('#bRedo').addEventListener('click', () => {
  if (G.state !== 'write' || !G.writer) return; const it = G.list[G.i]; sfx('hapus'); try { G.writer.cancelQuiz(); } catch (e) {} G.writer.hideCharacter(); G.done = 0; dotsRender(0, it.n); G.gen++; beginQuiz(it, G.gen);
});
window.addEventListener('keydown', (e) => {
  G.idle = 0;
  if (e.key === 'Enter' && G.state === 'title') { e.preventDefault(); $('#bPlay').click(); }
  else if (e.key === 'Enter' && ui.pWin.classList.contains('on')) { e.preventDefault(); $('#bNext').click(); }
});
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { G.idle = 0; }, { passive: true }));
setInterval(() => { G.idle += 1; if ((G.state === 'write' && G.idle > 90) || (G.state === 'select' && G.idle > 40) || (ui.pLose.classList.contains('on') && G.idle > 45)) toTitle(); }, 1000);
// kembali ke portal dengan transisi
$$('a[href="games.html"]').forEach((a) => a.addEventListener('click', (e) => {
  if (!window.SBL) return; e.preventDefault(); sfx('klik'); AU.vol = 0;
  const r = a.getBoundingClientRect(); SBL.go('games.html#kembali', { name: 'Sedaya Games', icon: 'assets/img/ikon-portal.webp', tip: 'Kembali ke portal…', x: r.left + r.width / 2, y: r.top + r.height / 2 });
}));
// ukuran layar berubah saat menulis: papan dibuat ulang
let rsT = 0;
window.addEventListener('resize', () => { bgSize(); fxSize(); clearTimeout(rsT); rsT = setTimeout(() => { if (G.state === 'write') { const it = G.list[G.i]; stopWriters(); G.writer = makeWriter(it, { speed: TIERS[G.tier].speed }); G.done = 0; dotsRender(0, it.n); G.gen++; beginQuiz(it, G.gen); } }, 250); });

/* ================= MINI KARTU TINGKAT ================= */
$$('.card[data-tier] .gr').forEach((g) => { const it = INFO.filter((x) => x.t === g.closest('.card').dataset.tier)[0]; g.innerHTML = charSvg(it.c, 'card-hz', '#fff'); });

/* ================= MULAI ================= */
function titleIn() { const t = $('#sTitle'); t.classList.remove('masuk'); void t.offsetWidth; t.classList.add('masuk'); sfx('muncul', { vol: 0.5 }); }
window.addEventListener('sbl:masuk', titleIn);
setTimeout(() => { if (!$('#sTitle').classList.contains('masuk')) $('#sTitle').classList.add('masuk'); }, 12000);
bgSize(); fxSize(); requestAnimationFrame(bgDraw); requestAnimationFrame(fxLoop);
if (window.SBL) SBL.set(0.94, 'Menyiapkan kertas…');
toTitle();
setTimeout(() => { if (window.SBL) SBL.done(); else titleIn(); }, 120);
window.HZM = { G, INFO, startSession, toTitle, showEnd, say, get writer() { return G.writer; } };
