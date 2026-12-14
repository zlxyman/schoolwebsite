/* ASTRO LOGIC v2 — game logika langkah (STEAM) Sedaya Bintang
   Satu halaman tanpa muat ulang: Judul → Pilih Tingkat → 3 Misi → Hasil → kembali ke Judul.
   Semua animasi memakai jam game (NOW) supaya bisa diuji per-frame (?debug=1). */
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
  for (const n of ['astro-judul', 'astro']) {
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

/* ================= LATAR ANGKASA ================= */
const sky = new THREE.Group(); scene.add(sky); // ikut posisi kamera → selalu mengelilingi
const skyItems = [];
function skyPlace(obj, yaw, pitch, dist) { obj.userData.sky = { yaw, pitch, dist }; skyItems.push(obj); sky.add(obj); return obj; }
function layoutSky() {
  const asp = W / H; const k = clamp(asp / 1.6, 0.42, 1);
  for (const o of skyItems) {
    const s = o.userData.sky; const yw = THREE.MathUtils.degToRad(s.yaw * k), pt = THREE.MathUtils.degToRad(s.pitch);
    o.position.set(Math.sin(yw) * Math.cos(pt) * s.dist, Math.sin(pt) * s.dist, -Math.cos(yw) * Math.cos(pt) * s.dist);
  }
}
// bintang berkelip (shader, 1 draw call)
const starsMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uS: { value: 1 } },
  vertexShader: `attribute float size; attribute float ph; attribute vec3 col; varying vec3 vC; varying float vA; uniform float uT; uniform float uS;
    void main(){ vC=col; vA=0.55+0.45*sin(uT*(1.2+fract(ph*7.3)*2.4)+ph*6.283); vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*uS*(0.75+0.5*vA); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); float a=smoothstep(.5,.0,d); a=a*a; float cr=max(0.,1.-abs(p.x)*9.)*max(0.,1.-abs(p.y)*1.6)+max(0.,1.-abs(p.y)*9.)*max(0.,1.-abs(p.x)*1.6); gl_FragColor=vec4(vC*(a+cr*.35),(a+cr*.3)*vA); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
});
(function () {
  const n = MOBILE ? 1100 : 1700; const pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3);
  const pal = [[1, 1, 1], [1, 1, 1], [0.6, 0.92, 1], [1, 0.85, 0.55], [1, 0.7, 0.9]];
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = 150 + Math.random() * 40;
    const s = Math.sqrt(1 - u * u); pos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
    size[i] = Math.random() < 0.06 ? rnd(7, 11) : rnd(2, 4.5); ph[i] = Math.random(); col.set(pick(pal), i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('ph', new THREE.BufferAttribute(ph, 1)); g.setAttribute('col', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, starsMat); pts.frustumCulled = false; pts.renderOrder = -10; sky.add(pts);
})();
// awan nebula warna-warni
const nebulas = [];
[[-30, -38, 'rgba(122,60,255,A)', 'rgba(255,79,160,A)', 120, 0.55], [28, -48, 'rgba(34,211,238,A)', 'rgba(43,89,255,A)', 110, 0.5],
 [-10, -78, 'rgba(255,95,162,A)', 'rgba(255,170,60,A)', 130, 0.42], [40, -80, 'rgba(120,80,255,A)', 'rgba(40,200,255,A)', 120, 0.42],
 [-46, -66, 'rgba(60,240,190,A)', 'rgba(60,120,255,A)', 110, 0.35], [6, -30, 'rgba(160,90,255,A)', 'rgba(255,120,200,A)', 140, 0.3]
].forEach(([yaw, pitch, c1, c2, sc, op], i) => {
  const m = new THREE.SpriteMaterial({ map: cloudTex(1234 + i * 777, [c1, c2, 'rgba(255,255,255,A)']), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const s = new THREE.Sprite(m); s.scale.set(sc, sc, 1); s.renderOrder = -9; s.userData.spin = (i % 2 ? 1 : -1) * 0.006;
  skyPlace(s, yaw, pitch, 175); nebulas.push(s);
});
// galaksi spiral jauh
(function () {
  const t = canvasTex(256, 256, (g) => {
    g.translate(128, 128); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 900; i++) {
      const arm = i % 2, tt = Math.random(); const a = tt * 7 + arm * Math.PI + rnd(-0.35, 0.35), r = tt * 110;
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.5; const s = (1 - tt) * 3 + 0.6;
      g.fillStyle = `rgba(${200 + Math.random() * 55 | 0},${170 + Math.random() * 60 | 0},255,${0.25 + Math.random() * 0.4})`; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    }
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 40); gr.addColorStop(0, 'rgba(255,240,220,.9)'); gr.addColorStop(1, 'rgba(255,200,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.set(34, 34, 1); s.material.rotation = 0.5; skyPlace(s, -24, -84, 160);
})();
// planet
const texL = new THREE.TextureLoader();
const planets = [];
function planet(r, mat, yaw, pitch, dist, tilt = 0.3, spin = 0.03) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, MOBILE ? 40 : 64, MOBILE ? 28 : 48), mat);
  m.rotation.z = tilt; m.userData.spin = spin; skyPlace(m, yaw, pitch, dist); planets.push(m); return m;
}
function halo(obj, r, color, op = 0.55) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.set(r * 2.9, r * 2.9, 1); s.renderOrder = -5; obj.userData.halo = s; s.userData.sky = obj.userData.sky; skyItems.push(s); sky.add(s);
}
const earth = planet(24, new THREE.MeshStandardMaterial({ map: texL.load(window.SB_TEX.earth), roughness: 0.75, metalness: 0, emissive: 0x0a1840, emissiveIntensity: 0.35 }), -40, -30, 120, 0.35, 0.02);
earth.material.map.colorSpace = THREE.SRGBColorSpace; halo(earth, 24, 0x59b8ff, 0.5);
const moon = planet(9, new THREE.MeshStandardMaterial({ map: texL.load(window.SB_TEX.moon), roughness: 0.95, metalness: 0 }), 34, -26, 110, -0.2, 0.04);
moon.material.map.colorSpace = THREE.SRGBColorSpace; halo(moon, 9, 0xbfcfff, 0.3);
// planet bercincin (tekstur pita dibuat sendiri)
const bandTex = canvasTex(256, 128, (g) => {
  const cols = ['#ff9a5c', '#ffb36b', '#f07a8c', '#ffd08a', '#e86aa0', '#ffbf7a', '#ff8f6b'];
  let y = 0; while (y < 128) { const h = rnd(4, 14); g.fillStyle = pick(cols); g.fillRect(0, y, 256, h); y += h; }
  g.globalAlpha = 0.25; for (let i = 0; i < 40; i++) { g.fillStyle = Math.random() < 0.5 ? '#fff' : '#a3406a'; g.fillRect(0, rnd(0, 128), 256, rnd(0.5, 2)); }
});
const ringed = planet(7, new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.8, emissive: 0x3a1020, emissiveIntensity: 0.3 }), 40, -62, 125, 0.4, 0.05);
let ringMesh = null; const RING_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.32, 0, 0.38, 'ZXY')); const PQ = new THREE.Quaternion(), PE = new THREE.Euler(0, 0, 0, 'ZXY');
(function () {
  const rt = canvasTex(256, 8, (g) => {
    for (let x = 0; x < 256; x++) { const a = (Math.sin(x * 0.21) * 0.3 + 0.55) * (x < 20 ? x / 20 : 1) * (x > 236 ? (256 - x) / 20 : 1); g.fillStyle = `rgba(255,${200 + (x % 40)},${170 + (x % 60)},${a.toFixed(2)})`; g.fillRect(x, 0, 1, 8); }
  });
  const geo = new THREE.RingGeometry(9.5, 15, 96, 1);
  const pos = geo.attributes.position, uv = geo.attributes.uv; const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - 9.5) / 5.5, 0.5); }
  const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: rt, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  ring.userData.sky = ringed.userData.sky; skyItems.push(ring); sky.add(ring); ringMesh = ring;
})();
halo(ringed, 7, 0xff8fb0, 0.35);
function blotTex(base, spots) {
  return canvasTex(256, 128, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 70; i++) { const x = rnd(0, 256), y = rnd(0, 128), r = rnd(3, 16); g.fillStyle = pick(spots); g.globalAlpha = rnd(0.25, 0.6); g.beginPath(); g.ellipse(x, y, r * 1.6, r, 0, 0, 7); g.fill(); }
    g.globalAlpha = 0.2; for (let i = 0; i < 10; i++) { g.fillStyle = '#ffffff'; g.fillRect(0, rnd(0, 128), 256, rnd(1, 4)); }
  });
}
const pinky = planet(4, new THREE.MeshStandardMaterial({ map: blotTex('#43d6c0', ['#1f9e96', '#7ff5df', '#2bb3a6']), roughness: 0.7, emissive: 0x0d4a4a, emissiveIntensity: 0.35 }), -46, -48, 95, 0.3, 0.08);
halo(pinky, 4, 0x5ee7d0, 0.35);
const tiny = planet(2.6, new THREE.MeshStandardMaterial({ map: blotTex('#ff6fae', ['#d9468a', '#ffb0d2', '#c93a7a']), roughness: 0.6, emissive: 0x4a0d30, emissiveIntensity: 0.4 }), 44, -34, 85, 0.2, 0.1);
halo(tiny, 2.6, 0xff7eb6, 0.35);
// asteroid (warna hangat, tersebar di sekitar)
const asts = [];
(function () {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const n = MOBILE ? 16 : 26;
  for (let i = 0; i < n; i++) {
    const tone = rnd(0.3, 0.55);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(tone * 1.05, tone * 0.92, tone * 1.1), flatShading: true, roughness: 0.95 }));
    const s = rnd(0.6, 2.4); m.scale.set(s * rnd(0.8, 1.2), s * rnd(0.7, 1.1), s);
    let yaw = rnd(-75, 75), pitch = rnd(-88, -18);
    if (Math.abs(yaw) < 22 && pitch < -40) yaw = 22 * Math.sign(yaw || 1) + yaw * 0.6;
    m.userData.rs = new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.3, 0.3)); m.userData.fl = rnd(0, 6);
    skyPlace(m, yaw, pitch, rnd(55, 95)); asts.push(m);
  }
})();
// bintang jatuh
const shoots = [];
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.35), new THREE.MeshBasicMaterial({
    map: canvasTex(256, 8, (g) => { const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.85, 'rgba(190,240,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 8); }),
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
  }));
  m.userData.next = rnd(1, 4) + i * 2; m.visible = false; sky.add(m); shoots.push(m);
}
function updateSky(dt, t) {
  sky.position.copy(camera.position);
  starsMat.uniforms.uT.value = t; starsMat.uniforms.uS.value = PR;
  for (const n of nebulas) n.material.rotation += n.userData.spin * dt;
  for (const p of planets) p.rotation.y += p.userData.spin * dt;
  if (ringMesh) { ringMesh.quaternion.copy(camera.quaternion).multiply(RING_Q); PE.set(0.25, t * 0.05, 0.38); ringed.quaternion.copy(camera.quaternion).multiply(PQ.setFromEuler(PE)); }
  for (const a of asts) { a.rotation.x += a.userData.rs.x * dt; a.rotation.y += a.userData.rs.y * dt; a.position.y += Math.sin(t * 0.5 + a.userData.fl) * 0.004; }
  for (const s of shoots) {
    if (!s.visible && t > s.userData.next) {
      s.visible = true; s.userData.t0 = t; s.userData.dur = rnd(0.9, 1.4);
      const yaw = rnd(-50, 50) * clamp(W / H / 1.6, 0.42, 1), pitch = rnd(-62, -28), d = 140;
      const y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
      s.userData.p0 = new THREE.Vector3(Math.sin(y) * Math.cos(p) * d, Math.sin(p) * d, -Math.cos(y) * Math.cos(p) * d);
      const dir = new THREE.Vector3(rnd(-1, 1), rnd(-0.7, -0.2), 0).normalize(); if (Math.abs(dir.x) < 0.5) dir.x = 0.6 * Math.sign(dir.x || 1);
      s.userData.dir = dir.normalize();
    }
    if (s.visible) {
      const p = (t - s.userData.t0) / s.userData.dur;
      if (p >= 1) { s.visible = false; s.userData.next = t + rnd(2.5, 6); continue; }
      s.position.copy(s.userData.p0).addScaledVector(s.userData.dir, p * 50);
      s.quaternion.copy(camera.quaternion);
      s.rotateZ(Math.atan2(s.userData.dir.y, s.userData.dir.x));
      s.material.opacity = Math.sin(p * Math.PI) * 0.9;
    }
  }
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
function colormap(nearest) {
  const t = texL.load(window.SB_TEX.colormap); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter; }
  return t;
}
const MAPS = { 'indicator-special-cross': colormap(true) }; MAPS.platform = MAPS.character = colormap(false);
function loadGLB(name) {
  return new Promise((ok, bad) => {
    const b64 = (window.SB_GLB || {})[name]; if (!b64) { bad(new Error('Model tidak ditemukan: ' + name)); return; }
    const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    loader.parse(buf.buffer, '', (g) => {
      g.scene.traverse((c) => { if (c.isMesh && c.material && c.material.name === 'colormap') { c.material.map = MAPS[name]; c.material.needsUpdate = true; } });
      ok(g);
    }, (e) => { window.sbErr && window.sbErr('Model 3D ' + name + ' gagal dimuat'); bad(e); });
  });
}
function normalize(obj, width) {
  const box = new THREE.Box3().setFromObject(obj); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  const s = width / Math.max(size.x, size.z); obj.scale.setScalar(s); obj.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  const w = new THREE.Group(); w.add(obj); w.userData.h = size.y * s; return w;
}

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

/* ================= PAPAN ================= */
const TILE = 2.4;
const board = new THREE.Group(); scene.add(board);
let PROTO = null; // template ubin & karakter
const L = { n: 3, map: [], path: [], start: null, goal: null, tiles: {}, star: null, beam: null, ring: null, startRing: null, ghosts: [] };
function cellPos(c, r, y = 0) { return new THREE.Vector3((c - (L.n - 1) / 2) * TILE, y, (r - (L.n - 1) / 2) * TILE); }
const TRAP_MAT_TINT = new THREE.Color(0xff8a7a);
function clearBoard() {
  while (board.children.length) board.remove(board.children[0]);
  L.tiles = {}; L.ghosts = [];
}
function buildBoard(lv) {
  clearBoard();
  L.n = lv.n; L.map = lv.map; L.path = lv.path; L.start = lv.path[0]; L.goal = lv.path[lv.path.length - 1];
  for (let r = 0; r < L.n; r++) for (let c = 0; c < L.n; c++) {
    const safe = L.map[r][c] === 1; let t;
    if (safe) {
      t = PROTO.tile.clone();
    } else {
      t = PROTO.trap.clone();
    }
    t.position.copy(cellPos(c, r, 0)); t.userData = { c, r, safe, base: t.position.clone() };
    board.add(t); L.tiles[c + ',' + r] = t;
  }
  // penanda awal (cincin biru)
  const sp = cellPos(L.start[0], L.start[1], 0.06);
  L.startRing = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 0.95, TILE * 0.95), new THREE.MeshBasicMaterial({ map: TX.ring, color: 0x4fe3ff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  L.startRing.rotation.x = -Math.PI / 2; L.startRing.position.copy(sp); board.add(L.startRing);
  // tujuan: cincin emas, sorot cahaya, bintang
  const gp = cellPos(L.goal[0], L.goal[1], 0.07);
  L.ring = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 1.05, TILE * 1.05), new THREE.MeshBasicMaterial({ map: TX.ring, color: 0xffc845, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  L.ring.rotation.x = -Math.PI / 2; L.ring.position.copy(gp); board.add(L.ring);
  L.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.75, 5.5, 28, 1, true), new THREE.MeshBasicMaterial({ map: TX.beam, color: 0xffd45e, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  L.beam.position.set(gp.x, 2.75, gp.z); board.add(L.beam);
  L.star = makeStar(0.46); L.star.position.set(gp.x, 1.6, gp.z); L.star.userData.home = L.star.position.clone(); board.add(L.star);
  const half = (L.n * TILE) / 2 + 2;
  Object.assign(key.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 40 }); key.shadow.camera.updateProjectionMatrix();
}

/* ================= KARAKTER ================= */
const hero = { g: null, inner: null, mixer: null, act: {}, nodes: {}, rest: {}, c: 0, r: 0, face: 0, mode: 'idle', handStar: null, tip: new THREE.Vector3() };
function heroRest() { for (const k in hero.nodes) { hero.nodes[k].position.copy(hero.rest[k].p); hero.nodes[k].quaternion.copy(hero.rest[k].q); hero.nodes[k].scale.copy(hero.rest[k].s); } }
function heroPlay(name, o = {}) {
  if (!hero.mixer) return;
  hero.mixer.stopAllAction(); heroRest();
  const a = hero.act[name]; if (!a) return;
  a.reset(); a.timeScale = o.ts || 1; a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once; a.play();
  hero.mode = name;
}
function heroPose() { if (hero.mixer) hero.mixer.stopAllAction(); heroRest(); hero.mode = 'pose'; }
const QX = new THREE.Quaternion(), EU = new THREE.Euler();
function setRot(name, x, y, z) { const n = hero.nodes[name]; if (!n) return; EU.set(x, y, z); QX.setFromEuler(EU); n.quaternion.copy(hero.rest[name].q).multiply(QX); }
function placeHero(c, r) { hero.c = c; hero.r = r; hero.g.position.copy(cellPos(c, r, 0)); }
const DIRV = { up: [0, -1, Math.PI], down: [0, 1, 0], left: [-1, 0, -Math.PI / 2], right: [1, 0, Math.PI / 2] };
function angTo(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d; }

/* ================= LEVEL ACAK ================= */
const TIERS = {
  mudah: { name: 'MUDAH', n: 3, lens: [3, 3, 4, 4, 4], decoy: 0, ghost: true, mult: 1 },
  sedang: { name: 'SEDANG', n: 4, lens: [5, 5, 6, 6, 6], decoy: 1, ghost: true, mult: 1.5 },
  sulit: { name: 'SULIT', n: 5, lens: [7, 7, 8, 8, 9], decoy: 2, ghost: false, mult: 2 }
};
function genLevel(n, len, decoys) {
  const inb = (c, r) => c >= 0 && r >= 0 && c < n && r < n;
  const nb = (c, r) => [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].filter(([a, b]) => inb(a, b));
  for (let tries = 0; tries < 4000; tries++) {
    const s = [Math.floor(Math.random() * n), Math.floor(Math.random() * n)];
    const path = [s]; const has = (c, r) => path.some((p) => p[0] === c && p[1] === r);
    let ok = true;
    while (path.length < len + 1) {
      const [c, r] = path[path.length - 1];
      const opts = nb(c, r).filter(([a, b]) => !has(a, b) && nb(a, b).filter(([x, y]) => has(x, y)).length === 1);
      if (!opts.length) { ok = false; break; }
      path.push(pick(opts));
    }
    if (!ok) continue;
    const g = path[path.length - 1];
    if (Math.abs(g[0] - s[0]) + Math.abs(g[1] - s[1]) < Math.min(len, 2)) continue;
    let turns = 0; for (let i = 2; i < path.length; i++) { const d1 = [path[i - 1][0] - path[i - 2][0], path[i - 1][1] - path[i - 2][1]], d2 = [path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]]; if (d1[0] !== d2[0] || d1[1] !== d2[1]) turns++; }
    if (turns < (len >= 5 ? 2 : 1)) continue;
    const map = Array.from({ length: n }, () => Array(n).fill(0)); path.forEach(([c, r]) => { map[r][c] = 1; });
    // jebakan pengecoh: petak aman buntu yang menempel pada 1 petak jalur (bukan awal/tujuan)
    let added = 0;
    const cells = []; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push([c, r]);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (const [c, r] of cells) {
      if (added >= decoys) break;
      if (map[r][c]) continue;
      const touch = nb(c, r).filter(([a, b]) => map[b][a]);
      if (touch.length !== 1) continue;
      const [tc, tr] = touch[0]; const idx = path.findIndex((p) => p[0] === tc && p[1] === tr);
      if (idx <= 0 || idx >= path.length - 1) continue;
      map[r][c] = 1; added++;
    }
    if (added < decoys && tries < 3000) continue;
    const dirs = []; for (let i = 1; i < path.length; i++) { const dc = path[i][0] - path[i - 1][0], dr = path[i][1] - path[i - 1][1]; dirs.push(dc === 1 ? 'right' : dc === -1 ? 'left' : dr === 1 ? 'down' : 'up'); }
    return { n, map, path, dirs };
  }
  // cadangan (tidak seharusnya terpakai)
  return genLevel(n, Math.max(2, len - 1), 0);
}

/* ================= STATUS GAME ================= */
const G = { state: 'boot', tier: 'mudah', lv: 0, levels: [], moves: [], attempts: 0, stars: 0, score: 0, levelStars: [], busy: false, idle: 0, demo: null };
const ui = {
  hud: $('#hud'), plan: $('#plan'), pad: $('#pad'), slots: $('#slots'), tip: $('#tip'), go: $('#bGo'),
  sTitle: $('#sTitle'), sSel: $('#sSel'), banner: $('#banner'), count: $('#count'), pWin: $('#pWin'), pLose: $('#pLose'), pEnd: $('#pEnd')
};
function show(el, on) { el.classList.toggle('off', !on); }
function screen(el, on) { el.classList.toggle('on', on); }
function closePops() { [ui.pWin, ui.pLose, ui.pEnd].forEach((p) => p.classList.remove('on')); clearInterval(G.autoT); }
const ICON = { up: 'fa-arrow-up', down: 'fa-arrow-down', left: 'fa-arrow-left', right: 'fa-arrow-right' };
function renderSlots() {
  const lv = G.levels[G.lv]; const len = lv.dirs.length;
  if (ui.slots.children.length !== len) { ui.slots.innerHTML = ''; for (let i = 0; i < len; i++) { const d = document.createElement('div'); d.className = 'slot'; ui.slots.appendChild(d); } }
  [...ui.slots.children].forEach((s, i) => {
    const m = G.moves[i]; const want = m ? `<i class="fa-solid ${ICON[m]}"></i>` : '';
    if (s.dataset.m !== (m || '')) { s.innerHTML = want; s.dataset.m = m || ''; }
    s.className = 'slot' + (m ? ' f' : '');
  });
  const full = G.moves.length === len;
  ui.go.disabled = !full || G.state !== 'plan'; ui.go.classList.toggle('ready', full && G.state === 'plan');
  if (G.state === 'plan') {
    ui.tip.innerHTML = full ? 'Rute siap! Tekan <b>JALAN!</b>' : (G.moves.length === 0 ? `Tekan panah untuk menyusun <b>${len} langkah</b>. Hindari lantai X!` : `Langkah ${G.moves.length} dari ${len} · sisa <b>${len - G.moves.length}</b>`);
  }
  updateGhosts();
}
function hudUpdate() {
  $('#hTier').textContent = TIERS[G.tier].name; $('#hLv').textContent = (G.lv + 1) + '/' + G.levels.length; $('#hStar').textContent = G.stars;
  $('#padLv').textContent = 'MISI ' + (G.lv + 1) + ' / ' + G.levels.length;
}

/* ---- jejak bantuan (tingkat Mudah & Sedang) ---- */
const ghostTex = {};
function ghostTexture(i, bad) {
  const k = i + (bad ? 'b' : 'g'); if (ghostTex[k]) return ghostTex[k];
  return (ghostTex[k] = canvasTex(128, 128, (g) => {
    g.fillStyle = bad ? 'rgba(255,80,110,.95)' : 'rgba(64,226,255,.95)'; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.fill();
    g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke();
    g.fillStyle = '#fff'; g.font = '900 56px Poppins, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(bad ? '!' : String(i), 64, 68);
  }));
}
function simulate(moves) {
  let c = L.start[0], r = L.start[1]; const out = [];
  for (const m of moves) {
    c += DIRV[m][0]; r += DIRV[m][1];
    const inside = c >= 0 && r >= 0 && c < L.n && r < L.n; const safe = inside && L.map[r][c] === 1;
    out.push({ c, r, inside, safe, goal: c === L.goal[0] && r === L.goal[1] });
    if (!safe) break;
  }
  return out;
}
function updateGhosts() {
  L.ghosts.forEach((g) => { board.remove(g); g.material.dispose(); }); L.ghosts = [];
  const lv = G.levels[G.lv]; if (!lv || !TIERS[G.tier].ghost || G.state !== 'plan') return;
  const sim = simulate(G.moves);
  sim.forEach((s, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ghostTexture(i + 1, !s.safe), transparent: true, depthTest: false }));
    const p = cellPos(s.c, s.r, s.inside ? 0.9 : 0.35); sp.position.copy(p); sp.scale.setScalar(0.85); sp.renderOrder = 30;
    sp.userData.ghost = true; sp.userData.t0 = NOW; board.add(sp); L.ghosts.push(sp);
  });
}

/* ================= KAMERA: BINGKAI PAPAN ================= */
const tmpCam = new THREE.PerspectiveCamera();
function frameBoard(mode) {
  const half = (L.n * TILE) / 2;
  const pts = []; for (const x of [-half, half]) for (const z of [-half, half]) for (const y of [-0.6, 0.4]) pts.push(new THREE.Vector3(x, y, z));
  pts.push(new THREE.Vector3(0, 2.6, -half + TILE / 2));
  let top = 70, bottom = H - 10;
  const rc = (el) => el.getBoundingClientRect();
  const UIS = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  const planB = ui.plan.offsetTop + ui.plan.offsetHeight * UIS, padT = ui.pad.offsetTop + ui.pad.offsetHeight * (1 - UIS);
  if (mode === 'plan') { top = planB + 6; bottom = padT - 6; }
  else if (mode === 'run') { top = planB + 6; bottom = H - 16; }
  else if (mode === 'title') { const t = rc($('#ttl')); top = t.bottom + 4; bottom = H - 6; if (bottom - top < H * 0.3) top = H * 0.62; }
  if (mode === 'plan' && bottom - top < 160) { top = planB - 30; }
  const pitch = mode === 'title' ? 0.74 : 0.98; let yaw = 0;
  let d = 20; let ext;
  // layar judul: kamera berayun ke kiri-kanan, jadi ukur juga posisi ayunan terjauh
  const amp = mode === 'title' ? (W < 600 ? 0.1 : 0.24) : 0;
  const projAll = () => { const r = []; for (const yv of amp ? [0, amp, -amp] : [0]) { yaw = yv; r.push(proj1()); } yaw = 0; return { x0: Math.min(...r.map((e) => e.x0)), x1: Math.max(...r.map((e) => e.x1)), y0: Math.min(...r.map((e) => e.y0)), y1: Math.max(...r.map((e) => e.y1)) }; };
  const proj1 = () => {
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    tmpCam.fov = 42; tmpCam.aspect = W / H; tmpCam.position.set(Math.sin(yaw) * cp * d, sp * d, Math.cos(yaw) * cp * d); tmpCam.lookAt(0, 0, 0); tmpCam.updateProjectionMatrix(); tmpCam.updateMatrixWorld();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { const v = p.clone().project(tmpCam); const px = (v.x * 0.5 + 0.5) * W, py = (-v.y * 0.5 + 0.5) * H; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    return { x0, x1, y0, y1 };
  };
  const proj = projAll;
  for (let i = 0; i < 5; i++) {
    ext = proj(); const tt = mode === 'title'; const k = Math.max((ext.y1 - ext.y0) / ((bottom - top) * (tt ? 0.92 : 0.94)), (ext.x1 - ext.x0) / (W * (W < 600 ? (tt ? 0.9 : 0.94) : 0.8)));
    d = clamp(d * k, 7, 60);
  }
  ext = proj();
  Object.assign(cg, { tx: 0, ty: 0, tz: 0, dist: d, pitch, yaw, shift: (ext.y0 + ext.y1) / 2 - (top + bottom) / 2, shiftX: 0, fov: 42 });
}

/* ================= ALUR LAYAR ================= */
function setState(s) { G.state = s; G.idle = 0; document.body.dataset.state = s; }
function toTitle() {
  killAll(); closePops(); setState('title');
  screen(ui.sTitle, true); screen(ui.sSel, false); show(ui.hud, false); show(ui.plan, false); show(ui.pad, false);
  music('astro-judul');
  startDemo();
}
function toSelect() {
  killAll(); closePops(); setState('select'); stopDemoFx();
  screen(ui.sTitle, false); screen(ui.sSel, true); show(ui.hud, false); show(ui.plan, false); show(ui.pad, false);
  music('astro-judul');
}
async function startSession(tier) {
  killAll(); closePops(); G.tier = tier; G.lv = 0; G.stars = 0; G.score = 0; G.levelStars = [];
  const T = TIERS[tier]; G.levels = T.lens.map((len) => genLevel(T.n, len, T.decoy));
  screen(ui.sSel, false); screen(ui.sTitle, false);
  music('astro');
  startLevel(true);
}
async function startLevel(intro) {
  killAll(); closePops(); const gen = GEN;
  const lv = G.levels[G.lv]; G.moves = []; G.attempts = 0;
  setState('intro'); hudUpdate();
  buildBoard(lv); heroToStart(false);
  show(ui.hud, true); show(ui.plan, true); show(ui.pad, false);
  ui.slots.innerHTML = ''; renderSlots(); ui.tip.innerHTML = '';
  frameBoard('plan'); cg.dist *= 1.25; cg.pitch = 0.75; camSnap(); frameBoard('plan');
  camK = 1.6;
  // tiles muncul satu per satu
  const tiles = Object.values(L.tiles); tiles.forEach((t) => { t.scale.setScalar(0.01); });
  L.star.scale.setScalar(0.01); L.beam.material.opacity = 0; hero.g.visible = false;
  tiles.sort((a, b) => (a.userData.c + a.userData.r) - (b.userData.c + b.userData.r));
  tiles.forEach((t, i) => { wait(0.15 + i * 0.035).then(() => { if (gen !== GEN) return; tween(0.45, (e) => t.scale.setScalar(Math.max(0.01, e)), E.back); if (i % 3 === 0) sfx('tap', { vol: 0.25, rate: 0.8 + i * 0.03 }); }); });
  // banner
  $('#bn1').textContent = 'MISI ' + (G.lv + 1) + ' DARI ' + G.levels.length + ' · ' + TIERS[G.tier].name;
  $('#bn2').textContent = pick(['Ambil bintangnya!', 'Cari jalan yang aman!', 'Ayo, susun langkahnya!']);
  ui.banner.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.18 }, { opacity: 1, transform: 'scale(1)', offset: 0.3 }, { opacity: 1, offset: 0.82 }, { opacity: 0, transform: 'translateY(-30px)' }], { duration: 2000, easing: 'ease-out' });
  sfx('muncul', { vol: 0.6 });
  await wait(0.7 + tiles.length * 0.035); if (gen !== GEN) return;
  tween(0.6, (e) => { L.star.scale.setScalar(Math.max(0.01, e)); L.beam.material.opacity = 0.32 * e; }, E.back); sfx('kilau', { vol: 0.5 });
  await wait(0.4); if (gen !== GEN) return;
  await heroBeamIn(); if (gen !== GEN) return;
  await wait(0.35); if (gen !== GEN) return;
  // hitung mundur
  if (intro || G.lv === 0) {
    for (const t of ['3', '2', '1']) { countPop(t); sfx('bip', { vol: 0.7 }); await wait(0.62); if (gen !== GEN) return; }
    countPop('MULAI!', true); sfx('bip-mulai', { vol: 0.7 });
  } else { countPop('MULAI!', true); sfx('bip-mulai', { vol: 0.7 }); }
  camK = 3.2;
  setState('plan'); show(ui.pad, true); renderSlots();
  await wait(0.05); frameBoard('plan');
  if (G.attempts >= 2) await playHint();
}
function countPop(t, big) {
  ui.count.innerHTML = `<span>${t}</span>`;
  ui.count.firstChild.style.fontSize = big ? 'clamp(70px,15vw,150px)' : '';
  ui.count.firstChild.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(.92)', opacity: 1, offset: 0.25 }, { transform: 'scale(1)', opacity: 1, offset: 0.4 }, { transform: 'scale(1)', opacity: 1, offset: 0.75 }, { transform: 'scale(.6)', opacity: 0 }], { duration: big ? 900 : 600, easing: 'ease-out', fill: 'forwards' });
}

/* ---- karakter muncul (sorot teleport) ---- */
function heroToStart(vis = true) { placeHero(L.start[0], L.start[1]); hero.face = facingFor(L.start); hero.g.rotation.set(0, hero.face, 0); hero.inner.position.y = 0; hero.inner.scale.set(1, 1, 1); hero.g.scale.setScalar(1); hero.g.visible = vis; heroPlay('idle'); detachHandStar(); }
function facingFor(s) {
  // menghadap ke langkah pertama yang benar supaya terasa "siap jalan"
  const d = G.levels[G.lv] ? G.levels[G.lv].dirs[0] : 'down'; return DIRV[d][2];
}
async function heroBeamIn() {
  const p = cellPos(L.start[0], L.start[1], 0);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 7, 24, 1, true), new THREE.MeshBasicMaterial({ map: TX.beam, color: 0x5fe9ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.set(p.x, 3.5, p.z); board.add(beam);
  sfx('teleport', { vol: 0.7 });
  tween(0.25, (e) => { beam.material.opacity = e * 0.9; });
  for (let i = 0; i < 14; i++) FXA.spawn({ p: new THREE.Vector3(p.x + rnd(-0.6, 0.6), rnd(0.2, 2.6), p.z + rnd(-0.6, 0.6)), v: new THREE.Vector3(0, rnd(1, 3), 0), life: rnd(0.5, 0.9), s0: rnd(0.18, 0.32), s1: 0.02, c: CYAN, f: 1, spin: 3 });
  await wait(0.18);
  hero.g.visible = true; hero.g.scale.setScalar(0.01);
  await tween(0.4, (e) => { hero.g.scale.set(Math.max(0.01, e * (1 - 0.15 * Math.sin(e * Math.PI))), Math.max(0.01, e * (1 + 0.2 * Math.sin(e * Math.PI))), Math.max(0.01, e)); }, E.back);
  puff(p, 6, [0.7, 0.95, 1], 1.4);
  tween(0.35, (e) => { beam.material.opacity = 0.9 * (1 - e); }).then(() => { board.remove(beam); beam.geometry.dispose(); beam.material.dispose(); });
}

/* ---- petunjuk (setelah 2x gagal) ---- */
async function playHint() {
  const gen = GEN; const lv = G.levels[G.lv];
  ui.tip.innerHTML = '<b>Petunjuk:</b> ikuti kilau bintang kecil!';
  for (let i = 1; i < lv.path.length; i++) {
    const [c, r] = lv.path[i]; const p = cellPos(c, r, 0.5);
    burst(p, 10, { sp0: 1, sp1: 2.4, g: 2, s0: 0.25, s1: 0.4, cols: [GOLD, WHITE], f: [1, 3], l0: 0.5, l1: 0.8 });
    const t = L.tiles[c + ',' + r]; if (t) tween(0.35, (e, q) => { t.position.y = Math.sin(q * Math.PI) * 0.25; });
    sfx('bintang', { vol: 0.45, rate: 0.9 + i * 0.07 });
    await wait(0.42); if (gen !== GEN) return;
  }
  renderSlots();
}

/* ================= INPUT ================= */
function addMove(d) {
  if (G.state !== 'plan') return;
  const len = G.levels[G.lv].dirs.length;
  if (G.moves.length >= len) { sfx('salah', { vol: 0.6 }); ui.slots.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 260 }); return; }
  G.moves.push(d); sfx('tap', { vol: 0.8, rate: 0.9 + G.moves.length * 0.07 });
  renderSlots();
  const s = ui.slots.children[G.moves.length - 1]; if (s) s.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
  // karakter menoleh ke arah langkah pertama
  if (G.moves.length === 1) { const tgt = angTo(hero.face, DIRV[d][2]); const a0 = hero.face; hero.face = tgt; tween(0.18, (e) => { hero.g.rotation.y = lerp(a0, tgt, e); }); }
}
function undoMove() {
  if (G.state !== 'plan' || !G.moves.length) return;
  G.moves.pop(); sfx('hapus', { vol: 0.7 }); renderSlots();
}
$$('.dp .k').forEach((b) => b.addEventListener('click', () => { addMove(b.dataset.dir); G.idle = 0; }));
$('#bUndo').addEventListener('click', () => { undoMove(); G.idle = 0; });
ui.go.addEventListener('click', () => { G.idle = 0; runMoves(); });
window.addEventListener('keydown', (e) => {
  G.idle = 0;
  const k = e.key;
  const map = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
  if (G.state === 'plan') {
    if (map[k]) { e.preventDefault(); addMove(map[k]); const b = $(`.dp .k[data-dir="${map[k]}"]`); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 120); }
    else if (k === 'Backspace' || k === 'z' || k === 'Z') { e.preventDefault(); undoMove(); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); runMoves(); }
  } else if (G.state === 'title' && (k === 'Enter' || k === ' ')) { e.preventDefault(); $('#bPlay').click(); }
  else if (k === 'Enter' && ui.pWin.classList.contains('on')) { e.preventDefault(); $('#bNext').click(); }
  else if (k === 'Enter' && ui.pLose.classList.contains('on')) { e.preventDefault(); $('#bRetry').click(); }
});
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { G.idle = 0; }, { passive: true }));

/* ================= MENJALANKAN LANGKAH ================= */
function hopTo(target, i) {
  const from = hero.g.position.clone(); const to = target.clone();
  heroPlay('jump', { once: true, ts: 0.5 / 0.42 });
  sfx('lompat', { vol: 0.6, rate: 1 + i * 0.035 });
  return tween(0.42, (e, p) => {
    hero.g.position.x = lerp(from.x, to.x, e); hero.g.position.z = lerp(from.z, to.z, e);
    hero.g.position.y = Math.sin(p * Math.PI) * 1.05 + lerp(from.y, to.y, p);
    const sq = p < 0.12 ? 1 - Math.sin(p / 0.12 * Math.PI) * 0.12 : 1 + Math.sin(Math.min(1, (p - 0.12) / 0.5) * Math.PI) * 0.08;
    hero.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  }, E.lin);
}
async function land(i) {
  const p = hero.g.position.clone();
  sfx('mendarat', { vol: 0.7 });
  puff(p, 6);
  const t = L.tiles[hero.c + ',' + hero.r]; if (t) tween(0.25, (e, q) => { t.position.y = -Math.sin(q * Math.PI) * 0.12; });
  await tween(0.16, (e, q) => { const s = 1 - Math.sin(q * Math.PI) * 0.16; hero.inner.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }, E.lin);
  hero.inner.scale.set(1, 1, 1);
}
async function runMoves() {
  const lv = G.levels[G.lv];
  if (G.state !== 'plan' || G.moves.length !== lv.dirs.length) return;
  setState('run'); G.attempts++; const gen = GEN;
  sfx('jalan', { vol: 0.7 }); renderSlots();
  updateGhosts();
  show(ui.pad, false); ui.tip.innerHTML = 'Astronot berjalan…';
  frameBoard('run'); cg.dist *= 0.86;
  await wait(0.35); if (gen !== GEN) return;
  const slots = [...ui.slots.children];
  for (let i = 0; i < G.moves.length; i++) {
    const m = G.moves[i]; const [dc, dr, ang] = DIRV[m];
    slots.forEach((s, k) => { s.classList.toggle('now', k === i); s.classList.toggle('ok', k < i); });
    // menoleh
    const a0 = hero.g.rotation.y, a1 = angTo(a0, ang); hero.face = a1;
    if (Math.abs(a1 - a0) > 0.01) await tween(0.1, (e) => { hero.g.rotation.y = lerp(a0, a1, e); });
    const nc = hero.c + dc, nr = hero.r + dr; const inside = nc >= 0 && nr >= 0 && nc < L.n && nr < L.n; const safe = inside && L.map[nr][nc] === 1;
    const to = cellPos(nc, nr, 0);
    // kamera mengikuti pelan
    cg.tx = lerp(0, to.x, 0.35); cg.tz = lerp(0, to.z, 0.35);
    await hopTo(to, i); if (gen !== GEN) return;
    hero.c = nc; hero.r = nr;
    if (!safe) { slots[i].classList.remove('now'); slots[i].classList.add('bad'); await fallAway(inside ? 'trap' : 'out', m); return; }
    await land(i); if (gen !== GEN) return;
    slots[i].classList.add('ok');
    if (nc === L.goal[0] && nr === L.goal[1]) { slots.forEach((s) => { s.classList.remove('now'); s.classList.add('ok'); }); await victory(); return; }
    heroPlay('idle');
    await wait(0.12); if (gen !== GEN) return;
  }
  slots.forEach((s) => s.classList.remove('now'));
  await shrug();
}

/* ---- gagal: lantai X runtuh / keluar papan ---- */
const DEB_GEO = new THREE.BoxGeometry(0.34, 0.22, 0.34);
const DEB_MATS = [new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: 0x3a2438, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: 0xffc45c, roughness: 0.6 })];
function flail(q, k = 1) {
  setRot('arm-left', 0, 0, (0.85 + Math.sin(q * 38) * 0.45) * k); setRot('arm-right', 0, 0, (-0.85 - Math.sin(q * 38 + 1) * 0.45) * k);
  setRot('leg-left', Math.sin(q * 30) * 0.55, 0, 0); setRot('leg-right', -Math.sin(q * 30) * 0.55, 0, 0);
  setRot('antenna', 0, 0, Math.sin(q * 26) * 0.4);
}
async function fallAway(kind, mv = 'up') {
  const gen = GEN; const p = hero.g.position.clone();
  heroPose(); ui.tip.innerHTML = kind === 'trap' ? 'Oh tidak, lantainya runtuh!' : 'Oh tidak, keluar papan!';
  if (kind === 'trap') {
    const t = L.tiles[hero.c + ',' + hero.r];
    sfx('mendarat', { vol: 0.6 }); sfx('retak', { vol: 0.9 });
    // ubin bergetar & retak
    await tween(0.34, (e, q) => {
      if (t) { t.position.x = t.userData.base.x + Math.sin(q * 70) * 0.07 * q; t.position.z = t.userData.base.z + Math.cos(q * 53) * 0.05 * q; }
      hero.g.position.x = p.x + Math.sin(q * 70) * 0.05 * q; flail(q, q);
      if (Math.random() < 0.5) FXA.spawn({ p: new THREE.Vector3(p.x + rnd(-1, 1), 0.05, p.z + rnd(-1, 1)), v: new THREE.Vector3(rnd(-1, 1), rnd(1.5, 3), rnd(-1, 1)), g: 8, life: 0.5, s0: rnd(0.12, 0.22), s1: 0.02, c: [1, 0.6, 0.25], f: 0 });
    }, E.lin);
    if (gen !== GEN) return;
    shakeAmp = 0.4; vignette(); sfx('retak', { vol: 0.6, rate: 0.8 });
    // ubin jatuh utuh (seperti pintu jebakan), serpihan kecil berhamburan
    if (t) {
      const b = t.userData.base; const rx = rnd(-1.2, 1.2), rz = rnd(-1.2, 1.2);
      tween(1.3, (e, q) => { t.position.set(b.x, -q * q * 14, b.z); t.rotation.set(rx * q, 0, rz * q); }, E.lin).then(() => { t.visible = false; t.rotation.set(0, 0, 0); });
      for (let i = 0; i < 9; i++) {
        const m = new THREE.Mesh(DEB_GEO, DEB_MATS[i % 3]); const a = rnd(0, 6.28), r0 = rnd(0.5, 1.1);
        m.position.set(b.x + Math.cos(a) * r0, -0.1, b.z + Math.sin(a) * r0); m.scale.setScalar(rnd(0.5, 1)); board.add(m);
        const v = new THREE.Vector3(Math.cos(a) * rnd(1, 2.5), rnd(1, 3), Math.sin(a) * rnd(1, 2.5)), sp = new THREE.Vector3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)); const s0 = m.scale.x;
        tween(1.1, (e, q) => { const tt = q * 1.1; m.position.set(b.x + Math.cos(a) * r0 + v.x * tt, -0.1 + v.y * tt - 9 * tt * tt, b.z + Math.sin(a) * r0 + v.z * tt); m.rotation.set(sp.x * tt, sp.y * tt, sp.z * tt); m.scale.setScalar(s0 * (1 - q * 0.7)); }, E.lin).then(() => board.remove(m));
      }
    }
    puff(p, 9, [0.82, 0.7, 0.78], 2);
    // jeda kartun: melayang sebentar sambil panik, lalu jatuh ke jurang
    sfx('peluit', { vol: 0.85, delay: 0.12 });
    await tween(0.3, (e, q) => { flail(q); hero.g.position.y = p.y + Math.sin(q * Math.PI) * 0.15; }, E.lin);
    if (gen !== GEN) return;
    cg.ty = -1.4; cg.pitch = Math.min(1.12, cg.pitch + 0.1);
    const r0 = hero.g.rotation.clone();
    await tween(1.1, (e, q) => {
      hero.g.position.y = p.y - q * q * 15; hero.g.rotation.set(r0.x - q * 1.2, r0.y + q * 2.5, r0.z);
      hero.g.scale.setScalar(Math.max(0.05, 1 - q * 0.6)); flail(q + 0.3);
    }, E.lin);
  } else {
    // keluar papan: astronot melayang hanyut ke luar angkasa
    shakeAmp = 0.15; vignette();
    const [dc, dr] = DIRV[mv];
    await tween(0.36, (e, q) => { flail(q); setRot('torso', 0.35 * Math.sin(q * Math.PI), 0, 0); hero.g.position.y = p.y + Math.sin(q * Math.PI) * 0.1; }, E.lin);
    if (gen !== GEN) return;
    sfx('peluit', { vol: 0.8 });
    const dir = new THREE.Vector3(dc, 0.85, dr).normalize(); const r0 = hero.g.rotation.clone();
    await tween(1.35, (e, q) => {
      hero.g.position.copy(p).addScaledVector(dir, E.in2(q) * 9);
      hero.g.rotation.set(r0.x + q * 2.2, r0.y + q * 3, r0.z + q * 1.6); hero.g.scale.setScalar(Math.max(0.03, 1 - E.in2(q) * 0.95)); flail(q + 0.4);
      if (Math.random() < 0.6) FXA.spawn({ p: hero.g.position.clone().add(new THREE.Vector3(rnd(-0.3, 0.3), 0.5, rnd(-0.3, 0.3))), v: new THREE.Vector3(0, 0, 0), life: 0.6, s0: 0.25 * hero.g.scale.x + 0.05, s1: 0.01, c: CYAN, f: 1, spin: 3 });
    }, E.lin);
  }
  if (gen !== GEN) return;
  hero.g.visible = false; hero.g.rotation.set(0, hero.face, 0); hero.g.scale.setScalar(1);
  await wait(0.15); if (gen !== GEN) return;
  showLose(kind);
}
async function shrug() {
  const gen = GEN; heroPose(); sfx('salah', { vol: 0.6 });
  const a0 = hero.g.rotation.y, a1 = angTo(a0, 0);
  await tween(0.5, (e, q) => { hero.g.rotation.y = lerp(a0, a1, e); setRot('arm-left', 0, 0, 0.45 * e); setRot('arm-right', 0, 0, -0.45 * e); setRot('antenna', 0, 0, Math.sin(q * 12) * 0.3); setRot('torso', 0, 0, 0.12 * e); });
  if (gen !== GEN) return;
  await wait(0.6); if (gen !== GEN) return;
  showLose('short');
}

/* ---- menang: bintang terbang ke tangan, karakter mengangkat bintang ---- */
function armTip() {
  const arm = hero.nodes['arm-right']; arm.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(arm.matrixWorld).invert(); const box = new THREE.Box3(); const v = new THREE.Vector3();
  let far = new THREE.Vector3(), fd = -1;
  arm.traverse((o) => { if (o.isMesh) { const pos = o.geometry.attributes.position; const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); box.expandByPoint(v); const d = v.x * v.x + v.y * v.y + v.z * v.z; if (d > fd) { fd = d; far.copy(v); } } } });
  // arah lengan = sumbu dengan rentang terbesar, ujung = sisi terjauh pada sumbu itu
  const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
  const ax = sz.x >= sz.y && sz.x >= sz.z ? 'x' : sz.y >= sz.z ? 'y' : 'z';
  const tip = c.clone(); tip[ax] = Math.abs(box.min[ax]) > Math.abs(box.max[ax]) ? box.min[ax] : box.max[ax];
  hero.armDir = new THREE.Vector3(); hero.armDir[ax] = Math.sign(tip[ax]) || -1;
  return tip;
}
function attachHandStar() {
  detachHandStar();
  const s = makeStar(0.3); board.add(s); hero.handStar = s; placeHandStar(); return s;
}
function handPoint(extra = 0.42) {
  const arm = hero.nodes['arm-right']; arm.updateMatrixWorld(true);
  const ws = new THREE.Vector3(); arm.getWorldScale(ws);
  const p = hero.tip.clone().addScaledVector(hero.armDir, extra / ws.x);
  return arm.localToWorld(p);
}
function placeHandStar() { if (!hero.handStar) return; const p = handPoint(0.16); p.y += 0.3; board.worldToLocal(p); hero.handStar.position.copy(p); }
function detachHandStar() { if (hero.handStar) { hero.handStar.parent && hero.handStar.parent.remove(hero.handStar); hero.handStar = null; } }
async function victory() {
  const gen = GEN; setState('celebrate');
  const st = L.star; const p = hero.g.position.clone();
  heroPose();
  // hadap kamera + ancang-ancang
  const a0 = hero.g.rotation.y, a1 = angTo(a0, 0); hero.face = a1;
  Object.assign(cg, { tx: p.x, ty: 0.95, tz: p.z, dist: 6.2, pitch: 0.24, yaw: -0.34 });
  // karakter diletakkan di area yang tidak tertutup pop up (kiri pada layar lebar, atas pada layar tegak)
  const scrTarget = () => { if (W > H * 1.15 && W >= 820) { cg.shiftX = W * 0.2; cg.shift = H * 0.04; } else { cg.shiftX = 0; cg.shift = H * 0.25; cg.dist *= W < H * 0.8 ? 1.3 : 1.1; } };
  scrTarget(); camK = 4.5;
  const sp0 = st.position.clone();
  const b0 = L.beam.material.opacity; tween(0.35, (e) => { L.beam.scale.set(1 - e * 0.8, 1, 1 - e * 0.8); }); 
  await tween(0.38, (e) => {
    hero.g.rotation.y = lerp(a0, a1, e);
    st.scale.setScalar(1 + 0.35 * Math.sin(e * Math.PI)); st.rotation.y *= 0.8; st.userData.mesh.rotation.z += 0.22; st.userData.mesh.rotation.x = -0.55 * (1 - e);
    setRot('arm-right', 0, 0, -0.35 * e); setRot('arm-left', 0, 0, -0.5 * e);
  });
  if (gen !== GEN) return;
  // bintang meluncur ke tangan
  sfx('kilau', { vol: 0.6 });
  hero.g.updateMatrixWorld(true);
  setRot('arm-right', 0, 0.4, -1.0); hero.g.updateMatrixWorld(true);
  const handW = handPoint(0.16); handW.y += 0.3;
  setRot('arm-right', 0, 0, -0.35);
  await tween(0.32, (e) => {
    st.position.lerpVectors(sp0, handW, e); st.position.y += Math.sin(e * Math.PI) * 0.6;
    st.scale.setScalar(lerp(1.35, 0.6, e)); st.userData.mesh.rotation.z += 0.35;
    setRot('arm-right', 0, 0.4 * e, lerp(-0.35, -1.0, E.out(e))); setRot('arm-left', 0, 0, lerp(-0.5, -1.15, e));
  }, E.in2);
  if (gen !== GEN) return;
  // LEDAKAN
  st.visible = false; L.beam.visible = false;
  attachHandStar();
  sfx('koin', { vol: 0.9 }); sfx('kilau', { vol: 0.7, delay: 0.05 });
  jingle(G.attempts === 1 ? 'jingle-sempurna' : 'jingle-menang');
  screenFlash(0.45, 0.4); glowFlash(handW, 0xfff0b0, 6, 0.5); shakeAmp = 0.18;
  shockwave(new THREE.Vector3(p.x, 0.12, p.z), 0xffd34d, 6.5, 0.7);
  shockwave(new THREE.Vector3(p.x, 0.14, p.z), 0x6fe8ff, 4.5, 0.55);
  burst(handW, 34, { sp0: 3, sp1: 8, g: 5, cols: [GOLD, GOLD, WHITE, [1, 0.6, 0.2]], s0: 0.25, s1: 0.55, f: [1, 1, 3], l0: 0.7, l1: 1.3 });
  burst(handW, 14, { sp0: 1.5, sp1: 4, g: 1, cols: [CYAN, PINK, MINT], s0: 0.2, s1: 0.4, f: 0, l0: 0.6, l1: 1 });
  // lompat kecil 2x sambil pompa tangan
  const y0 = 0;
  for (let k = 0; k < 2; k++) {
    await tween(0.42, (e, q) => {
      hero.g.position.y = y0 + Math.sin(q * Math.PI) * (k ? 0.45 : 0.7);
      setRot('arm-right', 0, 0.4, -1.0 - Math.sin(q * Math.PI) * 0.22); setRot('arm-left', 0, 0, -1.15 + Math.sin(q * Math.PI) * 0.15);
      setRot('leg-left', -Math.sin(q * Math.PI) * 0.35, 0, 0); setRot('leg-right', -Math.sin(q * Math.PI) * 0.35, 0, 0);
      setRot('antenna', 0, 0, Math.sin(q * Math.PI * 4) * 0.35);
    }, E.lin);
    if (gen !== GEN) return;
    puff(hero.g.position, 5, [1, 0.95, 0.8], 1.1); sfx('mendarat', { vol: 0.5 });
  }
  hero.mode = 'cheer'; G.cheerT0 = NOW;
  await wait(0.35); if (gen !== GEN) return;
  showWin();
}

/* ================= POP UP ================= */
function starSvg(on) {
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  return `<svg viewBox="-62 -62 124 124"><defs><linearGradient id="${id}" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="${on ? '#fff07a' : '#3a4c8f'}"/><stop offset="1" stop-color="${on ? '#ffad0a' : '#22306a'}"/></linearGradient></defs>
  <path d="${starSvgD(54)}" fill="url(#${id})" stroke="${on ? '#c26a00' : '#4c5fae'}" stroke-width="7" stroke-linejoin="round"/>
  ${on ? `<path d="${starSvgD(30)}" transform="translate(-6 -8)" fill="#fff" opacity=".28"/>` : ''}</svg>`;
}
function countUp(el, to, dur = 900) {
  const t0 = performance.now(); let last = -1;
  const f = () => { const p = Math.min(1, (performance.now() - t0) / dur); const v = Math.round(to * E.out(p)); el.textContent = v.toLocaleString('id-ID'); if (Math.floor(p * 12) !== last) { last = Math.floor(p * 12); if (p < 1) sfx('detak', { vol: 0.3, rate: 1 + p * 0.5 }); } if (p < 1) requestAnimationFrame(f); };
  f();
}
function autoCount(el, sec, txt, fn) {
  clearInterval(G.autoT); let s = sec; el.textContent = txt(s);
  G.autoT = setInterval(() => { s--; if (s <= 0) { clearInterval(G.autoT); fn(); } else el.textContent = txt(s); }, 1000);
}
function showWin() {
  show(ui.plan, false);
  const stars = G.attempts === 1 ? 3 : G.attempts === 2 ? 2 : 1;
  const pts = Math.round([0, 300, 600, 1000][stars] * TIERS[G.tier].mult);
  G.stars += stars; G.score += pts; G.levelStars[G.lv] = stars; hudUpdate();
  setState('result');
  $('#wRib').textContent = stars === 3 ? 'SEMPURNA!' : stars === 2 ? 'HEBAT!' : 'BERHASIL!';
  $('#wMsg').textContent = stars === 3 ? pick(['Sekali coba langsung tepat!', 'Rutenya tepat sekali!']) : pick(['Bintang berhasil diambil!', 'Astronot sampai dengan selamat!']);
  const box = $('#wStars'); box.innerHTML = [0, 1, 2].map((i) => starSvg(i < stars)).join('');
  $('#wScore').textContent = '0';
  const last = G.lv >= G.levels.length - 1; $('#bNext').innerHTML = last ? '<i class="fa-solid fa-trophy"></i> LIHAT HASIL' : 'LANJUT MISI ' + (G.lv + 2) + ' <i class="fa-solid fa-arrow-right"></i>';
  ui.pWin.classList.add('on'); sfx('muncul', { vol: 0.6 });
  confetti(stars === 3 ? 150 : 100);
  [...box.children].forEach((s, i) => setTimeout(() => { s.classList.add('in'); if (i < stars) { sfx('bintang', { vol: 0.8, rate: 1 + i * 0.18 }); } }, 450 + i * 260));
  setTimeout(() => countUp($('#wScore'), pts), 600);
  autoCount($('#wAuto'), 9, (s) => 'Lanjut otomatis dalam ' + s + ' detik', () => $('#bNext').click());
}
function showLose(kind) {
  show(ui.plan, false);
  setState('result');
  const msg = { trap: 'Astronot menginjak lantai bertanda X.', out: 'Astronot keluar dari papan.', short: 'Langkahnya belum sampai ke bintang.' }[kind];
  $('#lMsg').textContent = msg + ' Coba susun lagi, kamu pasti bisa!';
  $('#lHint').textContent = G.attempts >= 2 ? 'Nanti ada petunjuk jalannya, ya!' : '';
  ui.pLose.classList.add('on');
  jingle('jingle-gagal');
  clearInterval(G.autoT);
}
function showEnd() {
  setState('end');
  const tot = G.stars; const T = TIERS[G.tier];
  const MX = G.levels.length * 3;
  $('#eRank').textContent = nilaiAkhir(tot, MX); $('#eStarN').textContent = tot;
  $('#eScore').textContent = '0';
  const col = { mudah: ['#3ef0b0', '#0f9b72'], sedang: ['#5fc8ff', '#2257d6'], sulit: ['#c886ff', '#6a25d0'] }[G.tier];
  $('#badge').innerHTML = `<defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient><linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff07a"/><stop offset="1" stop-color="#ffad0a"/></linearGradient></defs>
    <path d="M38 70 L24 126 L44 116 L54 130 L62 78Z" fill="${col[1]}"/><path d="M82 70 L96 126 L76 116 L66 130 L58 78Z" fill="${col[1]}"/>
    <circle cx="60" cy="56" r="50" fill="url(#bg2)" stroke="#c26a00" stroke-width="5"/><circle cx="60" cy="56" r="38" fill="url(#bg1)"/>
    <path d="${starSvgD(26)}" transform="translate(60 58)" fill="#fff"/><path d="M28 34 A40 40 0 0 1 60 16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`;
  ui.pEnd.classList.add('on');
  jingle('jingle-tamat'); confetti(240, true);
  setTimeout(() => countUp($('#eScore'), G.score, 1400), 700);
  autoBar($('#eAuto'), 25, () => toTitle());
}
// Sempurna! = semua bintang, Hebat! = minimal 60%, selain itu Baik!
function nilaiAkhir(tot, mx) { return tot >= mx ? 'Sempurna!' : tot >= Math.ceil(mx * 0.6) ? 'Hebat!' : 'Baik!'; }
function autoBar(el, sec, fn) { clearInterval(G.autoT); el.innerHTML = '<i style="animation-duration:' + sec + 's"></i>'; let s = sec; G.autoT = setInterval(() => { if (--s <= 0) { clearInterval(G.autoT); fn(); } }, 1000); }
$('#bNext').addEventListener('click', () => {
  if (!ui.pWin.classList.contains('on')) return;
  sfx('klik'); closePops();
  if (G.lv >= G.levels.length - 1) { ui.pWin.classList.remove('on'); showEnd(); return; }
  G.lv++; startLevel(false);
});
$('#bRetry').addEventListener('click', () => { if (!ui.pLose.classList.contains('on')) return; sfx('klik'); closePops(); retryLevel(); });
$('#bLoseMenu').addEventListener('click', () => { sfx('klik'); toSelect(); });
$('#bAgain').addEventListener('click', () => { sfx('pilih'); startSession(G.tier); });
$('#bEndMenu').addEventListener('click', () => { sfx('klik'); toSelect(); });
$('#bEndHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bPlay').addEventListener('click', () => { sfx('pilih'); unlockAudio(); toSelect(); });
$('#bSelBack').addEventListener('click', () => { sfx('klik'); toTitle(); });
$$('.card').forEach((c) => c.addEventListener('click', () => { sfx('pilih'); startSession(c.dataset.tier); }));
async function retryLevel() {
  killAll(); const gen = GEN; const att = G.attempts;
  setState('intro'); G.moves = []; show(ui.plan, true);
  // pulihkan ubin yang runtuh
  Object.values(L.tiles).forEach((t) => { t.rotation.set(0, 0, 0); if (!t.visible || t.position.y < -0.5) { t.visible = true; t.position.copy(t.userData.base).setY(-3); tween(0.5, (e) => { t.position.y = lerp(-3, 0, e); }, E.back); } else t.position.copy(t.userData.base); });
  heroToStart(false);
  renderSlots(); ui.tip.innerHTML = ''; frameBoard('plan');
  await wait(0.3); if (gen !== GEN) return;
  await heroBeamIn(); if (gen !== GEN) return;
  G.attempts = att;
  setState('plan'); show(ui.pad, true); renderSlots(); frameBoard('plan');
  if (G.attempts >= 2) await playHint();
}

/* ---- konfeti 2D ---- */
const fx = $('#fx'), fxc = fx.getContext('2d'); let conf = [];
function sizeFx() { const r = Math.min(2, window.devicePixelRatio || 1); fx.width = W * r; fx.height = H * r; fxc.setTransform(r, 0, 0, r, 0, 0); }
function confetti(n, big) {
  const cols = ['#ffcb2e', '#38e8ff', '#ff5fa2', '#3ef0b0', '#ff8a1f', '#ffffff', '#8f7bff'];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1; const fromTop = big && i % 3 === 0;
    conf.push({ x: fromTop ? rnd(0, W) : (side < 0 ? -10 : W + 10), y: fromTop ? -20 : H * rnd(0.45, 0.75), vx: fromTop ? rnd(-60, 60) : -side * rnd(250, 720), vy: fromTop ? rnd(80, 200) : -rnd(500, 1100),
      w: rnd(6, 12), h: rnd(9, 17), r: rnd(0, 6.28), vr: rnd(-9, 9), c: pick(cols), sh: Math.random() < 0.25 ? 1 : 0, t: 0, ph: rnd(0, 6) });
  }
}
let fxLast = performance.now();
function drawConfetti() {
  const now = performance.now(); const dt = Math.min(0.05, (now - fxLast) / 1000); fxLast = now;
  fxc.clearRect(0, 0, W, H);
  if (!conf.length) return;
  conf = conf.filter((p) => p.y < H + 40 && p.t < 6);
  for (const p of conf) {
    p.t += dt; p.vy += 900 * dt; p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.1 * dt); p.vy = Math.min(p.vy, 260);
    p.x += (p.vx + Math.sin(p.t * 6 + p.ph) * 40) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.r); fxc.scale(Math.cos(p.t * 8 + p.ph), 1); fxc.fillStyle = p.c;
    if (p.sh) { fxc.beginPath(); fxc.arc(0, 0, p.w * 0.5, 0, 7); fxc.fill(); } else fxc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    fxc.restore();
  }
}

/* ================= MODE PAMERAN (layar judul) ================= */
let demoT = null;
function stopDemoFx() { G.demo = null; }
async function startDemo() {
  const gen = GEN;
  const lv = genLevel(4, 6, 0); G.levels = [lv]; G.lv = 0; G.tier = 'sedang';
  buildBoard(lv); heroToStart(true);
  frameBoard('title'); camSnap(); camK = 1.2;
  G.demo = { t0: NOW };
  await wait(1.6); if (gen !== GEN) return;
  // jalankan solusi otomatis berulang
  for (;;) {
    G.moves = lv.dirs.slice();
    for (let i = 0; i < lv.dirs.length; i++) {
      const [dc, dr, ang] = DIRV[lv.dirs[i]];
      const a0 = hero.g.rotation.y, a1 = angTo(a0, ang); hero.face = a1;
      if (Math.abs(a1 - a0) > 0.01) await tween(0.12, (e) => { hero.g.rotation.y = lerp(a0, a1, e); });
      if (gen !== GEN) return;
      const to = cellPos(hero.c + dc, hero.r + dr, 0); await hopTo(to, i); if (gen !== GEN) return;
      hero.c += dc; hero.r += dr; await land(i); if (gen !== GEN) return; heroPlay('idle'); await wait(0.1); if (gen !== GEN) return;
    }
    // rayakan versi pendek (tanpa pop up)
    heroPose(); const p = hero.g.position.clone(); const st = L.star; st.visible = false; L.beam.visible = false;
    const a0 = hero.g.rotation.y, a1 = angTo(a0, 0); hero.face = a1;
    await tween(0.3, (e) => { hero.g.rotation.y = lerp(a0, a1, e); setRot('arm-right', 0, 0, -0.95 * e); setRot('arm-left', 0, 0, -1.15 * e); }); if (gen !== GEN) return;
    attachHandStar(); const hw = handPoint(0.16); hw.y += 0.3;
    sfx('koin', { vol: 0.5 }); glowFlash(hw, 0xfff0b0, 5, 0.5); shockwave(new THREE.Vector3(p.x, 0.12, p.z), 0xffd34d, 6, 0.7);
    burst(hw, 26, { sp0: 3, sp1: 7, g: 5, cols: [GOLD, WHITE, CYAN, PINK], s0: 0.25, s1: 0.5, f: [1, 3], l0: 0.7, l1: 1.2 });
    hero.mode = 'cheer'; G.cheerT0 = NOW;
    await wait(2.6); if (gen !== GEN) return;
    // ulang dengan papan baru
    const tiles = Object.values(L.tiles);
    await tween(0.4, (e) => { tiles.forEach((t) => t.scale.setScalar(Math.max(0.01, 1 - e))); hero.g.scale.setScalar(Math.max(0.01, 1 - e)); }, E.in);
    if (gen !== GEN) return;
    const nl = genLevel(4, pick([5, 6]), 0); G.levels = [nl]; buildBoard(nl); heroToStart(true);
    const nt = Object.values(L.tiles); nt.forEach((t) => t.scale.setScalar(0.01)); hero.g.scale.setScalar(0.01);
    await tween(0.5, (e) => { nt.forEach((t) => t.scale.setScalar(Math.max(0.01, e))); hero.g.scale.setScalar(Math.max(0.01, e)); }, E.back);
    if (gen !== GEN) return;
    lv.dirs = nl.dirs; lv.path = nl.path;
    await wait(0.8); if (gen !== GEN) return;
  }
}

/* ================= MINI GRID DI KARTU ================= */
$$('.card .gr').forEach((g) => {
  const n = +g.dataset.n; const lv = genLevel(n, n === 3 ? 4 : n === 4 ? 6 : 8, 0);
  g.style.gridTemplateColumns = `repeat(${n},1fr)`;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const i = document.createElement('i'); const last = lv.path[lv.path.length - 1];
    if (c === last[0] && r === last[1]) i.className = 'g'; else if (lv.map[r][c]) i.className = 'p'; g.appendChild(i);
  }
});

/* ================= LOOP UTAMA ================= */
let lastT = performance.now(); let fpsAcc = 0, fpsN = 0, tuned = false;
function frame(dt, draw = true) {
  NOW += dt;
  stepTweens();
  if (hero.mixer && hero.mode !== 'pose' && hero.mode !== 'cheer') hero.mixer.update(dt);
  if (hero.mode === 'cheer' && hero.g) {
    const q = NOW - (G.cheerT0 || 0);
    setRot('arm-right', 0, 0.4, -1.02 + Math.sin(q * 5) * 0.07); setRot('arm-left', 0, 0, -1.15 + Math.sin(q * 2.5) * 0.05);
    setRot('antenna', 0, 0, Math.sin(q * 6) * 0.25); setRot('torso', 0, Math.sin(q * 1.6) * 0.1, 0);
    hero.inner.position.y = Math.abs(Math.sin(q * 2.6)) * 0.08;
  }
  if (hero.handStar) { placeHandStar(); hero.handStar.userData.mesh.rotation.y = Math.sin(NOW * 2.2) * 0.45; hero.handStar.userData.halo.material.opacity = 0.6 + Math.sin(NOW * 5) * 0.15; if (Math.random() < dt * 9) { const w = hero.handStar.getWorldPosition(new THREE.Vector3()); FXA.spawn({ p: w.add(new THREE.Vector3(rnd(-0.6, 0.6), rnd(-0.5, 0.6), rnd(-0.6, 0.6))), v: new THREE.Vector3(0, rnd(0.2, 0.8), 0), life: rnd(0.5, 0.9), s0: rnd(0.2, 0.34), s1: 0.02, c: pick([GOLD, WHITE]), f: 1, spin: 2 }); } }
  if (L.star && L.star.visible && G.state !== 'celebrate') {
    const h = L.star.userData.home; L.star.position.y = h.y + Math.sin(NOW * 2.2) * 0.18; L.star.rotation.y = Math.sin(NOW * 1.5) * 0.55; L.star.userData.mesh.rotation.z = Math.sin(NOW * 1.1) * 0.15; L.star.userData.mesh.rotation.x = -0.55;
    L.star.userData.halo.material.opacity = 0.6 + Math.sin(NOW * 4) * 0.15;
    if (Math.random() < dt * 5) FXA.spawn({ p: L.star.position.clone().add(new THREE.Vector3(rnd(-0.8, 0.8), rnd(-0.7, 0.7), rnd(-0.8, 0.8))), v: new THREE.Vector3(0, rnd(0.1, 0.5), 0), life: rnd(0.6, 1.1), s0: rnd(0.2, 0.36), s1: 0.02, c: pick([GOLD, WHITE]), f: 1, spin: 2 });
  }
  if (L.beam) { L.beam.rotation.y += dt * 0.4; L.beam.material.opacity = (L.beam.visible ? 1 : 0) * (0.17 + Math.sin(NOW * 2.4) * 0.05) * (L.star && L.star.scale.x > 0.5 ? 1 : L.star ? L.star.scale.x * 2 : 1); }
  if (L.ring) { const s = 1 + Math.sin(NOW * 3) * 0.05; L.ring.scale.set(s, s, 1); }
  if (L.startRing) L.startRing.material.opacity = 0.45 + Math.sin(NOW * 2.5) * 0.2;
  for (const g of L.ghosts) { const a = Math.min(1, (NOW - g.userData.t0) / 0.2); g.scale.setScalar(0.85 * E.back(a) + Math.sin(NOW * 4) * 0.03); }
  // layar judul: kamera berayun pelan
  if (G.state === 'title') { cg.yaw = Math.sin(NOW * 0.22) * (W < 600 ? 0.1 : 0.24); }
  updateCam(dt);
  updateSky(dt, NOW);
  FXA.update(dt); FXN.update(dt);
  if (draw) renderer.render(scene, camera);
  // diam terlalu lama → kembali ke judul (mode pameran)
  G.idle += dt;
  if ((G.state === 'plan' && G.idle > 75) || (G.state === 'select' && G.idle > 40) || (G.state === 'result' && ui.pLose.classList.contains('on') && G.idle > 45)) toTitle();
}
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  frame(dt); drawConfetti();
  // kualitas otomatis: kalau berat, turunkan resolusi
  if (!tuned && NOW > 2.5) { fpsAcc += dt; fpsN++; if (fpsN >= 90) { tuned = true; if (fpsAcc / fpsN > 0.026 && PR > 1) { PR = 1; renderer.setPixelRatio(PR); renderer.setSize(W, H); } } }
}
function onResize() {
  W = innerWidth; H = innerHeight; renderer.setSize(W, H); sizeFx(); layoutSky();
  if (G.state === 'title') frameBoard('title'); else if (G.state === 'plan' || G.state === 'intro') frameBoard('plan'); else if (G.state === 'run') frameBoard('run');
}
window.addEventListener('resize', onResize);

/* ================= MASUK & KELUAR HALAMAN ================= */
function titleIn() {
  const t = $('#sTitle'); t.classList.remove('masuk'); void t.offsetWidth; t.classList.add('masuk');
  // kamera menukik dari jauh ke papan
  if (G.state === 'title') { cg.dist *= 1; rig.dist = cg.dist * 1.9; rig.pitch = 0.35; }
  sfx('muncul', { vol: 0.5 });
}
window.addEventListener('sbl:masuk', titleIn);
setTimeout(() => { if (!$('#sTitle').classList.contains('masuk')) $('#sTitle').classList.add('masuk'); }, 12000);
$$('a[href="games.html"]').forEach((a) => a.addEventListener('click', (e) => {
  if (!window.SBL) return; e.preventDefault(); sfx('klik');
  AU.vol = 0; // musik meredup
  const r = a.getBoundingClientRect();
  SBL.go('games.html#kembali', { name: 'Sedaya Games', icon: 'assets/img/ikon-portal.webp', tip: 'Kembali ke portal…', x: r.left + r.width / 2, y: r.top + r.height / 2 });
}));

/* ================= MULAI ================= */
if (window.SBL) SBL.set(0.88, 'Menyusun model 3D…');
Promise.all([loadGLB('platform'), loadGLB('indicator-special-cross'), loadGLB('character')]).then(([pl, cr, ch]) => {
  if (window.SBL) SBL.set(0.94, 'Menyiapkan papan…');
  // ubin aman
  pl.scene.traverse((c) => { if (c.isMesh) { c.receiveShadow = true; c.castShadow = true; } });
  const tile = normalize(pl.scene, TILE * 0.94);
  // ubin X (rapuh): platform berwarna kemerahan + tanda X oranye menyala di atasnya
  const trap = tile.clone(true);
  trap.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.color.copy(TRAP_MAT_TINT); } });
  cr.scene.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.color.setHex(0xffb020); c.material.emissive = new THREE.Color(0xff5a00); c.material.emissiveIntensity = 0.45; c.receiveShadow = true; } });
  const cross = normalize(cr.scene, TILE * 0.7); cross.position.y = tile.userData.h + 0.01; trap.add(cross);
  [tile, trap].forEach((t) => { t.children[0].position.y -= tile.userData.h; });
  cross.position.y = 0.02;
  PROTO = { tile, trap };
  // karakter
  const inner = normalize(ch.scene, TILE * 0.55); inner.traverse((c) => { if (c.isMesh) c.castShadow = true; });
  hero.inner = inner; hero.g = new THREE.Group(); hero.g.add(inner); scene.add(hero.g);
  hero.mixer = new THREE.AnimationMixer(ch.scene);
  ch.animations.forEach((clip) => { hero.act[clip.name.toLowerCase()] = hero.mixer.clipAction(clip); });
  ch.scene.traverse((o) => { if (['root', 'torso', 'arm-left', 'arm-right', 'leg-left', 'leg-right', 'antenna'].includes(o.name)) { hero.nodes[o.name] = o; hero.rest[o.name] = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }; } });
  hero.tip = armTip();
  W = innerWidth; H = innerHeight; sizeFx(); layoutSky();
  toTitle(); camSnap();
  if (!DEBUG) loop();
  // layar muat selesai setelah 2 frame pertama tergambar
  let n = 0; const ready = () => { if (++n < 3 && !DEBUG) { requestAnimationFrame(ready); return; } if (window.SBL) SBL.done(); else titleIn(); };
  requestAnimationFrame(ready); if (DEBUG) ready();
}).catch((e) => { console.error(e); window.sbErr && window.sbErr(String(e && e.message || e)); });

// API uji (dipakai untuk cek visual otomatis)
window.AL = { au: AU, gen: genLevel, G, L, hero, rig, cg, tick: async (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) { frame(dt, i === n - 1); await new Promise((r) => setTimeout(r, 0)); } drawConfetti(); }, start: startSession, toTitle, toSelect, showEnd, addMove, runMoves, setMoves: (m) => { G.moves = m.slice(); renderSlots(); }, setRot, heroPose, attachHandStar, frameBoard, camSnap, get NOW() { return NOW; }, poseTest: (arr) => { heroPose(); hero.mode = 'pose'; for (const [n, x, y, z] of arr) setRot(n, x, y, z); }, camTo: (o) => { Object.assign(cg, o); camSnap(); }, heroScr: () => { const v = hero.g.getWorldPosition(new THREE.Vector3()); v.y += 0.8; v.project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; } };
