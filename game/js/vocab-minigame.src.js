/* VOCAB MASTER — tebak benda dalam bahasa Mandarin (Sedaya Bintang), untuk anak 2–6 tahun.
   Mesin dasar (jam, suara, renderer, partikel) sama dengan Astro Logic. Animasi memakai jam game (NOW) supaya bisa diuji per-frame (?debug=1). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DEBUG = /[?&]debug=1/.test(location.search);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const store = {
  get(k, d) { try { const v = localStorage.getItem('sbgame:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sbgame:' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ================= JAM & TWEEN ================= */
let NOW = 0;
const tweens = [];
const E = {
  lin: (p) => p,
  out: (p) => 1 - Math.pow(1 - p, 3),
  in: (p) => p * p * p,
  in2: (p) => p * p,
  io: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  back: (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
  el: (p) => (p === 0 || p === 1 ? p : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI) / 3) + 1)
};
function tween(dur, fn, ease = E.io) {
  return new Promise((res) => { const tw = { t0: NOW, dur: Math.max(dur, 1e-4), fn, ease, res }; tweens.push(tw); fn(0, 0); });
}
const wait = (d) => tween(d, () => {}, E.lin);
function stepTweens() {
  const list = tweens.slice();
  for (const tw of list) {
    const p = Math.min(1, (NOW - tw.t0) / tw.dur);
    tw.fn(tw.ease(p), p);
    if (p >= 1) { const i = tweens.indexOf(tw); if (i >= 0) tweens.splice(i, 1); tw.res(); }
  }
}
let GEN = 0; // naik setiap pindah layar → alur lama berhenti sendiri
function killAll() { tweens.length = 0; GEN++; }
const loops = new Set();

/* ================= SUARA ================= */
const AU = { ctx: null, master: null, bufs: {}, muted: store.get('mute', false), music: {}, cur: null, want: null, vol: 0.5, duck: 1, fadeTimer: 0 };
(function initAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    AU.ctx = new AC(); AU.master = AU.ctx.createGain(); AU.master.connect(AU.ctx.destination);
    AU.master.gain.value = AU.muted ? 0 : 1;
  } catch (e) { AU.ctx = null; }
  const S = window.SB_SFX || {};
  if (AU.ctx) for (const k in S) {
    try {
      const bin = atob(S[k]); const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      AU.ctx.decodeAudioData(u.buffer, (b) => { AU.bufs[k] = b; }, () => {});
    } catch (e) {}
  }
  const probe = document.createElement('audio');
  const ext = probe.canPlayType && probe.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
  for (const n of ['hanzi-judul', 'hanzi']) {
    const a = new Audio(); a.src = 'assets/audio/musik-' + n + '.' + ext; a.loop = true; a.preload = 'auto'; a.volume = 0; a.muted = AU.muted;
    AU.music[n] = a;
  }
})();
function sfx(name, o = {}) {
  if (!AU.ctx || AU.muted) return;
  const b = AU.bufs[name]; if (!b) return;
  try {
    const s = AU.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1;
    const g = AU.ctx.createGain(); g.gain.value = o.vol == null ? 1 : o.vol;
    s.connect(g); g.connect(AU.master); s.start(AU.ctx.currentTime + (o.delay || 0));
  } catch (e) {}
}
function jingle(name) {
  sfx(name, { vol: 0.95 });
  const b = AU.bufs[name]; const d = b ? b.duration : 2.5;
  AU.duck = 0.18; clearTimeout(AU.duckT); AU.duckT = setTimeout(() => { AU.duck = 1; }, d * 1000 - 200);
}
function music(name) { AU.want = name; startMusic(); }
function startMusic() {
  const el = AU.music[AU.want];
  if (!el || AU.muted) return;
  if (AU.cur !== AU.want) {
    const old = AU.music[AU.cur]; AU.cur = AU.want;
    if (old) old.dataset.out = '1';
    el.dataset.out = ''; try { el.currentTime = 0; } catch (e) {}
  }
  if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
}
// atur volume musik halus (fade & duck) dengan interval kecil (jalan juga saat tab mode uji)
setInterval(() => {
  for (const k in AU.music) {
    const a = AU.music[k]; const target = (!AU.muted && k === AU.cur && !a.dataset.out) ? AU.vol * AU.duck : 0;
    const v = a.volume + (target - a.volume) * 0.18;
    try { a.volume = clamp(Math.abs(target - v) < 0.004 ? target : v, 0, 1); } catch (e) {}
    if (a.dataset.out && a.volume <= 0.005 && !a.paused) a.pause();
  }
}, 40);
function unlockAudio() {
  if (AU.ctx && AU.ctx.state !== 'running') { try { AU.ctx.resume(); } catch (e) {} }
  if (AU.want) startMusic();
}
['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));
document.addEventListener('visibilitychange', () => {
  const el = AU.music[AU.cur];
  if (document.hidden) { if (el) el.pause(); } else if (el && !AU.muted) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
});
function setMute(m) {
  AU.muted = m; store.set('mute', m);
  if (AU.master) AU.master.gain.value = m ? 0 : 1;
  for (const k in AU.music) AU.music[k].muted = m;
  $$('.js-mute i').forEach((i) => { i.className = 'fa-solid ' + (m ? 'fa-volume-xmark' : 'fa-volume-high'); });
  if (!m) startMusic();
}
$$('.js-mute').forEach((b) => b.addEventListener('click', () => { setMute(!AU.muted); if (!AU.muted) sfx('klik'); }));
setMute(AU.muted);

/* ================= RENDERER & KAMERA ================= */
const MOBILE = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
let W = innerWidth, H = innerHeight;
let PR = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.5 : 1.75);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  window.sbErr && window.sbErr('Perangkat atau aplikasi ini tidak bisa menjalankan grafis 3D (WebGL). Coba buka di browser Chrome.');
  throw e;
}
renderer.setPixelRatio(PR);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
$('#scene').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 400);

// latar langit: gradasi biru tua → ungu
(function () {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#050a22'); gr.addColorStop(0.45, '#0b1238'); gr.addColorStop(1, '#1d0f44');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
})();

// cahaya
scene.add(new THREE.AmbientLight(0xdfe8ff, 0.55));
scene.add(new THREE.HemisphereLight(0xc4dcff, 0x3b2a74, 0.75));
const key = new THREE.DirectionalLight(0xffffff, 2.3);
key.position.set(5, 14, 8); key.castShadow = true;
key.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0xff8ad8, 1.1); rim.position.set(-8, 5, -10); scene.add(rim);
const rim2 = new THREE.DirectionalLight(0x6fe3ff, 0.8); rim2.position.set(9, 4, -6); scene.add(rim2);

// rig kamera (semua gerak kamera halus lewat target)
const rig = { tx: 0, ty: 0, tz: 0, dist: 18, pitch: 0.95, yaw: 0, shift: 0, shiftX: 0, fov: 42 };
const cg = { ...rig };
let camK = 3.2, shakeAmp = 0;
function camSnap() { Object.assign(rig, cg); }
function updateCam(dt) {
  const k = 1 - Math.exp(-dt * camK);
  for (const key2 in cg) rig[key2] += (cg[key2] - rig[key2]) * k;
  const cp = Math.cos(rig.pitch), sp = Math.sin(rig.pitch);
  camera.position.set(rig.tx + Math.sin(rig.yaw) * cp * rig.dist, rig.ty + sp * rig.dist, rig.tz + Math.cos(rig.yaw) * cp * rig.dist);
  camera.lookAt(rig.tx, rig.ty, rig.tz);
  if (shakeAmp > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shakeAmp; camera.position.y += (Math.random() - 0.5) * shakeAmp;
    shakeAmp *= Math.exp(-dt * 7);
  }
  camera.fov = rig.fov; camera.aspect = W / H;
  camera.setViewOffset(W, H, rig.shiftX, rig.shift, W, H);
  camera.updateProjectionMatrix();
}

/* ================= TEKSTUR KANVAS ================= */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function roundStarPts(n = 5, ro = 1, ri = 0.5, rot = Math.PI / 2) {
  const v = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro; const a = rot + (i * Math.PI) / n; v.push([Math.cos(a) * r, Math.sin(a) * r, i % 2 === 0]); }
  return v;
}
// jalur bintang membulat (dipakai untuk 3D dan SVG supaya bentuknya sama)
function roundStarPath(cb, ro = 1, ri = 0.5) {
  const v = roundStarPts(5, ro, ri);
  const L = v.length;
  for (let i = 0; i < L; i++) {
    const P = v[i], A = v[(i - 1 + L) % L], B = v[(i + 1) % L];
    const t = P[2] ? 0.3 : 0.16;
    const a = [P[0] + (A[0] - P[0]) * t, P[1] + (A[1] - P[1]) * t];
    const b = [P[0] + (B[0] - P[0]) * t, P[1] + (B[1] - P[1]) * t];
    if (i === 0) cb('M', a); else cb('L', a);
    cb('Q', [P[0], P[1]], b);
  }
  cb('Z');
}
function starSvgD(r = 50, ri = 0.52) {
  let d = '';
  roundStarPath((op, p, q) => {
    if (op === 'M' || op === 'L') d += op + (p[0] * r).toFixed(1) + ' ' + (-p[1] * r).toFixed(1);
    else if (op === 'Q') d += 'Q' + (p[0] * r).toFixed(1) + ' ' + (-p[1] * r).toFixed(1) + ' ' + (q[0] * r).toFixed(1) + ' ' + (-q[1] * r).toFixed(1);
    else d += 'Z';
  }, 1, ri);
  return d;
}
$$('path.sbstar').forEach((p) => p.setAttribute('d', starSvgD(50)));

const TX = {};
TX.glow = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
// atlas partikel 2x2: [0] titik cahaya, [1] kilau 4 sudut, [2] asap lembut, [3] bintang kecil
TX.atlas = canvasTex(256, 256, (g) => {
  // 0
  let gr = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  // 1 kilau
  g.save(); g.translate(192, 64);
  gr = g.createRadialGradient(0, 0, 0, 0, 0, 40); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
  g.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(0, -4, 0, -60); g.quadraticCurveTo(0, -4, 7, 0); g.closePath(); g.fill(); }
  g.restore();
  // 2 asap
  g.save(); g.translate(64, 192);
  for (let i = 0; i < 9; i++) {
    const x = Math.cos(i * 2.4) * 16 * (i % 3) / 2, y = Math.sin(i * 2.4) * 16 * (i % 3) / 2, r = 34 - (i % 3) * 6;
    gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  g.restore();
  // 3 bintang kecil
  g.save(); g.translate(192, 192); g.scale(54, -54);
  g.beginPath();
  roundStarPath((op, p, q) => { if (op === 'M') g.moveTo(p[0], p[1]); else if (op === 'L') g.lineTo(p[0], p[1]); else if (op === 'Q') g.quadraticCurveTo(p[0], p[1], q[0], q[1]); else g.closePath(); }, 1, 0.5);
  g.fillStyle = '#fff'; g.fill(); g.restore();
});
TX.ring = canvasTex(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.72, 'rgba(255,255,255,.0)'); gr.addColorStop(0.86, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});
TX.beam = canvasTex(64, 256, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,.9)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
});
function cloudTex(seed, cols) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return canvasTex(256, 256, (g) => {
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283, d = Math.pow(r(), 0.7) * 80, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.75, rad = 18 + r() * 46;
      const col = cols[Math.floor(r() * cols.length)];
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col.replace('A', (0.10 + r() * 0.12).toFixed(2))); gr.addColorStop(1, col.replace('A', '0'));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
  });
}

/* ================= PARTIKEL ================= */
class Particles {
  constructor(max, blending) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max); this.r = new Float32Array(max); this.f = new Float32Array(max);
    this.d = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rgba', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rot', new THREE.BufferAttribute(this.r, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('frame', new THREE.BufferAttribute(this.f, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: TX.atlas }, uScale: { value: 500 } },
      vertexShader: `attribute vec4 rgba; attribute float size; attribute float rot; attribute float frame; varying vec4 vC; varying float vR; varying float vF; uniform float uScale;
        void main(){ vC=rgba; vR=rot; vF=frame; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*uScale/max(.05,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC; varying float vR; varying float vF;
        void main(){ vec2 p=gl_PointCoord-.5; float c=cos(vR),s=sin(vR); p=vec2(c*p.x-s*p.y,s*p.x+c*p.y)+.5;
          if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) discard;
          vec2 uv=vec2((p.x+mod(vF,2.))*.5, 1.-(floor(vF/2.)+p.y)*.5); vec4 t=texture2D(map,uv);
          gl_FragColor=vec4(vC.rgb*t.rgb,vC.a*t.a); }`,
      transparent: true, depthWrite: false, blending
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 20; scene.add(this.pts);
    for (let i = 0; i < max; i++) this.d.push({ on: false });
  }
  spawn(o) {
    let k = this.d.findIndex((x) => !x.on); if (k < 0) k = Math.floor(Math.random() * this.max);
    const q = this.d[k];
    q.on = true; q.t = 0; q.life = o.life || 1; q.x = o.p.x; q.y = o.p.y; q.z = o.p.z;
    q.vx = o.v ? o.v.x : 0; q.vy = o.v ? o.v.y : 0; q.vz = o.v ? o.v.z : 0; q.g = o.g || 0; q.drag = o.drag || 0;
    q.s0 = o.s0 || 0.3; q.s1 = o.s1 == null ? q.s0 : o.s1; q.a0 = o.a0 == null ? 1 : o.a0; q.a1 = o.a1 == null ? 0 : o.a1;
    q.col = o.c || [1, 1, 1]; q.rot = o.rot == null ? Math.random() * 6.28 : o.rot; q.spin = o.spin || 0; q.f = o.f || 0; q.tw = o.tw || 0;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const q = this.d[i];
      if (!q.on) { this.s[i] = 0; continue; }
      q.t += dt; const p = q.t / q.life;
      if (p >= 1) { q.on = false; this.s[i] = 0; continue; }
      const dr = Math.exp(-q.drag * dt); q.vx *= dr; q.vy *= dr; q.vz *= dr; q.vy -= q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.spin * dt;
      this.p[i * 3] = q.x; this.p[i * 3 + 1] = q.y; this.p[i * 3 + 2] = q.z;
      let a = lerp(q.a0, q.a1, p); if (p < 0.08) a *= p / 0.08;
      if (q.tw) a *= 0.6 + 0.4 * Math.sin(q.t * q.tw);
      this.c.set([q.col[0], q.col[1], q.col[2], a], i * 4);
      this.s[i] = lerp(q.s0, q.s1, E.out(p)); this.r[i] = q.rot; this.f[i] = q.f;
    }
    const g = this.pts.geometry;
    for (const k of ['position', 'rgba', 'size', 'rot', 'frame']) g.attributes[k].needsUpdate = true;
    this.mat.uniforms.uScale.value = (H * PR) / (2 * Math.tan(THREE.MathUtils.degToRad(rig.fov) / 2));
  }
}
const FXA = new Particles(MOBILE ? 260 : 380, THREE.AdditiveBlending);
const FXN = new Particles(MOBILE ? 90 : 140, THREE.NormalBlending);
const GOLD = [1, 0.8, 0.25], CYAN = [0.4, 0.92, 1], PINK = [1, 0.45, 0.75], WHITE = [1, 1, 1], MINT = [0.35, 1, 0.75];
function burst(pos, n, o = {}) {
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - u * u), sp = rnd(o.sp0 || 2, o.sp1 || 6);
    const v = new THREE.Vector3(Math.cos(a) * s * sp, (o.up || 0) + Math.abs(u) * sp * (o.upk || 1), Math.sin(a) * s * sp);
    (o.sys || FXA).spawn({ p: pos, v, g: o.g == null ? 6 : o.g, drag: o.drag == null ? 1.6 : o.drag, life: rnd(o.l0 || 0.6, o.l1 || 1.2), s0: rnd(o.s0 || 0.25, o.s1 || 0.5), s1: o.se || 0.05, c: o.cols ? pick(o.cols) : (o.c || GOLD), f: o.f == null ? 1 : (Array.isArray(o.f) ? pick(o.f) : o.f), spin: rnd(-6, 6), tw: o.tw || 0 });
  }
}
function puff(pos, n = 7, col = [0.85, 0.85, 1], spread = 1.2) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rnd(-0.2, 0.2);
    FXN.spawn({ p: new THREE.Vector3(pos.x + Math.cos(a) * 0.25, pos.y + 0.08, pos.z + Math.sin(a) * 0.25), v: new THREE.Vector3(Math.cos(a) * spread * rnd(0.8, 1.3), rnd(0.2, 0.7), Math.sin(a) * spread * rnd(0.8, 1.3)), drag: 3.2, g: -0.4, life: rnd(0.45, 0.7), s0: rnd(0.35, 0.5), s1: rnd(0.8, 1.1), a0: 0.75, a1: 0, c: col, f: 2, spin: rnd(-1, 1) });
  }
}
// gelombang kejut & kilatan
const waves = [];
function shockwave(pos, color = 0xffd34d, size = 4.5, dur = 0.55) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TX.ring, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.renderOrder = 15; scene.add(m);
  tween(dur, (e, p) => { const s = 0.3 + e * size; m.scale.set(s, s, 1); m.material.opacity = 1 - p; }, E.out).then(() => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
}
function glowFlash(pos, color = 0xfff1b0, size = 5, dur = 0.45) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.copy(pos); s.renderOrder = 16; scene.add(s);
  tween(dur, (e, p) => { const k = 0.4 + e * size; s.scale.set(k, k, 1); s.material.opacity = 1 - p * p; }, E.out).then(() => { scene.remove(s); s.material.dispose(); });
}
function screenFlash(a = 0.55, dur = 0.35) { const f = $('#flash'); f.animate([{ opacity: a }, { opacity: 0 }], { duration: dur * 1000, easing: 'ease-out' }); }
function vignette() { $('#vig').animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 1100, easing: 'ease-out' }); }

/* ================= MODEL 3D ================= */
const loader = new GLTFLoader();

/* ================= BINTANG (dibuat sendiri, bentuk membulat) ================= */
const STAR_GEO = (function () {
  const sh = new THREE.Shape();
  roundStarPath((op, p, q) => { if (op === 'M') sh.moveTo(p[0], p[1]); else if (op === 'L') sh.lineTo(p[0], p[1]); else if (op === 'Q') sh.quadraticCurveTo(p[0], p[1], q[0], q[1]); }, 1, 0.52);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.14, bevelSegments: 6, curveSegments: 10 });
  g.center(); g.computeVertexNormals(); return g;
})();
const STAR_MAT = new THREE.MeshStandardMaterial({ color: 0xffc423, emissive: 0xff9a00, emissiveIntensity: 0.55, roughness: 0.26, metalness: 0.18 });
function makeStar(scale = 0.5) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(STAR_GEO, STAR_MAT); m.scale.setScalar(scale); m.castShadow = true; g.add(m);
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0xffc847, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
  h.scale.setScalar(scale * 4.6); g.add(h);
  g.userData.mesh = m; g.userData.halo = h; return g;
}

/* =====================================================================
   VOCAB MASTER v3 — 3 pulau × 6 benda. Tiap pulau: kenalan (narator) →
   siap? (ulangi / mulai, otomatis 5 dtk) → 4 tebakan → bonus "Tangkap!" →
   hasil pulau (bintang + bonus; ulangi / lanjut / menu).
   Model: Kenney Food Kit & Car Kit, Quaternius (hewan), Kenney Nature (CC0).
   ===================================================================== */
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
const V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);

/* ---------- data kata (hanya kata benda) ---------- */
const WORDS = {
  pingguo: { hz: '苹果', py: 'píngguǒ', id: 'apel', m: 'apple', s: 1.35 },
  xiangjiao: { hz: '香蕉', py: 'xiāngjiāo', id: 'pisang', m: 'banana', s: 1.55, ry: 0.3 },
  huluobo: { hz: '胡萝卜', py: 'húluóbo', id: 'wortel', m: 'carrot', s: 1.7 },
  dangao: { hz: '蛋糕', py: 'dàngāo', id: 'kue', m: 'cake', s: 1.5 },
  bingqilin: { hz: '冰淇淋', py: 'bīngqílín', id: 'es krim', m: 'ice_cream', s: 1.6 },
  hanbao: { hz: '汉堡', py: 'hànbǎo', id: 'burger', m: 'burger', s: 1.4 },
  gou: { hz: '狗', py: 'gǒu', id: 'anjing', m: 'pug', s: 1.55 },
  qingwa: { hz: '青蛙', py: 'qīngwā', id: 'katak', m: 'frog', s: 1.55 },
  yu: { hz: '鱼', py: 'yú', id: 'ikan', m: 'fish', s: 1.55, ry: 0.9 },
  pangxie: { hz: '螃蟹', py: 'pángxiè', id: 'kepiting', m: 'crab', s: 1.45 },
  mifeng: { hz: '蜜蜂', py: 'mìfēng', id: 'lebah', m: 'bee', s: 1.35 },
  lu: { hz: '鹿', py: 'lù', id: 'rusa', m: 'deer', s: 1.9, ry: 0.5 },
  qiche: { hz: '汽车', py: 'qìchē', id: 'mobil', m: 'sedan', s: 1.85, ry: 0.55 },
  chuzuche: { hz: '出租车', py: 'chūzūchē', id: 'taksi', m: 'taxi', s: 1.85, ry: 0.55 },
  jingche: { hz: '警车', py: 'jǐngchē', id: 'mobil polisi', m: 'police_car', s: 1.85, ry: 0.55 },
  xiaofangche: { hz: '消防车', py: 'xiāofángchē', id: 'mobil pemadam', m: 'firetruck', s: 1.95, ry: 0.55 },
  jiuhuche: { hz: '救护车', py: 'jiùhùchē', id: 'ambulans', m: 'ambulance', s: 1.95, ry: 0.55 },
  tuolaji: { hz: '拖拉机', py: 'tuōlājī', id: 'traktor', m: 'tractor', s: 1.75, ry: 0.55 }
};
const ZONES = [
  { key: 'makan', name: 'Pulau Makanan', words: ['pingguo', 'xiangjiao', 'huluobo', 'dangao', 'bingqilin', 'hanbao'], pos: v3(0, 0, 0), grass: ['#7fd35c', '#72c851', '#8edc66'], seed: 1.3 },
  { key: 'hewan', name: 'Pulau Hewan', words: ['gou', 'qingwa', 'yu', 'pangxie', 'mifeng', 'lu'], pos: v3(42, 3, -16), grass: ['#6fcb57', '#62bd4c', '#7fd662'], seed: 2.7 },
  { key: 'kota', name: 'Pulau Kendaraan', words: ['qiche', 'chuzuche', 'jingche', 'xiaofangche', 'jiuhuche', 'tuolaji'], pos: v3(84, -1, -2), grass: ['#86d05e', '#79c455', '#93da6a'], seed: 4.1 }
];
const RONDE = 4; // tebakan per pulau (selain bonus)
const BONUS_TARGET = 5; // tangkap minimal 5 di bonus = +1 bintang

/* ---------- narator (Google AI Studio). Tanpa file suara: teks tetap tampil, alur tetap jalan ---------- */
const VO_TXT = {
  'n-p1': 'Pulau Makanan!', 'n-p2': 'Pulau Hewan!', 'n-p3': 'Pulau Kendaraan!',
  'n-yuk': 'Yuk, kenalan dulu!', 'n-ini': 'Ini…', 'n-dan': 'Dan ini…', 'n-siap': 'Sudah kenal semua? Ayo, kita mulai!',
  'n-cari': 'Sekarang, cari benda ini…', 'n-apa': 'Ini namanya apa, ya?',
  'n-keren': 'Wih, keren!', 'n-hebat': 'Hebat!', 'n-pintar': 'Pintar sekali!', 'n-lagi': 'Hmm, coba lagi, ya!',
  'n-bonus': 'Bonus! Tangkap semua yang ini…', 'n-bonus-ok': 'Wih, keren! Banyak sekali yang kamu tangkap!',
  'n-sempurna': 'Sempurna!', 'n-keren2': 'Keren!', 'n-latihan': 'Yuk, latihan lagi!', 'n-selesai': 'Semua pulau selesai!',
  'z-taibangle': '太棒了！', 'z-zhenbang': '真棒！', 'z-henhao': '很好！'
};
const PRAISE = [['n-keren', 'z-taibangle'], ['n-hebat', 'z-zhenbang'], ['n-pintar', 'z-henhao']];
const VO_HAS = window.VM_VO || {};
const VO_A = {}; let VO_CUR = null;
function voStop() { if (VO_CUR) { const c = VO_CUR; VO_CUR = null; try { c.a.pause(); } catch (e) {} c.done(false); } }
function voPlay(key) {
  return new Promise((res) => {
    voStop();
    if (AU.muted || !VO_HAS[key]) { res(false); return; }
    let a = VO_A[key]; if (!a) { a = VO_A[key] = new Audio('assets/audio/vocab/vo/' + key + '.mp3'); a.preload = 'auto'; }
    let fin = false; const done = (ok) => { if (fin) return; fin = true; clearTimeout(t); a.onended = a.onerror = null; if (VO_CUR && VO_CUR.a === a) VO_CUR = null; AU.duck = 1; res(ok); };
    const t = setTimeout(() => done(true), 7000);
    a.onended = () => done(true); a.onerror = () => done(false); VO_CUR = { a, done };
    try { a.currentTime = 0; a.volume = 1; AU.duck = 0.3; const p = a.play(); if (p && p.catch) p.catch(() => done(false)); } catch (e) { done(false); }
  });
}
function caption(t) { if (!t) { ui.cap.classList.remove('on'); return; } ui.cap.textContent = t; ui.cap.classList.add('on'); clearTimeout(caption.t); caption.t = setTimeout(() => ui.cap.classList.remove('on'), Math.max(1800, t.length * 90)); }
// mainkan beberapa suara berurutan; opsi stop() untuk menghentikan di tengah
async function say(keys, o = {}) {
  const gen = GEN;
  for (const k of keys) {
    if (gen !== GEN || (o.stop && o.stop())) return;
    if (k[0] === 'n') caption(VO_TXT[k]);
    const ok = await voPlay(k);
    if (!ok) { const d = k[0] === 'n' ? Math.min(1.7, 0.45 + (VO_TXT[k] || '').length * 0.045) : k[0] === 'i' ? 0.6 : 0.8; for (let t = 0; t < d && !(o.stop && o.stop()); t += 0.05) await wait(0.05); }
    await wait(o.gap ?? 0.08);
  }
}
const speakWord = (w) => voPlay('z-' + w);

/* ---------- suasana siang ---------- */
(function () {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#3a9fe8'); gr.addColorStop(0.45, '#86ccff'); gr.addColorStop(0.78, '#d4efff'); gr.addColorStop(1, '#fff3de');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
})();
scene.fog = new THREE.Fog(0xcfeeff, 48, 150);
scene.traverse((o) => {
  if (o.isAmbientLight) o.intensity = 0.45;
  if (o.isHemisphereLight) { o.color.set('#e6f4ff'); o.groundColor.set('#7fb069'); o.intensity = 1.1; }
});
key.color.set('#fff1d8'); key.intensity = 2.5; rim.color.set('#ffffff'); rim.intensity = 0.35; rim2.color.set('#bfe7ff'); rim2.intensity = 0.4;
renderer.toneMappingExposure = 1.05;
const sh = key.shadow.camera; sh.left = -9; sh.right = 9; sh.top = 9; sh.bottom = -9; sh.near = 1; sh.far = 60; sh.updateProjectionMatrix();
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;

/* ---------- awan ---------- */
function cloudTexV(seed) {
  return canvasTex(256, 128, (x, w, h) => {
    for (let i = 0; i < 14; i++) {
      const cx = w * (0.18 + 0.64 * ((i * 0.618 + seed) % 1)), cy = h * (0.55 + Math.sin(i * 1.7 + seed) * 0.12), r = h * (0.22 + ((i * 0.37 + seed) % 1) * 0.2);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.6, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    }
  });
}
const CLOUDT = [cloudTexV(0.13), cloudTexV(0.51), cloudTexV(0.87)];
const clouds = [];
for (let i = 0; i < (MOBILE ? 20 : 30); i++) {
  const low = i % 4 === 0;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: CLOUDT[i % 3], transparent: true, opacity: low ? rnd(0.85, 1) : rnd(0.7, 0.95), depthWrite: false, fog: false }));
  const k = low ? rnd(22, 34) : rnd(10, 22); s.scale.set(k, k * 0.5, 1);
  s.position.set(rnd(-45, 130), low ? rnd(-16, -10) : rnd(-8, 16), low ? rnd(-40, 20) : rnd(-70, -22)); s.userData.v = rnd(0.25, 0.7); s.renderOrder = -2;
  scene.add(s); clouds.push(s);
}
// matahari lembut
const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#fff4c8', transparent: true, opacity: 0.85, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
sun.scale.setScalar(26); sun.position.set(30, 30, -70); sun.renderOrder = -3; scene.add(sun);

/* ---------- model ---------- */
const TEXL = new THREE.TextureLoader(); const TEXC = {};
function texFor(f) {
  if (!TEXC[f]) { const t = TEXL.load('assets/vocab/' + f); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; TEXC[f] = t; }
  return TEXC[f];
}
const texPreload = () => Promise.all(['tex-95c80a15.png', 'tex-08e404fd.png'].map((f) => new Promise((ok) => { const t = texFor(f); if (t.image && t.image.complete) ok(); else { const im = new Image(); im.onload = im.onerror = () => ok(); im.src = 'assets/vocab/' + f; } })));
const MCACHE = {};
function prepModel(root) {
  root.traverse((o) => {
    if (!o.isMesh) return; const m = o.material; const f = m.userData && m.userData.tex;
    o.material = new THREE.MeshStandardMaterial({ map: f ? texFor(f) : null, color: m.color ? m.color.clone() : 0xffffff, roughness: 0.66, metalness: 0, side: m.side });
    o.castShadow = true; o.receiveShadow = true;
  });
}
function parseModel(name) {
  if (!MCACHE[name]) MCACHE[name] = new Promise((ok, bad) => {
    const b64 = (window.VB_GLB || {})[name]; if (!b64) { bad(new Error('Model tidak ditemukan: ' + name)); return; }
    const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    loader.parse(buf.buffer, '', (g) => { prepModel(g.scene); ok(g); }, bad);
  });
  return MCACHE[name];
}
const mixers = new Set();
async function makeObj(name, size) {
  const g = await parseModel(name); const inst = skClone(g.scene); const holder = new THREE.Group(); const box = new THREE.Group(); holder.add(box); box.add(inst);
  let mx = null, idle = null;
  if (g.animations.length) {
    mx = new THREE.AnimationMixer(inst); const nm = (a) => a.name.split('|').pop();
    const ic = g.animations.find((a) => /idle/i.test(nm(a))) || g.animations[0];
    idle = mx.clipAction(ic); idle.play(); mx.update(0.01);
  }
  inst.updateMatrixWorld(true); inst.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
  let b = new THREE.Box3().setFromObject(inst, true); const sz = b.getSize(v3()); inst.scale.multiplyScalar(size / Math.max(sz.x, sz.y, sz.z));
  inst.updateMatrixWorld(true); inst.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
  b = new THREE.Box3().setFromObject(inst, true); const c = b.getCenter(v3()); inst.position.x -= c.x; inst.position.z -= c.z; inst.position.y -= b.min.y;
  holder.userData = { box, inst, h: b.max.y - b.min.y };
  if (mx) { idle.time = rnd(0, idle.getClip().duration); holder.userData.mixer = mx; holder.userData.clips = g.animations; holder.userData.idle = idle; mixers.add(mx); }
  return holder;
}
function playOnce(o, re) {
  const u = o.userData; if (!u.mixer) return false; const clip = u.clips.find((a) => re.test(a.name)); if (!clip) return false;
  const a = u.mixer.clipAction(clip); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.fadeIn(0.1); a.play(); u.idle && u.idle.fadeOut(0.1);
  setTimeout(() => { a.fadeOut(0.25); u.idle && u.idle.reset().fadeIn(0.25).play(); }, Math.min(1300, clip.duration * 1000));
  return true;
}
function dropObj(o) { if (!o) return; if (o.userData.mixer) mixers.delete(o.userData.mixer); if (o.parent) o.parent.remove(o); }

/* ---------- dekorasi alam: warna dibuat lebih alami (asal: pastel) ---------- */
const GREENS = ['#5fbf4b', '#52b043', '#6fcd57', '#48a23f'];
async function decor(name, size, kind, vary = true) {
  const o = await makeObj(name, size);
  o.traverse((m) => {
    if (!m.isMesh) return; const mat = m.material.clone(); m.material = mat; if (mat.map) return;
    const hsl = {}; mat.color.getHSL(hsl); const h = hsl.h * 360;
    if (kind === 'rock') mat.color.set(h > 60 && h < 200 && hsl.s > 0.12 ? pick(GREENS) : pick(['#a7adb7', '#989fab', '#b3b8c0']));
    else if (h >= 70 && h <= 200) mat.color.set(pick(GREENS));
    else if ((h >= 330 || h <= 18) && hsl.s > 0.18) mat.color.set(kind === 'flower' ? pick(['#ff5d7a', '#ffcc33', '#ff8ad8', '#ffffff', '#ff8a3a']) : '#e9474a');
    else if (h > 18 && h < 70) mat.color.set(kind === 'mush' ? '#f4eee3' : kind === 'fence' ? '#b5824f' : pick(['#9a6743', '#8b5c3b']));
    if (vary) mat.color.offsetHSL(rnd(-0.015, 0.015), 0, rnd(-0.04, 0.04));
  });
  return o;
}

/* ---------- pulau melayang alami (garis pantai tidak bulat, tebing berlapis) ---------- */
function shapeFn(sd) { return (th) => 1 + 0.085 * Math.sin(2 * th + sd * 1.3) + 0.06 * Math.sin(3 * th + sd * 2.1) + 0.035 * Math.sin(5 * th + sd * 0.7) + 0.018 * Math.sin(9 * th + sd); }
const R0 = 6.4;
function heightAt(Z, x, z) {
  const r = Math.hypot(x, z), th = Math.atan2(z, x); const R = R0 * shapeFn(Z.seed)(th); const f = r / R;
  if (f < 0.6) return 0; const k = (f - 0.6) / 0.4;
  return k * k * (0.22 * Math.sin(th * 3 + Z.seed) + 0.12) - (f > 0.94 ? (f - 0.94) * 1.4 : 0);
}
function buildTerrain(Z) {
  const NS = 84, NR = 10; const S = shapeFn(Z.seed); const pos = [], col = [];
  const gA = new THREE.Color(Z.grass[0]), gB = new THREE.Color(Z.grass[1]), gC = new THREE.Color(Z.grass[2]), tmp = new THREE.Color();
  const P = (i, j) => { const th = (j % NS) / NS * Math.PI * 2; const R = R0 * S(th) * (i / NR); const x = Math.cos(th) * R, z = Math.sin(th) * R; return [x, heightAt(Z, x, z), z]; };
  const tri = (a, b, c, cc) => { pos.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b); };
  const gcol = (x, z) => { const n = Math.sin(x * 0.9 + Z.seed) * Math.cos(z * 0.8 - Z.seed) + Math.sin(x * 2.3 + z * 1.7) * 0.35; tmp.copy(n > 0.45 ? gC : n < -0.35 ? gB : gA); tmp.offsetHSL(0, 0, rnd(-0.018, 0.018)); return tmp.clone(); };
  for (let j = 0; j < NS; j++) { const a = [0, 0, 0], b = P(1, j + 1), c = P(1, j); tri(a, b, c, gcol((b[0] + c[0]) / 3, (b[2] + c[2]) / 3)); }
  for (let i = 1; i < NR; i++) for (let j = 0; j < NS; j++) {
    const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j); const cc = gcol((a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    tri(a, b, c, cc); tri(a, c, d, cc);
  }
  // tebing: bibir rumput lalu lapisan tanah & batu yang mengecil ke bawah (bentuk tidak rata)
  const L = [[0, 1, '#4f9a3c'], [0.3, 1.0, '#4f9a3c'], [0.7, 0.97, '#a8794c'], [1.35, 0.9, '#986b42'], [2.15, 0.78, '#8b8079'], [3.0, 0.62, '#7d726b'], [3.9, 0.43, '#70655f'], [4.7, 0.24, '#655a55'], [5.4, 0.07, '#5d5350']];
  const rings = L.map(([d, k], li) => { const out = []; for (let j = 0; j < NS; j++) { const th = j / NS * Math.PI * 2; const jr = li < 2 ? 1 : 1 + Math.sin(j * 1.7 + li * 2.3 + Z.seed) * 0.06 + rnd(-0.035, 0.035); const R = R0 * S(th) * k * jr; const x = Math.cos(th) * R, z = Math.sin(th) * R; const y = li === 0 ? heightAt(Z, x, z) : -d + (li < 2 ? heightAt(Z, x, z) * 0.6 : rnd(-0.14, 0.14) + (li === L.length - 1 ? -Math.max(0, Math.sin(j * 0.9 + Z.seed)) * 1.1 : 0)); out.push([x, y, z]); } return out; });
  for (let li = 0; li < L.length - 1; li++) {
    const cc = new THREE.Color(L[li + 1][2]);
    for (let j = 0; j < NS; j++) { const a = rings[li][j], b = rings[li][(j + 1) % NS], c = rings[li + 1][(j + 1) % NS], d = rings[li + 1][j]; const c2 = cc.clone().offsetHSL(0, 0, rnd(-0.025, 0.025)); tri(a, c, b, c2); tri(a, d, c, c2); }
  }
  const last = rings[L.length - 1]; const tip = [0, -L[L.length - 1][0] - 0.6, 0]; const tc = new THREE.Color('#574d4a');
  for (let j = 0; j < NS; j++) tri(last[j], tip, last[(j + 1) % NS], tc);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })); m.receiveShadow = true; m.castShadow = false; return m;
}
function stripeTex(a, b) { return canvasTex(64, 16, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 8, 0, 8, h); } }); }
function marketStall() {
  const g = new THREE.Group(); const wood = new THREE.MeshStandardMaterial({ color: '#a36d43', roughness: 0.85 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.0), wood); top.position.y = 0.85; g.add(top);
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.12), new THREE.MeshStandardMaterial({ color: '#c78a52', roughness: 0.85 })); front.position.set(0, 0.42, 0.44); g.add(front);
  for (const x of [-1.12, 1.12]) for (const z of [-0.42, 0.42]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.1), wood); p.position.set(x, 1.0, z); g.add(p); }
  const aw = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 1.35), new THREE.MeshStandardMaterial({ map: stripeTex('#ff5a5f', '#ffffff'), roughness: 0.8 })); aw.position.set(0, 2.05, 0.12); aw.rotation.x = 0.22; g.add(aw);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 0.06), new THREE.MeshStandardMaterial({ map: stripeTex('#ff5a5f', '#ffffff'), roughness: 0.8 })); fr.position.set(0, 1.88, 0.8); g.add(fr);
  const fc = ['#ff6b4a', '#ffd23a', '#7bd35a', '#ff9a3a']; for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: fc[i % 4], roughness: 0.5 })); b.position.set(-0.95 + i * 0.27, 1.01, rnd(-0.2, 0.2)); g.add(b); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g;
}
function pond() {
  const g = new THREE.Group(); const sh2 = new THREE.Shape(); const N = 28;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; const r = 1.35 * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5)); const x = Math.cos(a) * r * 1.25, y = Math.sin(a) * r; i ? sh2.lineTo(x, y) : sh2.moveTo(x, y); }
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(sh2), new THREE.MeshStandardMaterial({ color: '#c9b48a', roughness: 1 })); rim.rotation.x = -Math.PI / 2; rim.scale.setScalar(1.12); rim.position.y = 0.012; g.add(rim);
  const w = new THREE.Mesh(new THREE.ShapeGeometry(sh2), new THREE.MeshStandardMaterial({ color: '#3fb6f0', roughness: 0.15, metalness: 0.1, emissive: '#0a4d7a', emissiveIntensity: 0.25 })); w.rotation.x = -Math.PI / 2; w.position.y = 0.03; g.add(w); g.userData.water = w;
  for (const [x, z, s] of [[-0.6, 0.3, 0.32], [0.5, -0.4, 0.26], [0.9, 0.5, 0.22]]) { const l = new THREE.Mesh(new THREE.CircleGeometry(s, 16, 0.4, Math.PI * 1.8), new THREE.MeshStandardMaterial({ color: '#5cbf4b', roughness: 0.7 })); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.045, z); g.add(l); }
  w.receiveShadow = true; rim.receiveShadow = true; return g;
}
function roadArc() {
  const g = new THREE.Group(); const a0 = Math.PI * 0.08, a1 = Math.PI * 0.92; // busur di belakang pulau (z negatif)
  const road = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.75, 64, 1, a0, a1 - a0), new THREE.MeshStandardMaterial({ color: '#545a68', roughness: 0.9 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.02; road.receiveShadow = true; g.add(road);
  const edgeM = new THREE.MeshStandardMaterial({ color: '#e9edf3', roughness: 0.7 });
  for (const r of [3.62, 4.73]) { const e = new THREE.Mesh(new THREE.RingGeometry(r - 0.04, r + 0.04, 64, 1, a0, a1 - a0), edgeM); e.rotation.x = -Math.PI / 2; e.position.y = 0.03; g.add(e); }
  const dash = new THREE.MeshStandardMaterial({ color: '#ffd23a', roughness: 0.6 });
  for (let a = a0 + 0.06; a < a1 - 0.05; a += 0.13) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.015, 0.07), dash); const r = 4.18; d.position.set(Math.cos(a) * r, 0.035, -Math.sin(a) * r); d.rotation.y = a + Math.PI / 2; g.add(d); }
  return g;
}
function cone() {
  const g = new THREE.Group(); const o = new THREE.MeshStandardMaterial({ color: '#ff7a1f', roughness: 0.6 }), w = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), o); b.position.y = 0.03; g.add(b);
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 14), o); c.position.y = 0.33; g.add(c);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.09, 14), w); s.position.y = 0.3; g.add(s);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return g;
}
function rock(s) {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: pick(['#a3a9b2', '#9299a4', '#adb2ba']), flatShading: true, roughness: 0.95 });
  const n = s > 0.7 ? 3 : 2;
  for (let i = 0; i < n; i++) { const geo = new THREE.DodecahedronGeometry(s * (i ? rnd(0.3, 0.45) : 0.55), 0); const p = geo.attributes.position; for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * rnd(0.85, 1.15), p.getY(k) * rnd(0.6, 0.85), p.getZ(k) * rnd(0.85, 1.15)); geo.computeVertexNormals(); const r = new THREE.Mesh(geo, m); r.position.set(i ? rnd(-0.5, 0.5) * s : 0, s * (i ? 0.12 : 0.22), i ? rnd(-0.4, 0.4) * s : 0); r.rotation.y = rnd(0, 6); r.castShadow = r.receiveShadow = true; g.add(r); }
  return g;
}
const ISL = []; const FLOATS = [];
async function buildIsland(zi) {
  const Z = ZONES[zi]; const g = new THREE.Group(); g.position.copy(Z.pos); scene.add(g);
  g.add(buildTerrain(Z));
  const put = (o, x, z, ry = rnd(0, 6.28)) => { o.position.set(x, heightAt(Z, x, z), z); o.rotation.y = ry; g.add(o); return o; };
  const D = async (n, s, k, x, z, ry) => { if (n === 'rock_large' || n === 'rock_small') return put(rock(s), x, z, ry); return put(await decor(n, s, k), x, z, ry); };
  // batu kecil melayang di bawah pulau
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(0.35, 0.8), 0), new THREE.MeshStandardMaterial({ color: pick(['#8b8079', '#7d726b', '#986b42']), flatShading: true, roughness: 1 })); const a = rnd(0, 6.28); r.position.set(Math.cos(a) * rnd(4.5, 7.5), rnd(-4.5, -2), Math.sin(a) * rnd(4.5, 7.5)); r.userData = { y: r.position.y, ph: rnd(0, 6) }; g.add(r); FLOATS.push(r); }
  if (Z.key === 'makan') {
    put(marketStall(), 3.3, -3.6, -0.35);
    await D('tree_oak', 3.6, 'tree', -3.9, -3.1); await D('tree_fat', 2.6, 'tree', -2.2, -4.5); await D('tree_oak', 2.8, 'tree', -5.2, -0.9);
    await D('bush_large', 1.3, 'bush', -0.6, -4.8); await D('bush', 1.0, 'bush', 5.1, -0.4); await D('rock_large', 0.9, 'rock', -4.6, 1.6); await D('rock_small', 0.5, 'rock', 4.6, 1.9);
    for (const [x, z] of [[-3.0, -1.6], [-1.4, -3.4], [4.3, 0.9], [-4.1, 0.2], [0.6, -4.2]]) await D('flower_red', rnd(0.45, 0.6), 'flower', x, z);
  } else if (Z.key === 'hewan') {
    put(pond(), -3.0, -2.6, 0.3);
    await D('tree_oak', 3.6, 'tree', 3.6, -3.4); await D('tree_fat', 2.8, 'tree', 1.6, -4.6); await D('tree_oak', 2.6, 'tree', 5.1, -1.2);
    await D('log', 1.4, 'wood', -5.0, 0.2, 1.3); await D('stump', 0.7, 'wood', 0.1, -4.2); await D('mushroom_red', 0.6, 'mush', 4.4, 0.6); await D('mushroom_red', 0.45, 'mush', 4.8, 1.1);
    await D('rock_large', 0.8, 'rock', -1.2, -3.9); await D('bush', 1.0, 'bush', -4.8, -0.9); await D('fence', 1.6, 'fence', -0.9, -4.9, 0.05);
    for (const [x, z] of [[2.6, -2.4], [-4.5, 1.7], [4.0, -0.2], [-1.6, -2.0], [0.9, -3.0]]) await D('flower_red', rnd(0.45, 0.6), 'flower', x, z);
  } else {
    put(roadArc(), 0, 0, 0);
    for (const [x, z] of [[-4.6, -1.0], [4.6, -1.1], [-2.0, -2.9], [2.1, -2.95]]) put(cone(), x, z);
    await D('tree_palm', 3.0, 'tree', -4.3, -3.6); await D('tree_palm', 2.6, 'tree', 4.6, -3.4); await D('tree_fat', 2.4, 'tree', 0.2, -5.2);
    await D('bush_large', 1.2, 'bush', -5.3, 0.6); await D('bush', 1.0, 'bush', 5.2, 0.4); await D('rock_large', 0.8, 'rock', 2.2, -5.0); await D('rock_small', 0.5, 'rock', -2.2, -5.0);
    for (const [x, z] of [[-4.0, 1.8], [4.3, 1.7]]) await D('flower_red', 0.5, 'flower', x, z);
  }
  g.userData = { base: Z.pos.clone(), ph: rnd(0, 6) }; ISL[zi] = g; return g;
}

/* ---------- alas (podium) ---------- */
const PED_COL = ['#ff8fab', '#5fc8ff', '#ffd166', '#8be36a', '#c3a6ff', '#ff9f68'];
const HITG = new THREE.CylinderGeometry(1.05, 1.05, 2.8, 12); const HITM = new THREE.MeshBasicMaterial({ visible: false });
function makePed(i, r = 0.9, hole = false) {
  const g = new THREE.Group(); const col = PED_COL[i % PED_COL.length];
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.1, r * 1.2, 0.34, 40), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 })); base.position.y = 0.17; base.castShadow = base.receiveShadow = true; g.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.14, 40), new THREE.MeshStandardMaterial({ color: hole ? '#3b2f4a' : '#fffaf0', roughness: 0.5 })); top.position.y = 0.41; top.receiveShadow = true; g.add(top);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.12, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.5; g.add(ring);
  const hit = new THREE.Mesh(HITG, HITM); hit.position.y = 1.4; hit.scale.set(r / 0.9 * (hole ? 1.25 : 1), 1, r / 0.9 * (hole ? 1.25 : 1)); g.add(hit);
  g.userData = { ring, hit, top: 0.48, obj: null, word: null, i }; return g;
}

/* ---------- kamera (satu kamera, bergerak halus) ---------- */
const CAMV = { p: v3(6, 5, 14), t: v3(0, 1, 0), wp: v3(6, 5, 14), wt: v3(0, 1, 0), fov: 42, wfov: 42, k: 2.6, orbit: false };
function viewFor(mode, zi) {
  const port = W / H < 0.9, base = ISL[zi] ? ISL[zi].position : ZONES[zi].pos;
  let off, look, fov;
  if (mode === 'title') { off = port ? v3(0, 6.5, 17) : v3(5, 4.8, 13); look = v3(0, port ? 1.2 : 0.8, 0); fov = port ? 56 : 42; }
  else if (mode === 'listen') { off = port ? v3(0, 6.4, 12.8) : v3(0, 4.6, 11.4); look = v3(0, port ? 0.6 : 1.0, port ? 0.2 : 0.4); fov = port ? 56 : 40; }
  else if (mode === 'siap') { off = port ? v3(0, 7.4, 10.6) : v3(0, 4.6, 11.0); look = v3(0, port ? 0.3 : 0.9, port ? 0.2 : 0.3); fov = port ? 54 : 40; }
  else if (mode === 'see' || mode === 'kenal') { off = port ? v3(0, 3.2, 8.8) : v3(0, 2.6, 7.4); look = v3(0, port ? 0.9 : 1.15, 0.6); fov = port ? 54 : 40; }
  else { off = port ? v3(0, 15, 8.6) : v3(0, 11.5, 7.6); look = v3(0, 0, port ? 0.5 : 0.35); fov = port ? 52 : 42; } // bonus: hampir dari atas
  return { p: base.clone().add(off), t: base.clone().add(look), fov };
}
function camTo(mode, zi, jump) { const v = viewFor(mode, zi); CAMV.wp.copy(v.p); CAMV.wt.copy(v.t); CAMV.wfov = v.fov; CAMV.mode = mode; CAMV.zi = zi; if (jump) { CAMV.p.copy(v.p); CAMV.t.copy(v.t); CAMV.fov = v.fov; } }
function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * CAMV.k);
  if (G.state === 'title') { const a = Math.sin(NOW * 0.18) * 0.35; const v = viewFor('title', 0); const d = v.p.clone().sub(v.t); d.applyAxisAngle(v3(0, 1, 0), a); CAMV.wp.copy(v.t).add(d); CAMV.wt.copy(v.t); }
  CAMV.p.lerp(CAMV.wp, k); CAMV.t.lerp(CAMV.wt, k); CAMV.fov += (CAMV.wfov - CAMV.fov) * k;
  camera.position.copy(CAMV.p); camera.lookAt(CAMV.t);
  if (shakeAmp > 0.001) { camera.position.x += (Math.random() - 0.5) * shakeAmp; camera.position.y += (Math.random() - 0.5) * shakeAmp; shakeAmp *= Math.exp(-dt * 7); }
  camera.fov = CAMV.fov; rig.fov = CAMV.fov; camera.aspect = W / H; camera.clearViewOffset(); camera.updateProjectionMatrix();
  const isl = ISL[CAMV.zi || 0]; if (isl) { key.target.position.copy(isl.position); key.position.copy(isl.position).add(v3(6, 16, 9)); }
}
// terbang ke pulau berikutnya: lengkung naik lewat awan
async function flyTo(zi) {
  const from = { p: CAMV.p.clone(), t: CAMV.t.clone() }; const v = viewFor('listen', zi); const mid = from.p.clone().lerp(v.p, 0.5).add(v3(0, 6, 4));
  CAMV.k = 60; snd('whoosh');
  await tween(2.2, (e) => {
    const a = from.p.clone().lerp(mid, e), b = mid.clone().lerp(v.p, e); CAMV.wp.copy(a.lerp(b, e));
    CAMV.wt.copy(from.t).lerp(v.t, E.io(Math.min(1, e * 1.2))); CAMV.wfov = v.fov;
  }, E.io);
  CAMV.k = 2.6; CAMV.mode = 'listen'; CAMV.zi = zi;
}

let NOISEV = null;
function snd(kind) {
  if (!AU.ctx || AU.muted) return; const c = AU.ctx, t = c.currentTime + 0.01;
  try {
    if (!NOISEV) { const n = c.sampleRate; NOISEV = c.createBuffer(1, n, c.sampleRate); const d = NOISEV.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    if (kind === 'whoosh') { const s = c.createBufferSource(); s.buffer = NOISEV; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + 1); f.frequency.exponentialRampToValueAtTime(400, t + 2); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1); s.connect(f); f.connect(g); g.connect(AU.master); s.start(t); s.stop(t + 2.2); }
    // bonus: benda naik (nada naik) / turun (nada turun), lembut
    if (kind === 'naik' || kind === 'turun') { const o = c.createOscillator(); o.type = 'sine'; const up = kind === 'naik'; o.frequency.setValueAtTime(up ? 380 : 620, t); o.frequency.exponentialRampToValueAtTime(up ? 760 : 300, t + 0.16); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(up ? 0.16 : 0.1, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + 0.22); }
  } catch (e) {}
}

/* ================= STATUS & UI ================= */
const G = { state: 'boot', zone: 0, round: 0, res: [null, null, null], learned: [], miss: false, answer: null, t0: 0, idle: 0, autoT: null, siapT: null, peds: [] };
const ui = { hud: $('#hud'), soal: $('#soal'), qLbl: $('#qLbl'), qHz: $('#qHz'), qPy: $('#qPy'), kartu: $('#kartu'), kenal: $('#kenal'), bonus: $('#bonus'), bonusBar: $('#bonusBar i'), sTitle: $('#sTitle'), banner: $('#banner'), pEnd: $('#pEnd'), pPulau: $('#pPulau'), fly: $('#fly'), prog: $('#prog'), skip: $('#bSkip'), cap: $('#cap'), siap: $('#siap') };
function show(el, on) { el.classList.toggle('off', !on); }
function setState(s) { G.state = s; G.idle = 0; document.body.dataset.state = s; }
function hudUpdate() {
  $('#hZone').textContent = 'PULAU ' + (G.zone + 1) + '/3'; $('#hName').textContent = ZONES[G.zone].name;
  ui.prog.innerHTML = Array.from({ length: RONDE + 1 }, (_, i) => `<i class="${i < G.round ? 'ok' : i === G.round ? 'now' : ''}${i === RONDE ? ' bn' : ''}"></i>`).join('');
}
const islStars = (r) => (r ? r.base + r.bonus : 0);
function hudStars(bump) { const n = G.res.reduce((a, r) => a + islStars(r), 0); $('#hStar').textContent = n; if (bump) $('#hStar').parentElement.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
const toScreen = (p) => { const q = p.clone().project(camera); return { x: (q.x * 0.5 + 0.5) * W, y: (-q.y * 0.5 + 0.5) * H }; };
function popText(txt, pos, cls = '') {
  const s = toScreen(pos); const d = document.createElement('div'); d.className = 'poptx ' + cls; d.textContent = txt; d.style.left = s.x + 'px'; d.style.top = s.y + 'px'; ui.fly.appendChild(d);
  d.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-90%) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-160%) scale(1)', opacity: 0 }], { duration: 1200, easing: 'ease-out' }).onfinish = () => d.remove();
}
function soal(label, w, on = true) {
  if (!on) { ui.soal.classList.remove('on'); return; }
  ui.qLbl.textContent = label; ui.qHz.textContent = WORDS[w].hz; ui.qPy.textContent = WORDS[w].py; ui.soal.dataset.w = w; ui.soal.classList.add('on');
  ui.soal.animate([{ transform: 'translateX(-50%) scale(.7)', opacity: 0 }, { transform: 'translateX(-50%) scale(1.05)', opacity: 1, offset: 0.6 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 380, easing: 'ease-out' });
}
$('#bDengar').addEventListener('click', () => { const w = ui.soal.dataset.w; if (w) { speakWord(w); $('#bDengar').animate([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 250 }); } });
const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let praiseI = 0; const nextPraise = () => PRAISE[praiseI++ % PRAISE.length];

/* ---------- podium aktif & ketukan ---------- */
function clearPeds() { for (const p of G.peds) { const g = p; tween(0.25, (e) => g.scale.setScalar(Math.max(0.01, 1 - e)), E.in).then(() => { dropObj(g.userData.obj); g.parent && g.parent.remove(g); }); } G.peds = []; }
async function placePeds(zi, list, layout) {
  const isl = ISL[zi]; const port = W / H < 0.9; const peds = [];
  for (let i = 0; i < list.length; i++) {
    const L = layout(i, port); const p = makePed(L.col ?? i, L.r || 0.9, L.hole); p.position.set(L.x, 0, L.z); isl.add(p); peds.push(p);
    if (list[i]) { const W2 = WORDS[list[i]]; const o = await makeObj(W2.m, W2.s * (L.k || 1)); o.position.y = p.userData.top; o.rotation.y = (W2.ry ?? 0) + (L.ry ?? rnd(-0.35, 0.35)); p.add(o); p.userData.obj = o; p.userData.word = list[i]; }
    p.scale.setScalar(0.01); const d = i * 0.08; wait(d).then(() => tween(0.42, (e) => p.scale.setScalar(Math.max(0.01, e)), E.back));
  }
  sfx('muncul', { vol: 0.5 }); G.peds = peds; return peds;
}
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!G.answer || !G.peds.length) return; ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(G.peds.map((p) => p.userData.hit), false); if (!hits.length) return;
  const p = G.peds.find((q) => q.userData.hit === hits[0].object); if (p) G.answer(p);
});
function hop(o, big) { if (!o) return; if (playOnce(o, /jump/i)) return; const b = o.userData.box; tween(big ? 0.75 : 0.55, (e, q) => { b.position.y = Math.sin(q * Math.PI) * (big ? 0.8 : 0.45); if (big) b.rotation.y = q * Math.PI * 2; }, E.out); }
function celebrate(p, txt) {
  const o = p.userData.obj; const wp = p.localToWorld(v3(0, p.userData.top + (o ? o.userData.h * 0.6 : 1), 0));
  burst(wp, 38, { sp0: 2, sp1: 6, up: 2, c: GOLD }); glowFlash(wp, 0xfff1b0, 3.5, 0.45); shockwave(p.localToWorld(v3(0, 0.45, 0)), 0xffd34d, 3.2, 0.5);
  hop(o, true);
  const r = p.userData.ring; r.material.color.set('#7dffb2'); tween(0.6, (e, q) => { r.material.opacity = 1 - q; r.scale.setScalar(1 + q * 0.4); });
  popText(txt, wp, 'ok'); confetti(26);
}
function wrongFx(p) {
  const o = p.userData.obj; const wp = p.localToWorld(v3(0, 1.2, 0)); sfx('salah', { vol: 0.7 }); shakeAmp = 0.06;
  if (o) { const b = o.userData.box; tween(0.45, (e, q) => { b.position.x = Math.sin(q * Math.PI * 7) * 0.16 * (1 - q); }); }
  const r = p.userData.ring; r.material.color.set('#ff5d7a'); tween(0.55, (e, q) => { r.material.opacity = (1 - q) * 0.95; });
  popText('Coba lagi!', wp, 'no');
}

/* ================= ALUR ================= */
async function toTitle() {
  killAll(); voStop(); setState('title'); clearPeds(); closeAll();
  ui.sTitle.classList.add('on'); show(ui.hud, false); music('hanzi-judul');
  camTo('title', 0, true);
  const gen = GEN; const ids = ['pingguo', 'dangao', 'bingqilin'];
  const peds = await placePeds(0, ids, (i, port) => ({ x: (i - 1) * (port ? 1.9 : 2.6), z: i === 1 ? -0.4 : 0.6, r: 0.85, ry: 0 }));
  if (gen !== GEN) return; G.titlePeds = peds;
}
function closeAll() {
  [ui.pEnd, ui.pPulau].forEach((p) => p.classList.remove('on')); clearInterval(G.autoT); clearInterval(G.siapT); G.siapDone = null; G.pzDone = null;
  soal('', null, false); caption(''); ui.kartu.classList.remove('on', 'selesai'); ui.kenal.classList.remove('on'); ui.bonus.classList.remove('on'); ui.siap.classList.remove('on'); show(ui.skip, false); G.answer = null;
}
async function startGame(z0 = 0) {
  killAll(); voStop(); const gen = GEN; setState('intro'); closeAll(); clearPeds(); ui.sTitle.classList.remove('on');
  Object.assign(G, { zone: z0, round: 0, res: [null, null, null], learned: [] }); hudStars();
  music('hanzi'); show(ui.hud, true);
  let z = z0, first = true;
  while (z < 3) {
    G.zone = z; G.round = 0; hudUpdate();
    if (first) { camTo('listen', z, z0 > 0); await wait(0.6); first = false; }
    else if (CAMV.zi !== z) { await wait(0.3); await flyTo(z); }
    else { camTo('listen', z); await wait(0.5); }
    if (gen !== GEN) return;
    const r = await runIsland(z); if (gen !== GEN || !r) return;
    G.res[z] = r; hudStars(true);
    const c = await islandPopup(z, r); if (gen !== GEN) return;
    if (c === 'home') { toTitle(); return; }
    if (c === 'lanjut') z++;
  }
  showEnd();
}
function banner(a, b) { $('#bn1').textContent = a; $('#bn2').textContent = b; ui.banner.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.15 }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: 'translateY(-30px)' }], { duration: 2000, easing: 'ease-out' }); }

async function runIsland(z) {
  const gen = GEN; setState('intro');
  banner('PULAU ' + (z + 1) + ' DARI 3', ZONES[z].name); sfx('kilau', { vol: 0.5 }); say(['n-p' + (z + 1)]);
  await wait(2.0); if (gen !== GEN) return null;
  await kenalan(z); if (gen !== GEN) return null;
  const targets = shuf(ZONES[z].words).slice(0, RONDE); let first = 0;
  for (let r = 0; r < RONDE; r++) {
    G.round = r; hudUpdate();
    const ok = r % 2 === 0 ? await roundListen(z, targets[r]) : await roundSee(z, targets[r]);
    if (gen !== GEN) return null; if (ok) first++;
  }
  G.round = RONDE; hudUpdate(); const caught = await roundBonus(z); if (gen !== GEN) return null;
  G.round = RONDE + 1; hudUpdate();
  return { first, base: first >= RONDE ? 3 : first === RONDE - 1 ? 2 : 1, bonus: caught >= BONUS_TARGET ? 1 : 0, caught };
}

/* --- kenalan: narator memperkenalkan 6 benda satu per satu --- */
async function kenalan(z) {
  const gen = GEN; const ws = ZONES[z].words;
  for (;;) {
    setState('kenal'); camTo('kenal', z); let skip = false; G.skipK = () => { skip = true; voStop(); }; show(ui.skip, true);
    const stop = () => skip || gen !== GEN;
    $('#kTitle').textContent = 'Kenalan dulu, yuk!';
    await say(['n-yuk'], { stop });
    for (let i = 0; i < ws.length && !stop(); i++) {
      const w = ws[i]; const [p] = await placePeds(z, [w], () => ({ x: 0, z: 0.6, r: 1.15, k: 1.25, ry: 0, col: i })); if (gen !== GEN) return;
      $('#kTitle').textContent = i === 0 ? 'Ini…' : 'Dan ini…'; $('#kHz').textContent = WORDS[w].hz; $('#kPy').textContent = WORDS[w].py; $('#kId').textContent = WORDS[w].id; ui.kenal.classList.add('on');
      ui.kenal.animate([{ transform: 'translateX(-50%) scale(.8)', opacity: 0 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      const o = p.userData.obj; wait(0.45).then(() => hop(o, false));
      if (o) { const b = o.userData.box; tween(2.6, (e, q) => { b.rotation.y = Math.sin(q * Math.PI * 2) * 0.55; }); }
      if (!G.learned.includes(w)) G.learned.push(w);
      await say([i === 0 ? 'n-ini' : 'n-dan', 'z-' + w, 'i-' + w], { stop, gap: 0.12 });
      for (let t = 0; t < 0.5 && !stop(); t += 0.05) await wait(0.05);
      if (gen !== GEN) return; ui.kenal.classList.remove('on'); clearPeds(); await wait(0.3);
    }
    for (const w of ws) if (!G.learned.includes(w)) G.learned.push(w);
    show(ui.skip, false); G.skipK = null; ui.kenal.classList.remove('on'); voStop(); if (gen !== GEN) return;
    // semua benda tampil bersama, lalu pilih: ulangi atau mulai (otomatis mulai 5 dtk)
    setState('siap'); camTo('siap', z);
    await placePeds(z, ws, (i, port) => port ? { x: ((i % 3) - 1) * 1.95, z: i < 3 ? -0.9 : 1.2, r: 0.7, k: 0.78, col: i } : { x: (i - 2.5) * 1.62, z: Math.abs(i - 2.5) < 1 ? -0.3 : Math.abs(i - 2.5) < 2 ? 0.1 : 0.6, r: 0.66, k: 0.74, col: i });
    if (gen !== GEN) return;
    G.peds.forEach((p, i) => wait(0.5 + i * 0.12).then(() => hop(p.userData.obj, false)));
    const c = await siapPanel(); if (gen !== GEN) return;
    clearPeds(); await wait(0.4);
    if (c === 'mulai') return;
  }
}
ui.skip.addEventListener('click', () => { sfx('klik'); G.skipK && G.skipK(); });
function siapPanel() {
  return new Promise((res) => {
    ui.siap.classList.remove('on'); void ui.siap.offsetWidth; ui.siap.classList.add('on'); say(['n-siap']);
    let s = 5; $('#mulaiN').textContent = s;
    const fin = (c) => { if (!G.siapDone) return; clearInterval(G.siapT); G.siapDone = null; ui.siap.classList.remove('on'); caption(''); res(c); };
    G.siapDone = fin; clearInterval(G.siapT);
    G.siapT = setInterval(() => { if (--s <= 0) fin('mulai'); else { $('#mulaiN').textContent = s; sfx('tap', { vol: 0.25 }); } }, 1000);
  });
}
$('#bMulai').addEventListener('click', () => { if (!G.siapDone) return; sfx('pilih'); voStop(); G.siapDone('mulai'); });
$('#bUlangK').addEventListener('click', () => { if (!G.siapDone) return; sfx('klik'); voStop(); G.siapDone('ulang'); });

/* --- tebakan 1: dengar, lalu cari bendanya --- */
async function roundListen(z, w) {
  const gen = GEN; setState('listen'); camTo('listen', z);
  const others = shuf(ZONES[z].words.filter((x) => x !== w)).slice(0, 2); const list = shuf([w, ...others]);
  await placePeds(z, list, (i, port) => ({ x: (i - 1) * (port ? 1.95 : 2.75), z: port ? (i === 1 ? -0.7 : 0.7) : (i === 1 ? 0 : 0.55), r: 0.9 }));
  if (gen !== GEN) return false;
  soal('Cari benda ini:', w); G.t0 = NOW; G.miss = false;
  say(['n-cari', 'z-' + w]);
  let lock = false;
  await new Promise((done) => {
    G.answer = (p) => {
      if (lock) return;
      if (p.userData.word === w) {
        G.answer = null; lock = true; voStop(); const pr = nextPraise(); sfx('bintang', { vol: 0.8 }); sfx('kilau', { vol: 0.5, delay: 0.1 }); celebrate(p, VO_TXT[pr[0]]);
        for (const q of G.peds) if (q !== p) tween(0.3, (e) => q.scale.setScalar(Math.max(0.01, 1 - e * 0.35)));
        say([...pr, 'z-' + w]).then(() => wait(0.3)).then(done);
      } else { G.miss = true; wrongFx(p); lock = true; say(['n-lagi', 'z-' + w]).then(() => { lock = false; }); wait(0.6).then(() => { lock = false; }); }
    };
  });
  if (gen !== GEN) return false; soal('', null, false); caption(''); clearPeds(); await wait(0.35); return !G.miss;
}

/* --- tebakan 2: lihat benda, pilih kata yang benar --- */
async function roundSee(z, w) {
  const gen = GEN; setState('see'); camTo('see', z);
  const [p] = await placePeds(z, [w], () => ({ x: 0, z: 0.6, r: 1.15, k: 1.25, ry: 0, col: 4 })); if (gen !== GEN) return false;
  const o = p.userData.obj; const spin = { on: true }; (async () => { while (spin.on && gen === GEN && o) { o.userData.box.rotation.y += 0.012; await wait(1 / 60); } })();
  const opts = shuf([w, ...shuf(ZONES[z].words.filter((x) => x !== w)).slice(0, 2)]);
  $('#kartuL').textContent = 'Ini namanya apa, ya?';
  $('#kartuIsi').innerHTML = opts.map((x) => `<div class="kk" data-w="${x}"><button class="kk-pilih" aria-label="Pilih ${WORDS[x].py}"><b>${WORDS[x].hz}</b><span>${WORDS[x].py}</span></button><button class="kk-dengar" aria-label="Dengarkan ${WORDS[x].py}"><i class="fa-solid fa-volume-high"></i></button></div>`).join('');
  ui.kartu.classList.add('on'); G.t0 = NOW; G.miss = false;
  $$('#kartuIsi .kk').forEach((k, i) => { k.animate([{ transform: 'translateY(30px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: i * 90, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' }); k.querySelector('.kk-dengar').addEventListener('click', (e) => { e.stopPropagation(); speakWord(k.dataset.w); }); });
  say(['n-apa']);
  await new Promise((done) => {
    $$('#kartuIsi .kk-pilih').forEach((b) => b.addEventListener('click', () => {
      const k = b.parentElement, x = k.dataset.w; if (G.state !== 'see' || k.classList.contains('salah') || ui.kartu.classList.contains('selesai')) return;
      if (x === w) { ui.kartu.classList.add('selesai'); k.classList.add('benar'); voStop(); const pr = nextPraise(); sfx('bintang', { vol: 0.8 }); sfx('kilau', { vol: 0.5, delay: 0.1 }); celebrate(p, VO_TXT[pr[0]]); say([...pr, 'z-' + w]).then(() => wait(0.3)).then(done); }
      else { G.miss = true; k.classList.add('salah'); sfx('salah', { vol: 0.7 }); say(['z-' + x, 'n-lagi']); k.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 260, iterations: 2 }); }
    }));
  });
  spin.on = false; if (gen !== GEN) return false; ui.kartu.classList.remove('on', 'selesai'); caption(''); clearPeds(); await wait(0.35); return !G.miss;
}

/* --- bonus: tangkap semua benda yang disebut (lebih pelan, lubang berjauhan, kamera dari atas) --- */
async function roundBonus(z) {
  const gen = GEN; setState('bonus'); camTo('bonus', z);
  const w = pick(ZONES[z].words); const port = W / H < 0.9;
  const peds = await placePeds(z, [null, null, null, null, null, null], (i) => ({ x: ((i % 3) - 1) * (port ? 2.05 : 2.9), z: i < 3 ? -1.45 : 1.55, r: 0.85, hole: true, col: i })); if (gen !== GEN) return 0;
  banner('BONUS!', 'Tangkap ' + BONUS_TARGET + ', dapat bintang tambahan'); soal('Tangkap semua:', w);
  await say(['n-bonus', 'z-' + w]); await wait(0.4); if (gen !== GEN) return 0;
  ui.bonus.classList.add('on'); $('#bonusN').textContent = '0'; $('#bonusN').parentElement.classList.remove('ok');
  const DUR = 16; const t0 = NOW; let caught = 0, nextSpawn = NOW + 0.3, lastVox = NOW, lastPraise = -9, pi = 0, sinceTarget = 0;
  const spawn = async () => {
    const free = peds.filter((p) => !p.userData.busy); if (!free.length) return; const p = pick(free); p.userData.busy = true;
    const isT = sinceTarget >= 2 || Math.random() < 0.55; sinceTarget = isT ? 0 : sinceTarget + 1;
    const x = isT ? w : pick(ZONES[z].words.filter((q) => q !== w)); const o = await makeObj(WORDS[x].m, WORDS[x].s * 0.92); if (gen !== GEN) return;
    const top = p.userData.top; o.position.y = top - 1.9; o.rotation.y = (WORDS[x].ry ?? 0) + rnd(-0.4, 0.4); p.add(o); p.userData.obj = o; p.userData.word = x; p.userData.up = true;
    snd('naik'); tween(0.3, (e) => { o.position.y = top - 1.9 * (1 - e); }, E.back);
    const stay = Math.max(1.6, 2.1 - (NOW - t0) * 0.03); await wait(stay); if (gen !== GEN || p.userData.obj !== o || !p.userData.up) return;
    p.userData.up = false; snd('turun'); await tween(0.26, (e) => { o.position.y = top - 1.9 * e; }, E.in); if (p.userData.obj === o) { dropObj(o); p.userData.obj = null; p.userData.word = null; } p.userData.busy = false;
  };
  G.answer = (p) => {
    if (!p.userData.up || !p.userData.obj) return; const o = p.userData.obj;
    if (p.userData.word === w) {
      caught++; $('#bonusN').textContent = caught; p.userData.up = false; if (caught === BONUS_TARGET) { $('#bonusN').parentElement.classList.add('ok'); sfx('jingle-menang', { vol: 0.5 }); }
      $('#bonusN').parentElement.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 260 });
      sfx('koin', { vol: 0.7, rate: 1 + Math.min(caught, 10) * 0.05 }); const wp = p.localToWorld(v3(0, 1.3, 0)); burst(wp, 26, { sp0: 2, sp1: 5, up: 2, c: GOLD });
      const pr = ['n-keren', 'z-taibangle', 'n-hebat', 'z-zhenbang'][pi++ % 4]; popText(VO_TXT[pr], wp, 'ok');
      if (NOW - lastPraise > 1.6) { lastPraise = NOW; voPlay(pr); }
      tween(0.3, (e) => { o.scale.setScalar(Math.max(0.01, 1 + e * 0.4 - e * e * 1.4)); o.position.y += 0.05; }).then(() => { if (p.userData.obj === o) { dropObj(o); p.userData.obj = null; } p.userData.busy = false; });
    } else { wrongFx(p); }
  };
  while (NOW - t0 < DUR) {
    if (gen !== GEN) return 0; const left = 1 - (NOW - t0) / DUR; ui.bonusBar.style.transform = 'scaleX(' + left.toFixed(3) + ')';
    if (NOW >= nextSpawn) { spawn(); nextSpawn = NOW + Math.max(0.95, 1.3 - (NOW - t0) * 0.02); }
    if (NOW - lastVox > 5 && NOW - lastPraise > 2.5 && !VO_CUR) { speakWord(w); lastVox = NOW; }
    await wait(1 / 30);
  }
  G.answer = null; ui.bonusBar.style.transform = 'scaleX(0)';
  if (gen !== GEN) return 0; soal('', null, false); ui.bonus.classList.remove('on');
  popText('Dapat ' + caught + '!', ISL[z].localToWorld(v3(0, 2.5, 0)), 'big'); sfx('kilau', { vol: 0.6 });
  if (caught >= BONUS_TARGET) { confetti(60); await say(['n-bonus-ok', 'z-taibangle']); } else await say(['n-keren2']);
  await wait(0.5); clearPeds(); await wait(0.4); return caught;
}

/* ================= HASIL ================= */
function starSvg(on, cls = '') {
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  return `<svg class="${cls}" viewBox="-62 -62 124 124"><defs><linearGradient id="${id}" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="${on ? '#fff07a' : '#3a4c8f'}"/><stop offset="1" stop-color="${on ? '#ffad0a' : '#22306a'}"/></linearGradient></defs><path d="${starSvgD(54)}" fill="url(#${id})" stroke="${on ? '#c26a00' : '#4c5fae'}" stroke-width="7" stroke-linejoin="round"/></svg>`;
}
function autoBar(el, sec, fn) { clearInterval(G.autoT); el.innerHTML = '<i style="animation-duration:' + sec + 's"></i>'; let s = sec; G.autoT = setInterval(() => { if (--s <= 0) { clearInterval(G.autoT); fn(); } }, 1000); }
const rankOf = (base) => (base >= 3 ? ['Sempurna!', 'n-sempurna'] : base === 2 ? ['Hebat!', 'n-hebat'] : ['Keren!', 'n-keren2']);
function islandPopup(z, r) {
  return new Promise((res) => {
    setState('pulau'); closeAll();
    const [rk, rkv] = rankOf(r.base);
    $('#pzRib').textContent = 'PULAU ' + (z + 1) + ' SELESAI!'; $('#pzRank').textContent = rk;
    $('#pzMsg').textContent = r.first >= RONDE ? 'Semua tebakan benar langsung!' : 'Benar langsung ' + r.first + ' dari ' + RONDE + ' tebakan.';
    $('#pzStars').innerHTML = [0, 1, 2].map((i) => starSvg(i < r.base)).join('');
    const pb = $('#pzBonus'); pb.classList.toggle('dapat', !!r.bonus);
    pb.innerHTML = starSvg(!!r.bonus) + '<span>' + (r.bonus ? 'Bintang bonus! Kamu menangkap ' + r.caught + ' benda.' : 'Tangkap ' + BONUS_TARGET + ' benda di bonus untuk bintang tambahan (tadi ' + r.caught + ').') + '</span>';
    $('#pzLanjutT').textContent = z < 2 ? 'LANJUT' : 'LIHAT HASIL';
    ui.pPulau.classList.add('on'); jingle(r.base >= 3 ? 'jingle-sempurna' : 'jingle-menang'); confetti(r.base >= 3 ? 160 : 90, r.base >= 3);
    [...$('#pzStars').children].forEach((s, i) => setTimeout(() => { s.classList.add('in'); if (i < r.base) sfx('bintang', { vol: 0.8, rate: 1 + i * 0.18 }); }, 450 + i * 280));
    if (r.bonus) setTimeout(() => { sfx('kilau', { vol: 0.7 }); pb.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1 }, { transform: 'scale(1)' }], { duration: 500, easing: 'ease-out' }); }, 1400);
    setTimeout(() => say([rkv]), 700);
    const fin = (c) => { if (!G.pzDone) return; G.pzDone = null; clearInterval(G.autoT); ui.pPulau.classList.remove('on'); voStop(); res(c); };
    G.pzDone = fin; autoBar($('#pzAuto'), 12, () => fin('lanjut'));
  });
}
$('#pzLanjut').addEventListener('click', () => { sfx('pilih'); G.pzDone && G.pzDone('lanjut'); });
$('#pzUlang').addEventListener('click', () => { sfx('klik'); G.pzDone && G.pzDone('ulang'); });
$('#pzHome').addEventListener('click', () => { sfx('klik'); G.pzDone && G.pzDone('home'); });
function showEnd() {
  setState('end'); closeAll();
  const T = G.res.reduce((a, r) => a + islStars(r), 0);
  const [rk, rkv, n] = T >= 11 ? ['Sempurna!', 'n-sempurna', 3] : T >= 8 ? ['Hebat!', 'n-hebat', 2] : T >= 5 ? ['Keren!', 'n-keren2', 1] : ['Yuk, latihan lagi!', 'n-latihan', 1];
  $('#eRank').textContent = rk; $('#eTotal').textContent = '0';
  $('#eStars').innerHTML = [0, 1, 2].map((i) => starSvg(i < n)).join('');
  $('#ePulau').innerHTML = ZONES.map((Z, i) => { const r = G.res[i]; return `<div><b>${Z.name}</b><span>${[0, 1, 2].map((k) => starSvg(r && k < r.base)).join('')}${r && r.bonus ? starSvg(true, 'bn') : ''}</span></div>`; }).join('');
  $('#eKata').innerHTML = G.learned.map((x) => `<button class="kt" data-w="${x}"><b>${WORDS[x].hz}</b><span>${WORDS[x].py}</span></button>`).join('');
  $$('#eKata .kt').forEach((b) => b.addEventListener('click', () => { speakWord(b.dataset.w); b.animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 250 }); G.idle = 0; clearInterval(G.autoT); }));
  ui.pEnd.classList.add('on'); jingle(n === 3 ? 'jingle-sempurna' : 'jingle-tamat'); confetti(220, true);
  [...$('#eStars').children].forEach((s, i) => setTimeout(() => { s.classList.add('in'); if (i < n) sfx('bintang', { vol: 0.8, rate: 1 + i * 0.18 }); }, 450 + i * 260));
  setTimeout(() => { const el = $('#eTotal'); const t0 = performance.now(); const f = () => { const p = Math.min(1, (performance.now() - t0) / 900); el.textContent = Math.round(T * E.out(p)); if (p < 1) requestAnimationFrame(f); }; f(); }, 700);
  setTimeout(() => say(['n-selesai', rkv]), 600);
  autoBar($('#eAuto'), 40, () => toTitle());
}
$('#bAgain').addEventListener('click', () => { sfx('pilih'); startGame(); });
$('#bEndHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bPlay').addEventListener('click', () => { sfx('pilih'); unlockAudio(); startGame(); });

/* ---- konfeti 2D ---- */
const fx = $('#fx'), fxc = fx.getContext('2d'); let conf = [];
function sizeFx() { const r = Math.min(2, window.devicePixelRatio || 1); fx.width = W * r; fx.height = H * r; fxc.setTransform(r, 0, 0, r, 0, 0); }
function confetti(n, big) {
  const cols = ['#ffcb2e', '#38e8ff', '#ff5fa2', '#3ef0b0', '#ff8a1f', '#ffffff', '#8f7bff'];
  for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; const fromTop = big && i % 3 === 0; conf.push({ x: fromTop ? rnd(0, W) : (side < 0 ? -10 : W + 10), y: fromTop ? -20 : H * rnd(0.45, 0.75), vx: fromTop ? rnd(-60, 60) : -side * rnd(250, 720), vy: fromTop ? rnd(80, 200) : -rnd(500, 1100), w: rnd(6, 12), h: rnd(9, 17), r: rnd(0, 6.28), vr: rnd(-9, 9), c: pick(cols), sh: Math.random() < 0.25 ? 1 : 0, t: 0, ph: rnd(0, 6) }); }
}
let fxLast = performance.now();
function drawConfetti() {
  const now = performance.now(); const dt = Math.min(0.05, (now - fxLast) / 1000); fxLast = now; fxc.clearRect(0, 0, W, H); if (!conf.length) return;
  conf = conf.filter((p) => p.y < H + 40 && p.t < 6);
  for (const p of conf) { p.t += dt; p.vy += 900 * dt; p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.1 * dt); p.vy = Math.min(p.vy, 260); p.x += (p.vx + Math.sin(p.t * 6 + p.ph) * 40) * dt; p.y += p.vy * dt; p.r += p.vr * dt; fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.r); fxc.scale(Math.cos(p.t * 8 + p.ph), 1); fxc.fillStyle = p.c; if (p.sh) { fxc.beginPath(); fxc.arc(0, 0, p.w * 0.5, 0, 7); fxc.fill(); } else fxc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fxc.restore(); }
}

/* ================= LOOP UTAMA ================= */
let lastT = performance.now(); let fpsAcc = 0, fpsN = 0, tuned = false;
function frame(dt, draw = true) {
  NOW += dt; stepTweens();
  for (const mx of mixers) mx.update(dt);
  for (const g of ISL) if (g) { g.position.y = g.userData.base.y + Math.sin(NOW * 0.6 + g.userData.ph) * 0.12; g.rotation.y = Math.sin(NOW * 0.25 + g.userData.ph) * 0.02; }
  for (const r of FLOATS) { r.position.y = r.userData.y + Math.sin(NOW * 0.8 + r.userData.ph) * 0.25; r.rotation.y += dt * 0.2; }
  for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 135) c.position.x = -50; }
  if (G.state === 'title' && G.titlePeds) G.titlePeds.forEach((p, i) => { const o = p.userData.obj; if (o) { o.userData.box.rotation.y = NOW * 0.6 + i; o.userData.box.position.y = Math.sin(NOW * 2 + i) * 0.08; } });
  for (const p of G.peds) { const o = p.userData.obj; if (o && !o.userData.mixer && (G.state === 'listen' || G.state === 'siap')) o.userData.box.position.y = 0.05 + Math.sin(NOW * 2.2 + p.userData.i) * 0.05; }
  updateCamera(dt); FXA.update(dt); FXN.update(dt);
  if (draw) renderer.render(scene, camera);
  G.idle += dt;
}
function loop() {
  requestAnimationFrame(loop); const now = performance.now(); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  frame(dt); drawConfetti();
  if (!tuned && NOW > 2.5) { fpsAcc += dt; fpsN++; if (fpsN >= 90) { tuned = true; if (fpsAcc / fpsN > 0.026 && PR > 1) { PR = 1; renderer.setPixelRatio(PR); renderer.setSize(W, H); } } }
}
function onResize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H); sizeFx(); if (CAMV.mode) camTo(CAMV.mode, CAMV.zi || 0); }
window.addEventListener('resize', onResize);

/* ================= MASUK & KELUAR HALAMAN ================= */
function titleIn() { const t = $('#sTitle'); t.classList.remove('masuk'); void t.offsetWidth; t.classList.add('masuk'); sfx('muncul', { vol: 0.5 }); }
window.addEventListener('sbl:masuk', titleIn);
setTimeout(() => { if (!$('#sTitle').classList.contains('masuk')) $('#sTitle').classList.add('masuk'); }, 12000);
$$('a[href="games.html"]').forEach((a) => a.addEventListener('click', (e) => {
  if (!window.SBL) return; e.preventDefault(); sfx('klik'); voStop(); AU.vol = 0; const r = a.getBoundingClientRect();
  SBL.go('games.html#kembali', { name: 'Sedaya Games', icon: 'assets/img/ikon-portal.webp', tip: 'Kembali ke portal…', x: r.left + r.width / 2, y: r.top + r.height / 2 });
}));

/* ================= MULAI ================= */
if (window.SBL) SBL.set(0.88, 'Menyiapkan pulau…');
(async () => {
  await texPreload();
  for (let z = 0; z < 3; z++) await buildIsland(z);
  if (window.SBL) SBL.set(0.95, 'Menata benda…');
  await Promise.all(Object.values(WORDS).map((w) => parseModel(w.m)));
  W = innerWidth; H = innerHeight; sizeFx();
  await toTitle();
  if (!DEBUG) loop();
  let n = 0; const ready = () => { if (++n < 3 && !DEBUG) { requestAnimationFrame(ready); return; } if (window.SBL) SBL.done(); else titleIn(); };
  requestAnimationFrame(ready); if (DEBUG) ready();
  window.VM.ready = true;
})().catch((e) => { console.error(e); window.sbErr && window.sbErr(String((e && e.message) || e)); });

window.VM = { G, WORDS, ZONES, CAMV, ISL, ready: false, start: startGame, toTitle, showEnd, islandPopup, tick: async (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) { frame(dt, i === n - 1); await new Promise((r) => setTimeout(r, 0)); } drawConfetti(); }, get NOW() { return NOW; }, get state() { return G.state; }, peds: () => G.peds, answer: (i) => G.answer && G.peds[i] && G.answer(G.peds[i]), skip: () => G.skipK && G.skipK(), mulai: () => G.siapDone && G.siapDone('mulai'), pz: (c) => G.pzDone && G.pzDone(c) };
