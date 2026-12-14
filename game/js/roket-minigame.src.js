/* ROKET BINTANG — game berhitung (STEAM) Sedaya Bintang, untuk anak 2–6 tahun.
   Mesin dasar (jam, suara, renderer, latar angkasa, partikel) sama dengan Astro Logic.
   Satu halaman: Judul → Pilih Tingkat → 5 Misi → Hasil. Animasi memakai jam game (NOW) supaya bisa diuji per-frame (?debug=1). */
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


/* =====================================================================
   ROKET BINTANG — isi bahan bakar roket sesuai jumlah cincin, lalu luncurkan.
   Kurang → roket tidak kuat naik. Lebih → roket kepanasan & terbakar di landasan.
   Pas → roket terbang melewati cincin, menembus bintang, lalu ikut bercahaya.
   ===================================================================== */
const V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);
const UP = v3(0, 1, 0);
const QF = MOBILE ? 0.6 : 1; // jumlah partikel di HP dikurangi

/* ---------- tekstur prosedural asap & api ---------- */
function ctexR(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function hsh(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vno(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hsh(xi, yi), b = hsh(xi + 1, yi), c = hsh(xi, yi + 1), d = hsh(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y) { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * vno(x, y); x *= 2.03; y *= 2.03; a *= 0.5; } return s; }
function smokeTex(seed, soft) {
  return ctexR(128, 128, (x) => {
    const im = x.createImageData(128, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      const dx = (i - 64) / 64, dy = (j - 64) / 64, r = Math.sqrt(dx * dx + dy * dy); const n = fbm(i / 22 + seed, j / 22 + seed * 1.7);
      let a = clamp(1 - r * (1.05 + 0.55 * (1 - n)), 0, 1); a = Math.pow(a, soft) * clamp(0.35 + n * 1.1, 0, 1);
      const k = (j * 128 + i) * 4; const sh = 200 + 55 * clamp(1 - dy * 0.7 - 0.2 + n * 0.3, 0, 1);
      im.data[k] = sh; im.data[k + 1] = sh; im.data[k + 2] = sh; im.data[k + 3] = a * 255;
    }
    x.putImageData(im, 0, 0);
  });
}
const TR = {
  smoke: [smokeTex(3.1, 1.2), smokeTex(7.7, 1.2)],
  fire: ctexR(128, 128, (x) => { const im = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const dx = (i - 64) / 64, dy = (j - 64) / 64, r = Math.sqrt(dx * dx + dy * dy); const n = fbm(i / 18 + 40, j / 18); const a = clamp(1 - r * (1.1 + 0.5 * (1 - n)), 0, 1); const k = (j * 128 + i) * 4; im.data[k] = 255; im.data[k + 1] = 255; im.data[k + 2] = 255; im.data[k + 3] = Math.pow(a, 1.4) * 255; } x.putImageData(im, 0, 0); }),
  soft: ctexR(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }),
  spark: ctexR(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); })
};

/* ---------- partikel billboard (instanced, bisa memanjang searah gerak) ---------- */
const PVS = `attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iSRV; attribute vec3 iVel; varying vec2 vUv; varying vec4 vCol; uniform float uStreak;
void main(){ vUv=uv; vCol=iCol; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
 vec2 c=position.xy; vec3 w;
 if(uStreak>0.5){ vec3 v=iVel; float L=length(v); vec3 d=L>1e-4?v/L:U; vec3 cp=cameraPosition-iPos; vec3 sd=normalize(cross(d,cp)); w=iPos+d*c.y*(iSRV.x+L*iSRV.z)+sd*c.x*iSRV.x*0.35; }
 else { float s=sin(iSRV.y), co=cos(iSRV.y); vec2 r=vec2(c.x*co-c.y*s, c.x*s+c.y*co)*iSRV.x; w=iPos+R*r.x+U*r.y; }
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const PFS = `uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol; void main(){ vec4 t=texture2D(uTex,vUv); gl_FragColor=vec4(vCol.rgb*t.rgb, vCol.a*t.a); }`;
class PS {
  constructor(max, tex, add, sort, streak) {
    this.max = max; this.p = []; this.sort = sort;
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.aSRV = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    [this.aPos, this.aCol, this.aSRV, this.aVel].forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iSRV', this.aSRV); g.setAttribute('iVel', this.aVel); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uTex: { value: tex }, uStreak: { value: streak ? 1 : 0 } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 30 : 25; scene.add(this.mesh); this.g = g;
  }
  spawn(o) { if (this.p.length >= this.max) this.p.shift(); o.age = 0; o.rot = o.rot ?? rnd(0, 6.28); o.vr = o.vr ?? rnd(-1, 1); this.p.push(o); }
  update(dt, cam) {
    const ps = this.p;
    for (let i = ps.length - 1; i >= 0; i--) { const o = ps[i]; o.age += dt; if (o.age >= o.life) { ps.splice(i, 1); continue; } const k = o.drag ?? 1; o.v.multiplyScalar(Math.pow(k, dt * 60)); if (o.acc) o.v.addScaledVector(o.acc, dt); o.pos.addScaledVector(o.v, dt); o.rot += o.vr * dt; }
    if (this.sort && cam) { const cp = cam.position; ps.sort((a, b) => b.pos.distanceToSquared(cp) - a.pos.distanceToSquared(cp)); }
    const n = ps.length;
    for (let i = 0; i < n; i++) { const o = ps[i], t = o.age / o.life; const s = o.s0 + (o.s1 - o.s0) * (o.sz ? o.sz(t) : t); const c = o.col(t); this.aPos.setXYZ(i, o.pos.x, o.pos.y, o.pos.z); this.aCol.setXYZW(i, c[0], c[1], c[2], c[3]); this.aSRV.setXYZ(i, s, o.rot, o.stretch || 0); const sv = o.sv || o.v; this.aVel.setXYZ(i, sv.x, sv.y, sv.z); }
    this.g.instanceCount = n; [this.aPos, this.aCol, this.aSRV, this.aVel].forEach((a) => (a.needsUpdate = true));
  }
  clear() { this.p.length = 0; this.g.instanceCount = 0; }
}
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function ramp(stops) { return (t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const a = stops[i - 1], b = stops[i], k = (t - a[0]) / (b[0] - a[0]); const c = lerp3(a[1], b[1], k); return [c[0], c[1], c[2], a[2] + (b[2] - a[2]) * k]; } const l = stops[stops.length - 1]; return [l[1][0], l[1][1], l[1][2], l[2]]; }; }
const C_FIRE = ramp([[0, [1.6, 1.5, 1.2], 0.95], [0.15, [1.5, 1.05, 0.35], 1], [0.45, [1.3, 0.45, 0.1], 0.85], [0.8, [0.6, 0.12, 0.04], 0.35], [1, [0.2, 0.05, 0.02], 0]]);
const C_HOT = ramp([[0, [2.2, 2.1, 1.8], 1], [0.3, [1.8, 1.2, 0.5], 0.9], [0.7, [1.2, 0.4, 0.1], 0.5], [1, [0.4, 0.1, 0.05], 0]]);
const C_SMOKE = ramp([[0, [0.95, 0.93, 0.9], 0], [0.08, [0.92, 0.9, 0.88], 0.75], [0.6, [0.8, 0.8, 0.82], 0.45], [1, [0.72, 0.73, 0.78], 0]]);
const C_PUFF = ramp([[0, [0.8, 0.8, 0.82], 0], [0.1, [0.78, 0.78, 0.8], 0.6], [1, [0.6, 0.62, 0.68], 0]]);
const C_BURN = ramp([[0, [1.1, 0.8, 0.35], 0], [0.08, [1.1, 0.7, 0.25], 0.5], [0.3, [1, 0.42, 0.1], 0.45], [0.6, [0.7, 0.2, 0.05], 0.3], [0.85, [0.3, 0.08, 0.03], 0.12], [1, [0.1, 0.04, 0.03], 0]]);
const C_SOOT = ramp([[0, [0.55, 0.42, 0.36], 0], [0.08, [0.5, 0.44, 0.42], 0.8], [0.5, [0.42, 0.42, 0.46], 0.6], [1, [0.5, 0.5, 0.56], 0]]);
const C_SPARK = ramp([[0, [2, 1.8, 1.2], 1], [0.5, [1.8, 0.9, 0.3], 0.9], [1, [1, 0.3, 0.1], 0]]);
const C_GOLD = ramp([[0, [2.2, 2.0, 1.2], 1], [0.5, [1.9, 1.4, 0.4], 0.85], [1, [1.2, 0.7, 0.2], 0]]);
const C_CYAN = ramp([[0, [1.4, 2.0, 2.2], 1], [0.5, [0.5, 1.4, 1.9], 0.8], [1, [0.2, 0.6, 1.2], 0]]);
const C_LINE = () => [0.8, 0.9, 1.3, 0.5];
const FXR = {
  smoke: new PS(Math.round(460 * QF), TR.smoke[0], false, true),
  dark: new PS(Math.round(300 * QF), TR.smoke[1], false, true),
  fire: new PS(Math.round(560 * QF), TR.fire, true),
  glow: new PS(60, TR.soft, true),
  spark: new PS(Math.round(420 * QF), TR.spark, true, false, true),
  dust: new PS(Math.round(600 * QF), TR.spark, true, false, true)
};
function fxClear() { Object.values(FXR).forEach((p) => p.clear()); }
const rv = (s = 1) => v3(rnd(-s, s), rnd(-s, s), rnd(-s, s));
const easeSz = (x) => 1 - Math.pow(1 - x, 2);

/* ---------- api utama roket (shader berlapis) ---------- */
function makePlume() {
  const g = new THREE.Group();
  const prof = new THREE.SplineCurve([[0, 0], [0.2, 0.05], [0.28, 0.25], [0.26, 0.6], [0.18, 1.0], [0.08, 1.35], [0.001, 1.6]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(28);
  const geo = new THREE.LatheGeometry(prof, 32);
  const mk = (s, cA, cB, a) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uT: { value: 0 }, uA: { value: a }, cA: { value: new THREE.Color(cA) }, cB: { value: new THREE.Color(cB) } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uT; uniform float uA; uniform vec3 cA; uniform vec3 cB; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ float y=vUv.y; float fr=pow(abs(dot(vN,vV)),1.3); float nz=n(vec2(vUv.x*12.,y*6.-uT*14.))*.6+n(vec2(vUv.x*24.,y*14.-uT*22.))*.4; float a=smoothstep(1.,.25,y)*fr*(.55+.6*nz)*uA; vec3 c=mix(cA,cB,smoothstep(.0,.8,y+nz*.2)); gl_FragColor=vec4(c*1.6,a); }` });
    const me = new THREE.Mesh(geo, m); me.scale.setScalar(s); me.rotation.x = Math.PI; me.renderOrder = 31; return me;
  };
  g.add(mk(1, '#FFF6D8', '#FF5A12', 0.95)); g.add(mk(0.62, '#FFFFFF', '#FFC23A', 1)); g.add(mk(0.34, '#CFE8FF', '#FFFFFF', 1));
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TR.soft, color: '#FF9A3A', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85, toneMapped: false })); gl.scale.setScalar(2.6); gl.position.y = -0.4; g.add(gl);
  const pl = new THREE.PointLight('#FF9A3A', 0, 14, 1.4); pl.position.y = -0.5; g.add(pl);
  const mats = g.children.filter((c) => c.isMesh).map((c) => c.material);
  g.setPower = (p, t) => { g.visible = p > 0.01; g.scale.set(0.75 + 0.25 * p, 0.4 + 1.1 * p * (1 + 0.06 * Math.sin(t * 60)), 0.75 + 0.25 * p); mats.forEach((m) => { m.uniforms.uT.value = t; }); gl.material.opacity = 0.85 * Math.min(1, p); gl.scale.setScalar(2.6 * (0.6 + 0.6 * p)); pl.intensity = 18 * p; };
  return g;
}

/* ---------- aset Kenney Space Kit ---------- */
const KCOL = { metal: '#EEF1F6', metalDark: '#7A8395', metalRed: '#FFAE3A' };
const kCache = {};
function kLoad(n) {
  if (!kCache[n]) kCache[n] = new Promise((ok, bad) => {
    const b64 = (window.RB_GLB || {})[n]; if (!b64) { bad(new Error('Model roket tidak ditemukan: ' + n)); return; }
    const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    loader.parse(buf.buffer, '', (g) => ok(g.scene), (e) => bad(e));
  });
  return kCache[n];
}
const MS = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.5, metalness: 0.05 }, o));
async function kPart(n, mats) {
  const g = (await kLoad(n)).clone(true);
  g.traverse((o) => { if (o.isMesh) { const nm = o.material.name; o.material = MS(KCOL[nm] || '#cccccc'); if (mats) mats.push([o.material, o.material.color.clone()]); o.castShadow = o.receiveShadow = true; } });
  const b = new THREE.Box3().setFromObject(g); const c = b.getCenter(v3()); const w = new THREE.Group(); g.position.set(-c.x, -b.min.y, -c.z); w.add(g); w.userData.h = b.max.y - b.min.y; return w;
}

/* ---------- kaleng bahan bakar (seperti kaleng semprot kecil, satu logo api) ---------- */
const canLab = ctexR(256, 128, (x, w, h) => {
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.save(); x.translate(w / 2 - 6, h / 2 + 46);
  x.fillStyle = '#FF5A12'; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-40, 0, -42, -40, -20, -62); x.bezierCurveTo(-18, -40, -6, -38, -4, -48); x.bezierCurveTo(-2, -70, 10, -86, 18, -92); x.bezierCurveTo(14, -66, 42, -50, 40, -24); x.bezierCurveTo(40, -8, 24, 0, 0, 0); x.fill();
  x.fillStyle = '#FFC93A'; x.beginPath(); x.moveTo(0, -4); x.bezierCurveTo(-20, -4, -22, -24, -10, -38); x.bezierCurveTo(-4, -28, 4, -32, 6, -44); x.bezierCurveTo(18, -34, 24, -22, 20, -14); x.bezierCurveTo(18, -6, 10, -4, 0, -4); x.fill(); x.restore();
});
const CANG = { body: new THREE.CylinderGeometry(0.085, 0.085, 0.24, 24), lab: new THREE.CylinderGeometry(0.0865, 0.0865, 0.085, 24, 1, true), sh: new THREE.CylinderGeometry(0.055, 0.085, 0.045, 24), cap: new THREE.CylinderGeometry(0.038, 0.042, 0.05, 18) };
function makeCan() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(CANG.body, MS('#FF8A1F')); body.position.y = 0.13; g.add(body);
  const lab = new THREE.Mesh(CANG.lab, new THREE.MeshStandardMaterial({ map: canLab, roughness: 0.5 })); lab.position.y = 0.13; lab.rotation.y = -Math.PI / 2; g.add(lab);
  const sh = new THREE.Mesh(CANG.sh, MS('#E9EDF4', { metalness: 0.3, roughness: 0.35 })); sh.position.y = 0.272; g.add(sh);
  const cap = new THREE.Mesh(CANG.cap, MS('#ffffff')); cap.position.y = 0.318; g.add(cap);
  const glo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#FF9A2A', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glo.position.y = 0.15; glo.scale.setScalar(0.55); g.add(glo);
  g.userData = { body, glo, mats: [body, lab, sh, cap].map((m) => [m.material, m.material.color.clone()]), lit: 0, red: 0 };
  return g;
}

/* ---------- landasan peluncuran (rendah, tanpa menara) ---------- */
let PAD = null, PAD_TOP = 0;
async function buildPad() {
  const g = new THREE.Group(); const p = await kPart('platform_large'); p.scale.set(1.7, 1, 1.7); g.add(p); PAD_TOP = p.userData.h;
  // pendorong melayang di empat sudut bawah alas (alas sengaja melayang, tanpa kaki)
  const thr = [];
  for (const [x, z] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.22, 20), MS('#5A6274', { metalness: 0.4, roughness: 0.4 })); pod.position.set(x, -0.11, z); pod.castShadow = true; g.add(pod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 24), new THREE.MeshBasicMaterial({ color: '#6FEBFF', toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.set(x, -0.23, z); g.add(ring);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#4FD8FF', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.scale.set(0.9, 1.4, 1); gl.position.set(x, -0.6, z); g.add(gl); thr.push(gl);
  }
  const under = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#3FA8FF', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); under.scale.setScalar(5.5); under.position.y = -0.9; g.add(under);
  g.userData.thr = thr;
  const gen = await kPart('machine_generator'); gen.position.set(-1.25, PAD_TOP, -1.0); gen.rotation.y = 0.6; g.add(gen);
  const d = await kPart('satelliteDish'); d.position.set(1.25, PAD_TOP, -1.15); d.rotation.y = -0.8; g.add(d);
  const br = await kPart('barrels'); br.position.set(-0.25, PAD_TOP, -1.45); g.add(br);
  const cr = await kPart('rock_crystals'); cr.position.set(1.3, PAD_TOP, 1.2); cr.scale.setScalar(0.8); g.add(cr);
  scene.add(g); PAD = g;
}

/* ---------- roket ---------- */
const R = { g: null, inner: null, mats: [], cans: [], slots: [], panel: null, plume: null, aura: null, h: 3.1, max: 6, cols: 1, cs: 1, heat: 0, char: 0, gold: 0, power: 0, mode: 'idle', t0: 0, shake: 0 };
const CHARC = new THREE.Color('#2A2220'), HEATC = new THREE.Color('#E8300C'), GOLDC = new THREE.Color('#FFB21E'), TMPC = new THREE.Color();
async function buildRocket(max) {
  if (R.g) scene.remove(R.g);
  const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner); const mats = [];
  inner.add(await kPart('rocket_baseA', mats));
  // badan dasar (rocket_baseA) tingginya 1,0 (sirip sampai 1,6): bagian berikutnya mulai tepat di 1,0 supaya tidak tumpang tindih (sumber glitch bintik di badan)
  let y = 1.0; for (const n of ['rocket_fuelA', 'rocket_sidesA', 'rocket_topA']) { const p = await kPart(n, mats); p.position.y = y; y += p.userData.h; inner.add(p); }
  // menara bahan bakar di samping roket (terpisah dari badan roket, jadi tidak ada bagian yang saling menembus)
  if (R.tower) R.tower.parent && R.tower.parent.remove(R.tower);
  const cols = 1, rows = max, sp = 0.19, cw = 0.44, Hh = rows * sp + 0.1, cs = 1;
  const tw = new THREE.Group(); tw.position.set(-1.23, PAD_TOP, 0.55); tw.rotation.y = 0.42;
  const tm = (geo, col, o2) => { const m = new THREE.Mesh(geo, MS(col, o2)); m.castShadow = true; m.receiveShadow = false; tw.add(m); return m; };
  const base = tm(new THREE.BoxGeometry(cw + 0.3, 0.14, 0.56), '#5A6274', { metalness: 0.35, roughness: 0.45 }); base.position.y = 0.07;
  const back = tm(new THREE.BoxGeometry(cw + 0.04, Hh, 0.1), '#232A3D'); back.position.set(0, 0.14 + Hh / 2, -0.11);
  for (const sx of [-1, 1]) { const post = tm(new THREE.BoxGeometry(0.07, Hh + 0.12, 0.24), '#FFAE3A'); post.position.set(sx * (cw / 2 + 0.05), 0.14 + (Hh + 0.12) / 2, -0.05); }
  const top = tm(new THREE.BoxGeometry(cw + 0.2, 0.08, 0.28), '#FFAE3A'); top.position.set(0, 0.14 + Hh + 0.1, -0.05);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshBasicMaterial({ color: '#6FEBFF', toneMapped: false })); lamp.position.set(0, 0.14 + Hh + 0.19, -0.05); tw.add(lamp);
  // lengan penyambung ke roket (terangkat saat roket meluncur)
  const armP = new THREE.Group(); armP.position.set(cw / 2 + 0.09, 0.14 + Hh * 0.62, -0.05); tw.add(armP);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.09), MS('#C9D2E3', { metalness: 0.4, roughness: 0.4 })); arm.position.x = 0.21; arm.castShadow = true; armP.add(arm);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.14), MS('#FFAE3A')); clamp.position.x = 0.43; armP.add(clamp);
  const pan = new THREE.Group(); tw.add(pan);
  const slots = [];
  for (let i = 0; i < max; i++) {
    const yy = 0.14 + 0.05 + sp / 2 + i * sp;
    const sl = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.86, sp * 0.8, 0.02), MS('#131826')); sl.position.set(0, yy, -0.05); pan.add(sl);
    slots.push(v3((0.343 * cs) / 2, yy, 0.05));
  }
  PAD.add(tw); R.tower = tw; R.arm = armP;
  // badan roket tidak menerima bayangan sendiri (mencegah pola bintik/garis 'glitch' di badan)
  inner.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  const plume = makePlume(); plume.position.y = 0.22; inner.add(plume); plume.setPower(0, 0);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#FFC23A', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  aura.scale.setScalar(5.2); aura.position.y = y * 0.55; aura.renderOrder = 29; inner.add(aura);
  scene.add(g);
  Object.assign(R, { g, inner, mats, cans: [], slots, panel: pan, plume, aura, h: y, max, cols, cs, heat: 0, char: 0, gold: 0, power: 0, mode: 'idle', shake: 0 });
  rocketHome();
}
function rocketHome() { if (R.arm) R.arm.rotation.z = 0; R.g.position.set(0, PAD_TOP, 0); R.g.quaternion.identity(); R.inner.position.set(0, 0, 0); R.inner.rotation.set(0, 0, 0); R.g.scale.setScalar(1); R.g.visible = true; }
function rocketLook() {
  for (const [m, c] of R.mats) { m.color.copy(c).lerp(CHARC, R.char * 0.85); m.emissive.copy(HEATC).multiplyScalar(R.heat * 0.55).add(TMPC.copy(GOLDC).multiplyScalar(R.gold * 0.3)); }
  for (const cn of R.cans) {
    const u = cn.userData; for (const [m, c] of u.mats) m.color.copy(c).lerp(CHARC, R.char * 0.85);
    const b = u.body.material; b.emissive.set(u.red > 0 ? '#FF2A00' : '#FF8A00'); b.emissiveIntensity = u.red > 0 ? u.red * (1 + Math.sin(NOW * 20) * 0.5) : u.lit * 1.4;
    u.glo.material.color.set(u.red > 0 ? '#FF3020' : '#FF9A2A'); u.glo.material.opacity = (u.red > 0 ? 0.9 * (0.6 + 0.4 * Math.sin(NOW * 20)) : u.lit * 0.85) * (1 - R.char);
  }
  R.aura.material.opacity = R.gold * (0.5 + Math.sin(NOW * 5) * 0.08);
}
function addCan(anim = true) {
  const i = R.cans.length; if (i >= R.max) return;
  const c = makeCan(); c.rotation.z = Math.PI / 2; const to = R.slots[i].clone(); R.panel.add(c); R.cans.push(c);
  if (!anim) { c.position.copy(to); c.scale.setScalar(R.cs); return; }
  const from = to.clone().add(v3(rnd(-0.3, 0.3), -0.5, 1.6));
  tween(0.34, (e) => { c.position.lerpVectors(from, to, e); c.scale.setScalar(Math.max(0.01, R.cs * Math.min(1, e * 1.4))); }, E.back);
}
function removeCan() { const c = R.cans.pop(); if (!c) return; tween(0.2, (e) => c.scale.setScalar(Math.max(0.01, R.cs * (1 - e))), E.in).then(() => R.panel.remove(c)); }
function clearCans() { for (const c of R.cans) R.panel.remove(c); R.cans.length = 0; }

/* ---------- jalur meliuk & cincin ---------- */
const SW = [[3.5, -4.2], [-3, -8.6], [4, -13], [-2.5, -17.4], [3, -21.8], [-3.5, -26.2], [2.5, -30.6], [-3, -35], [3.5, -39.4], [-2, -43.8]];
const C = { path: null, L: 0, rings: [], ringS: [], star: null, starP: null, endP: null, endDir: v3(0, 1, 0), n: 0 };
function makeRing(k, last) {
  const g = new THREE.Group(); const col = last ? '#FFD23A' : '#6FEBFF';
  const t = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.07, 12, 72), new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true, opacity: 0.95 })); g.add(t);
  const t2 = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.22, 12, 72), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); g.add(t2);
  const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctexR(128, 128, (x) => { x.fillStyle = 'rgba(16,22,52,.9)'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.lineWidth = 8; x.strokeStyle = col; x.stroke(); x.fillStyle = '#fff'; x.font = '80px "Lilita One"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(k), 64, 70); }), transparent: true }));
  lab.scale.setScalar(0.9); lab.position.set(-2.1, 0, 0); g.add(lab);
  g.userData = { t, t2, lab, hit: -1, k }; return g;
}
function clearCourse() { for (const r of C.rings) scene.remove(r); C.rings = []; if (C.star) scene.remove(C.star); C.star = null; }
function buildCourse(n) {
  clearCourse(); C.n = n;
  const y0 = PAD_TOP + R.h; const pts = [v3(0, y0, 0), v3(0, y0 + 5, 0)];
  for (let k = 1; k <= n; k++) { const s = SW[k - 1]; pts.push(v3(s[0], y0 + 3 + k * 9, s[1])); }
  const e = pts[pts.length - 1]; pts.push(e.clone().add(v3(0, 9, 0)), e.clone().add(v3(0, 18, 0)));
  C.path = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5); C.L = C.path.getLength();
  C.ringS = [];
  for (let k = 1; k <= n; k++) {
    const q = pts[k + 1]; let best = 0, bd = 1e9; for (let i = 0; i <= 900; i++) { const u = i / 900, d = C.path.getPointAt(u).distanceToSquared(q); if (d < bd) { bd = d; best = u; } }
    C.ringS.push(best * C.L);
    const r = makeRing(k, k === n); r.position.copy(C.path.getPointAt(best)); r.quaternion.setFromUnitVectors(v3(0, 0, 1), C.path.getTangentAt(best)); r.userData.base = r.position.clone(); scene.add(r); C.rings.push(r);
  }
  C.starP = C.rings[n - 1].position.clone();
  C.star = makeStar(0.9); C.star.position.copy(C.starP); C.star.userData.halo.scale.setScalar(4.4); scene.add(C.star);
  C.endP = C.path.getPointAt(1); C.endDir = C.path.getTangentAt(1).normalize();
}
function pathAt(s, out, tg) { if (s <= C.L) { const u = clamp(s / C.L, 0, 1); out.copy(C.path.getPointAt(u)); tg.copy(C.path.getTangentAt(u)); } else { tg.copy(C.endDir); out.copy(C.endP).addScaledVector(C.endDir, s - C.L); } }

/* ---------- suara sintetis (gemuruh, ledakan, api, batuk mesin) ---------- */
let NOISE = null;
function noiseBuf() { if (!NOISE && AU.ctx) { const n = AU.ctx.sampleRate * 2; NOISE = AU.ctx.createBuffer(1, n, AU.ctx.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return NOISE; }
function nz(t, dur, f0, f1, g0, type = 'lowpass', q = 0.7) {
  const c = AU.ctx, s = c.createBufferSource(); s.buffer = noiseBuf(); s.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + Math.min(0.06, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(AU.master); s.start(t); s.stop(t + dur + 0.05);
}
function snd(kind) {
  if (!AU.ctx || AU.muted) return; const t = AU.ctx.currentTime + 0.01;
  try {
    if (kind === 'roar') { nz(t, 4.2, 160, 900, 0.55); nz(t + 0.2, 3.6, 2400, 600, 0.16, 'bandpass', 0.6); }
    else if (kind === 'heat') { nz(t, 1.3, 300, 2600, 0.5); }
    else if (kind === 'boom') { nz(t, 1.8, 1600, 60, 1.1); nz(t, 0.5, 5000, 800, 0.4, 'highpass'); const o = AU.ctx.createOscillator(), g = AU.ctx.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1); o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + 1.05); }
    else if (kind === 'crackle') { for (let i = 0; i < 36; i++) nz(t + rnd(0, 2.6), rnd(0.03, 0.08), rnd(2500, 6000), 1500, rnd(0.08, 0.22), 'highpass'); nz(t, 2.8, 500, 300, 0.12); }
    else if (kind === 'sputter') { [0, 0.28, 0.62, 1.0].forEach((d, i) => nz(t + d, 0.22, 700, 180, 0.5 - i * 0.1)); }
    else if (kind === 'whoosh') { nz(t, 0.45, 900, 3500, 0.18, 'bandpass', 1.2); }
  } catch (e) {}
}

/* ================= TINGKAT & LEVEL ================= */
const TIERS = {
  mudah: { name: 'MUDAH', min: 3, max: 7, nPack: 3, vmax: 5, minK: 2, solMin: 1, solMax: 1, dup: 0, slots: 12, mult: 1 },
  sedang: { name: 'SEDANG', min: 6, max: 10, nPack: 4, vmax: 6, minK: 2, solMin: 1, solMax: 2, dup: 0, slots: 12, mult: 1.5 },
  sulit: { name: 'SULIT', min: 9, max: 13, nPack: 6, vmax: 7, minK: 2, solMin: 2, solMax: 5, dup: 1, need3: true, slots: 16, mult: 2 }
};
const SESI = 5;
const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// semua jumlah dari gabungan kotak (dipakai untuk memastikan soal punya jawaban & tidak terlalu gampang)
function sums(arr) { const out = []; const n = arr.length; for (let m = 1; m < 1 << n; m++) { let s = 0, c = 0; for (let i = 0; i < n; i++) if (m & (1 << i)) { s += arr[i]; c++; } out.push([s, c]); } return out; }
function genPuzzle(t, T) {
  for (let tries = 0; tries < 4000; tries++) {
    const packs = []; while (packs.length < T.nPack) packs.push(1 + Math.floor(Math.random() * T.vmax));
    if (packs.includes(t)) continue; // tidak ada satu kotak yang langsung pas
    if (new Set(packs).size < packs.length - T.dup) continue; // isi kotak beragam
    const sol = sums(packs).filter(([s]) => s === t);
    if (sol.length < T.solMin || sol.length > T.solMax) continue;
    if (sol.some(([, c]) => c < T.minK)) continue;
    if (T.maxK && sol.some(([, c]) => c > T.maxK)) continue; // Mudah: jawabannya tepat 2 kotak
    if (T.need3 && !sol.some(([, c]) => c >= 3)) continue; // Sulit: ada jawaban dengan 3 kotak atau lebih
    if (packs.reduce((a, b) => a + b, 0) < t + 2) continue; // selalu ada kotak pengecoh
    return { target: t, packs };
  }
  return { target: t, packs: shuf([1, t - 1, 2].slice(0, T.nPack)) };
}
function genLevels(T) {
  const pool = []; for (let v = T.min; v <= T.max; v++) pool.push(v);
  const out = shuf(pool).slice(0, SESI).sort((a, b) => a - b);
  const f = DEBUG && location.search.match(/[?&]n=(\d+)/); if (f) out[0] = +f[1];
  return out.map((t) => genPuzzle(t, T));
}

/* ================= STATUS & UI ================= */
const G = { state: 'boot', tier: 'mudah', lv: 0, levels: [], lvl: null, target: 0, sel: [], attempts: 0, stars: 0, score: 0, levelStars: [], idle: 0, autoT: null };
const ui = {
  hud: $('#hud'), plan: $('#plan'), pad: $('#pad'), sTitle: $('#sTitle'), sSel: $('#sSel'), banner: $('#banner'),
  pWin: $('#pWin'), pLose: $('#pLose'), pEnd: $('#pEnd'), rowT: $('#rowT'), tip: $('#tip'), packs: $('#packs'), go: $('#bGo'), 
  hit: $('#hitung'), hMsg: $('#hMsg'), fade: $('#fade')
};
const fuelN = () => G.sel.reduce((a, i) => a + G.lvl.packs[i], 0);
function show(el, on) { el.classList.toggle('off', !on); }
function screen(el, on) { el.classList.toggle('on', on); }
function closePops() { [ui.pWin, ui.pLose, ui.pEnd].forEach((p) => p.classList.remove('on')); clearInterval(G.autoT); }
function setState(s) { G.state = s; G.idle = 0; document.body.dataset.state = s; }
const CAN_SVG = '<svg viewBox="0 0 24 40" aria-hidden="true"><rect x="8.5" y="1.5" width="7" height="5" rx="1.6" fill="#fff"/><path d="M5 9.5q0-3 3-3h8q3 0 3 3z" fill="#dfe5ee"/><rect x="4" y="9" width="16" height="29" rx="3.5" fill="#ff8a1f"/><rect x="4" y="16" width="16" height="13" fill="#fff"/><path d="M12 27.4c-2.6 0-3.6-2.1-2.5-4 .4 1 1.1 1.2 1.3.6.3-1.6 1.2-2.7 2.1-3.4-.2 1.8 1.6 2.7 1.6 4.4 0 1.4-1.1 2.4-2.5 2.4z" fill="#ff5a12"/></svg>';
const RING_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" stroke-width="6"/></svg>';
const STAR_SVG = () => `<svg viewBox="-62 -62 124 124" aria-hidden="true"><path d="${starSvgD(54)}" fill="#ffcb2e" stroke="#c77700" stroke-width="9" stroke-linejoin="round"/></svg>`;
function hudUpdate() {
  const T = TIERS[G.tier]; $('#hTier').textContent = T.name; $('#hLv').textContent = G.lv + 1 + '/' + SESI; $('#hStar').textContent = G.stars;
  $('#padLv').textContent = 'MISI ' + (G.lv + 1) + ' / ' + SESI;
}
function renderPlan(lit = -1, mode = '') {
  const T = TIERS[G.tier]; const N = G.target, F = fuelN(); const counting = lit >= 0; const extra = mode === 'lebih' ? F - N : 0;
  ui.plan.classList.toggle('cd', counting); ui.plan.style.setProperty('--n', Math.max(8, N + 1 + extra));
  const num = counting ? Math.max(0, N - lit) : N;
  ui.rowT.innerHTML = `<b class="angka${mode ? ' merah' : counting && num === 0 ? ' pas' : ''}">${num}</b>` +
    Array.from({ length: N }, (_, i) => `<span class="ci cincin${i < lit ? ' nyala' : mode === 'kurang' ? ' abu' : ''}">${RING_SVG}</span>`).join('') +
    Array.from({ length: extra }, () => `<span class="ci cincin merah">${RING_SVG}</span>`).join('');
  ui.go.disabled = F === 0; ui.go.classList.toggle('ready', F > 0);
  $$('#packs .pk').forEach((b) => { const i = +b.dataset.i, on = G.sel.includes(i); b.classList.toggle('dipakai', on); b.disabled = !on && F + G.lvl.packs[i] > T.slots; });
}
function renderPacks() {
  ui.packs.innerHTML = G.lvl.packs.map((n, i) => { const c = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4, w = n === 1 ? 26 : n === 2 ? 24 : n === 3 ? 21 : n === 4 ? 16 : n <= 6 ? 15.5 : 14;
    return `<button class="pk" data-i="${i}" style="--d:${i * 0.18}s" aria-label="Kotak berisi ${n} kaleng"><span class="kal" style="--c:${c};--w:${w}px">${CAN_SVG.repeat(n)}</span>${G.tier === 'sulit' ? '' : `<b>${n}</b>`}<i class="fa-solid fa-check cek"></i></button>`; }).join('');
  $$('#packs .pk').forEach((b) => b.addEventListener('click', () => togglePack(+b.dataset.i)));
}

/* ================= KAMERA (satu kamera, gerak halus) ================= */
const CAM = { mode: 'title', anchor: v3(0, 1.6, 0), off: v3(5, 2, 10), look: v3(0, 0, 0), wOff: v3(5, 2, 10), wLook: v3(0, 0, 0), fov: 42, wFov: 42, sx: 0, wSx: 0, sy: 0, wSy: 0, k: 2.6, shake: 0, intro: null };
const TV = v3(), TG = v3(), TS = v3(), TN = v3();
function padDist(fov, frac) {
  const t = Math.tan(THREE.MathUtils.degToRad(fov / 2)); const asp = W / H;
  const dh = 5.2 / frac / 2 / t; const dw = 5.6 / 0.92 / 2 / (t * asp); return Math.max(dh, dw);
}
function camWant(mode) {
  CAM.mode = mode; const port = W / H < 0.8, wide = W >= 820 && W / H >= 1.15;
  CAM.wSx = 0; CAM.wSy = 0;
  if (mode === 'title') { CAM.wFov = 40; const d = padDist(40, port ? 0.42 : 0.5); CAM.tR = d; CAM.wOff.set(0, 0.9, d); CAM.wLook.set(0, 0.2, 0); CAM.wSy = -H * (port ? 0.1 : 0.07); }
  else if (mode === 'pad' || mode === 'fail') {
    CAM.wFov = 42; const d = padDist(42, port ? 0.36 : 0.6); CAM.wOff.set(Math.sin(0.42) * d, 0.12 * d, Math.cos(0.42) * d); CAM.wLook.set(0, 0.25, 0);
    CAM.wSy = port ? H * 0.13 : H * 0.1;
    if (mode === 'fail' && wide) CAM.wSx = W * 0.17;
  } else if (mode === 'count') { CAM.wFov = 40; const d = padDist(40, port ? 0.4 : 0.52) * 0.78; CAM.wOff.set(Math.sin(0.36) * d, 0.1 * d, Math.cos(0.36) * d); CAM.wLook.set(-0.55, 0.15, 0.3); CAM.wSy = -H * (port ? 0.04 : 0.08); }
  else if (mode === 'fly') { CAM.wFov = 56; }
  else if (mode === 'win') { CAM.wFov = 46; if (wide) CAM.wSx = W * 0.18; else if (port) CAM.wSy = H * 0.14; }
}
function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * CAM.k);
  if (CAM.mode === 'fly' || CAM.mode === 'win') {
    // jangkar = tengah roket; kamera ikut di belakang-samping, lalu ke samping saat menang
    const tg = TG.set(0, 1, 0).applyQuaternion(R.g.quaternion);
    CAM.anchor.copy(R.g.position).addScaledVector(tg, 1.6);
    const rise = R.g.position.y - PAD_TOP; const b = CAM.mode === 'win' ? 1 : E.io(clamp((rise - 1) / 11, 0, 1));
    const sd = TS.crossVectors(tg, v3(0, 0, 1)).normalize();
    const padO = TN.set(Math.sin(0.42), 0.1, Math.cos(0.42)).multiplyScalar(padDist(42, 0.52));
    if (CAM.mode === 'fly') {
      const asp = W / H, pf = asp < 1 ? 1.45 : 1, sf = asp < 1 ? 0.55 : 1; // HP tegak: kamera lebih jauh & lebih di belakang
      const ch = v3().addScaledVector(tg, -5.6 * pf).addScaledVector(sd, 3.6 * sf).add(v3(0, 0, 3.4 * pf));
      CAM.wOff.copy(padO).lerp(ch, b); CAM.wLook.copy(v3(0, 0.3, 0)).lerp(v3().addScaledVector(tg, asp < 1 ? 6 : 9), b);
    } else { const pf = W / H < 0.8 ? 1.25 : 1; CAM.wOff.set(9.2 * pf, -0.6, 8.6 * pf); CAM.wLook.copy(tg).multiplyScalar(-0.5); }
  } else if (CAM.mode === 'intro' && CAM.intro) {
    CAM.anchor.copy(CAM.intro.p);
  } else CAM.anchor.set(0, PAD_TOP + 1.6, 0);
  CAM.off.lerp(CAM.wOff, CAM.mode === 'intro' ? 1 : k); CAM.look.lerp(CAM.wLook, CAM.mode === 'intro' ? 1 : k);
  CAM.fov += (CAM.wFov - CAM.fov) * k; CAM.sx += (CAM.wSx - CAM.sx) * k; CAM.sy += (CAM.wSy - CAM.sy) * k;
  camera.position.copy(CAM.anchor).add(CAM.off);
  if (camera.position.y < PAD_TOP + 0.9 && CAM.anchor.y < PAD_TOP + 12) camera.position.y = PAD_TOP + 0.9; // tidak pernah di bawah landasan
  camera.lookAt(TV.copy(CAM.anchor).add(CAM.look));
  if (CAM.shake > 0.002) { camera.position.add(rv(CAM.shake)); CAM.shake *= Math.exp(-dt * 6); }
  camera.fov = CAM.fov; rig.fov = CAM.fov; camera.aspect = W / H; camera.setViewOffset(W, H, CAM.sx, CAM.sy, W, H); camera.updateProjectionMatrix();
  key.position.copy(CAM.anchor).add(v3(5, 14, 8)); key.target.position.copy(CAM.anchor);
}
function camJump() { CAM.off.copy(CAM.wOff); CAM.look.copy(CAM.wLook); CAM.fov = CAM.wFov; CAM.sx = CAM.wSx; CAM.sy = CAM.wSy; }

/* ================= ALUR LAYAR ================= */
async function toTitle() {
  killAll(); closePops(); setState('title'); stopFly();
  screen(ui.sTitle, true); screen(ui.sSel, false); show(ui.hud, false); show(ui.plan, false); show(ui.pad, false); hitungOff();
  music('astro-judul');
  if (R.max !== 6 || !R.g) await buildRocket(6);
  resetRocket(); clearCourse(); for (let i = 0; i < 4; i++) addCan(false); R.cans.forEach((c) => { c.userData.lit = 1; });
  camWant('title'); camJump();
}
function toSelect() {
  killAll(); closePops(); setState('select'); stopFly();
  screen(ui.sTitle, false); screen(ui.sSel, true); show(ui.hud, false); show(ui.plan, false); show(ui.pad, false); hitungOff();
  music('astro-judul');
}
async function startSession(tier) {
  killAll(); closePops(); G.tier = tier; document.body.dataset.tier = tier; G.lv = 0; G.stars = 0; G.score = 0; G.levelStars = [];
  G.levels = genLevels(TIERS[tier]);
  screen(ui.sSel, false); screen(ui.sTitle, false);
  music('astro');
  await buildRocket(TIERS[tier].slots);
  startLevel();
}
function fadeOut(d = 0.25) { return new Promise((ok) => { const a = ui.fade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: d * 1000, fill: 'forwards' }); a.onfinish = ok; }); }
function fadeIn(d = 0.45) { ui.fade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: d * 1000, fill: 'forwards' }); }
async function startLevel() {
  killAll(); closePops(); const gen = GEN;
  const T = TIERS[G.tier]; G.lvl = G.levels[G.lv]; G.target = G.lvl.target; G.sel = []; G.attempts = 0; renderPacks();
  if (G.state === 'win' || G.state === 'result') { await fadeOut(); if (gen !== GEN) return; }
  stopFly(); setState('intro'); hudUpdate(); resetRocket(); buildCourse(G.target); renderPlan(); hitungOff();
  show(ui.hud, true); show(ui.plan, false); show(ui.pad, false);
  // kamera turun dari bintang menyusuri cincin ke landasan (cincin dihitung N … 1)
  const sStar = C.ringS[C.n - 1], padA = v3(0, PAD_TOP + 1.6, 0);
  CAM.intro = { p: v3() }; CAM.mode = 'intro'; CAM.wFov = 46; CAM.fov = 46; CAM.sx = CAM.wSx = 0; CAM.sy = CAM.wSy = 0;
  CAM.wOff.set(7.5, 1.5, 9.5); CAM.wLook.set(0, 0, 0);
  pathAt(sStar, CAM.intro.p, TG); updateCamera(0); fadeIn();
  $('#bn1').textContent = 'MISI ' + (G.lv + 1) + ' DARI ' + SESI + ' · ' + T.name;
  $('#bn2').textContent = '';
  ui.banner.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.15 }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: 'translateY(-30px)' }], { duration: 2600, easing: 'ease-out' });
  sfx('muncul', { vol: 0.6 }); sfx('kilau', { vol: 0.45 });
  await wait(0.7); if (gen !== GEN) return;
  const dur = 1.1 + C.n * 0.16; let lastK = C.n;
  await tween(dur, (e) => {
    const s = sStar * (1 - e); pathAt(s, CAM.intro.p, TG);
    if (e > 0.85) CAM.intro.p.lerp(padA, (e - 0.85) / 0.15);
    for (let k = lastK - 1; k >= 0; k--) if (s <= C.ringS[k] + 0.01) { pulseRing(k, false); sfx('tap', { vol: 0.35, rate: 0.8 + k * 0.05 }); lastK = k; }
  }, E.io);
  if (gen !== GEN) return;
  camWant('pad'); // menyambung halus dari akhir gerak turun
  setState('plan'); show(ui.plan, true); show(ui.pad, true); renderPlan();
  ui.tip.innerHTML = G.lv === 0 ? (G.tier === 'mudah' ? 'Gabungkan 2 kotak supaya jumlah kalengnya sama dengan cincin, lalu tekan <b>LUNCURKAN!</b>' : 'Gabungkan kotak sampai jumlah kalengnya sama dengan cincin, lalu tekan <b>LUNCURKAN!</b>') : '';
}
function pulseRing(k, done) { const r = C.rings[k]; if (!r) return; r.userData.hit = NOW; r.userData.done = done; }
function resetRocket() {
  if (R.orbit) { R.orbit.forEach((o) => o.parent && o.parent.remove(o)); R.orbit = null; }
  fxClear(); clearCans(); rocketHome(); R.heat = R.char = R.gold = R.power = 0; R.mode = 'idle'; R.shake = 0; R.plume.setPower(0, 0);
  for (const r of C.rings) { r.userData.hit = -1; r.userData.done = false; }
}

/* ================= INPUT ================= */
function togglePack(i) {
  if (G.state !== 'plan') return; const T = TIERS[G.tier]; const n = G.lvl.packs[i]; const at = G.sel.indexOf(i);
  G.idle = 0;
  if (at >= 0) { G.sel.splice(at, 1); for (let k = 0; k < n; k++) removeCan(); sfx('hapus', { vol: 0.6 }); renderPlan(); return; }
  if (fuelN() + n > T.slots) { sfx('salah', { vol: 0.4 }); return; }
  G.sel.push(i); for (let k = 0; k < n; k++) { addCan(true); sfx('tap', { vol: 0.6, rate: 0.9 + (fuelN() - n + k) * 0.05, delay: k * 0.07 }); }
  sfx('mendarat', { vol: 0.35, delay: 0.25 }); renderPlan(); G.idle = 0;
}
function addPack(n) { const i = G.lvl.packs.findIndex((v, j) => v === n && !G.sel.includes(j)); if (i >= 0) togglePack(i); } // dipakai uji otomatis
ui.go.addEventListener('click', () => { G.idle = 0; launch(); });
window.addEventListener('keydown', (e) => {
  if (G.state !== 'plan') return;
  if (/^[1-5]$/.test(e.key) && +e.key <= G.lvl.packs.length) togglePack(+e.key - 1);
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); launch(); }
});

/* ================= HITUNG MUNDUR & PELUNCURAN ================= */
function hitungOff() { ui.hit.classList.remove('on', 'merah', 'pas'); ui.hMsg.textContent = ''; ui.hMsg.classList.remove('on'); }
function hitungSet(lit, mode = '') {
  renderPlan(lit, mode); ui.hit.classList.add('on');
  const a = ui.rowT.querySelector('.angka'); if (a) a.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  const c = ui.rowT.querySelectorAll('.cincin.nyala')[lit - 1]; if (c) c.animate([{ transform: 'scale(1.7)' }, { transform: 'scale(1.12)' }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' });
}
function hitungMsg(t) { ui.hMsg.textContent = t; ui.hMsg.classList.add('on'); ui.hMsg.animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'ease-out', fill: 'forwards' }); }
async function launch() {
  if (G.state !== 'plan' || !fuelN()) return;
  const gen = GEN; const N = G.target, F = fuelN();
  setState('count'); G.attempts++; show(ui.pad, false); ui.tip.innerHTML = '';
  for (const r of C.rings) r.userData.lab.visible = false;
  sfx('pilih'); camWant('count');
  hitungSet(0); await wait(0.75); if (gen !== GEN) return;
  for (let i = 0; i < N; i++) {
    if (i >= F) { hitungSet(F, 'kurang'); hitungMsg('Kurang ' + (N - F) + '!'); sfx('salah', { vol: 0.7 }); return failKurang(N - F); }
    R.cans[i].userData.lit = 1; hitungSet(i + 1); sfx(i === N - 1 ? 'bip-mulai' : 'bip', { vol: 0.7 });
    glowAt(R.panel.localToWorld(R.slots[i].clone()), '#FFB040', 0.9);
    await wait(0.6); if (gen !== GEN) return;
  }
  if (F > N) { for (let i = N; i < F; i++) R.cans[i].userData.red = 1; hitungSet(N, 'lebih'); hitungMsg('Lebih ' + (F - N) + '!'); sfx('salah', { vol: 0.7 }); return failLebih(F - N); }
  liftoff();
}
function glowAt(p, col, s) { FXR.glow.spawn({ pos: p, v: v3(), life: 0.35, s0: s * 0.4, s1: s, col: () => { const c = new THREE.Color(col); return [c.r * 1.5, c.g * 1.5, c.b * 1.5, 0.7]; }, drag: 1 }); }

/* ---------- gagal: kurang (mesin batuk, roket tidak kuat naik) ---------- */
async function failKurang(k) {
  const gen = GEN; setState('fail'); R.mode = 'sputter'; R.t0 = NOW; snd('sputter');
  await wait(1.5); if (gen !== GEN) return;
  R.mode = 'idle'; loseLife('kurang', k);
}
/* ---------- gagal: lebih (kepanasan, meletup, terbakar di landasan) ---------- */
async function failLebih(k) {
  const gen = GEN; setState('fail'); R.mode = 'overheat'; R.t0 = NOW; snd('heat');
  await wait(1.15); if (gen !== GEN) return;
  R.mode = 'burn'; R.t0 = NOW; boom(); snd('boom'); setTimeout(() => snd('crackle'), 250);
  await wait(1.5); if (gen !== GEN) return;
  loseLife('lebih', k);
}
function boom() {
  const c = R.inner.localToWorld(v3(0, 1.8, 0.2)); CAM.shake = 0.35; screenFlash(0.25, 0.3);
  for (let i = 0; i < 90 * QF; i++) { const d = rv(1).normalize(); FXR.fire.spawn({ pos: c.clone(), v: d.multiplyScalar(rnd(2, 7)), life: rnd(0.4, 0.8), s0: rnd(0.6, 1), s1: rnd(1.6, 2.6), col: C_HOT, drag: 0.9 }); }
  for (let i = 0; i < 40 * QF; i++) { const d = rv(1).normalize(); FXR.dark.spawn({ pos: c.clone(), v: d.multiplyScalar(rnd(1, 4)), life: rnd(1.6, 2.8), s0: rnd(0.8, 1.2), s1: rnd(3, 4.5), sz: easeSz, col: C_SOOT, drag: 0.95 }); }
  for (let i = 0; i < 120 * QF; i++) { const d = rv(1).normalize(); FXR.spark.spawn({ pos: c.clone(), v: d.multiplyScalar(rnd(4, 13)), acc: v3(0, -6, 0), life: rnd(0.5, 1.1), s0: 0.12, s1: 0.03, stretch: 0.07, col: C_SPARK, drag: 0.94 }); }
  FXR.glow.spawn({ pos: c.clone(), v: v3(), life: 0.5, s0: 3, s1: 8, col: () => [1.5, 0.8, 0.3, 0.7], drag: 1 });
}
function loseLife(kind, k) {
  setState('result'); camWant('fail');
  $('#lMsg').textContent = kind === 'kurang' ? `Bahan bakarnya kurang ${k}, roketnya belum kuat terbang.` : `Bahan bakarnya lebih ${k}, roketnya kepanasan.`;
  $('#lHint').textContent = kind === 'kurang' ? 'Coba pilih kotak lain supaya jumlahnya sama dengan cincin.' : 'Coba ganti kotaknya supaya jumlahnya sama dengan cincin.';
  $('#lBanding').innerHTML = `<span><small>CINCIN</small><b>${G.target}</b></span><span class="${kind}"><small>KALENG</small><b>${fuelN()}</b></span>`;
  ui.pLose.classList.add('on'); jingle('jingle-gagal'); hitungOff();
}
async function retryLevel() {
  killAll(); closePops(); hitungOff();
  G.sel = []; resetRocket(); hudUpdate();
  for (const r of C.rings) { r.userData.lab.visible = true; r.userData.lab.material.opacity = 1; }
  R.g.scale.setScalar(0.01); tween(0.45, (e) => R.g.scale.setScalar(Math.max(0.01, e)), E.back); sfx('muncul', { vol: 0.5 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; FXR.smoke.spawn({ pos: v3(Math.cos(a) * 0.6, PAD_TOP + 0.2, Math.sin(a) * 0.6), v: v3(Math.cos(a) * 2.2, 0.4, Math.sin(a) * 2.2), life: rnd(0.8, 1.2), s0: 0.5, s1: 1.4, sz: easeSz, col: C_PUFF, drag: 0.93 }); }
  camWant('pad'); setState('plan'); show(ui.plan, true); show(ui.pad, true); renderPlan();
}

/* ---------- berhasil: meluncur, melewati cincin, menembus bintang ---------- */
const FLY = { on: false, t: 0, s: 0, v: 0, vmax: 20, passed: 0, got: false, winT: -1, nose: v3(), tg: v3(0, 1, 0), q: new THREE.Quaternion() };
function stopFly() { FLY.on = false; CAM.mode = CAM.mode === 'fly' || CAM.mode === 'win' ? 'pad' : CAM.mode; }
function liftoff() {
  setState('fly'); R.mode = 'fly'; snd('roar'); CAM.shake = 0.12;
  Object.assign(FLY, { on: true, t: 0, s: 0, v: 0, vmax: 16 + 2.2 * C.n, passed: 0, got: false, winT: -1 });
  camWant('fly');
  wait(0.5).then(() => { if (G.state === 'fly' || G.state === 'win') { hitungOff(); show(ui.plan, false); } });
  if (R.arm) tween(0.5, (e) => { R.arm.rotation.z = e * 1.1; }, E.out);
}
function flyStep(dt) {
  FLY.t += dt; const ta = 1.5, x = Math.min(1, FLY.t / ta);
  const want = FLY.got ? Math.max(14, FLY.vmax * 0.8) : FLY.vmax;
  FLY.v = FLY.t < ta ? FLY.vmax * x * x * (3 - 2 * x) : FLY.v + (want - FLY.v) * Math.min(1, dt * 1.5);
  if (FLY.t < 0.35) FLY.v = 0; // jeda sesaat mesin menyala penuh
  FLY.s += FLY.v * dt;
  pathAt(FLY.s, FLY.nose, FLY.tg); FLY.tg.normalize();
  FLY.q.setFromUnitVectors(UP, FLY.tg); R.g.quaternion.slerp(FLY.q, Math.min(1, dt * 8));
  const ax = TG.set(0, 1, 0).applyQuaternion(R.g.quaternion);
  R.g.position.copy(FLY.nose).addScaledVector(ax, -R.h);
  if (FLY.t > 0.9) R.inner.rotation.y += dt * 1.2 * Math.min(1, (FLY.t - 0.9));
  // cincin dilewati
  while (FLY.passed < C.n && FLY.s >= C.ringS[FLY.passed]) {
    const k = FLY.passed; FLY.passed++; pulseRing(k, true); sfx('koin', { vol: 0.6, rate: 1 + k * 0.06 }); snd('whoosh');
    const r = C.rings[k];
    for (let i = 0; i < 46 * QF; i++) { const a = (i / 46) * Math.PI * 2; const d = v3(Math.cos(a), Math.sin(a), 0).applyQuaternion(r.quaternion); FXR.spark.spawn({ pos: r.position.clone().addScaledVector(d, 1.6), v: d.multiplyScalar(rnd(2.5, 6)), life: rnd(0.35, 0.6), s0: 0.12, s1: 0.04, stretch: 0.08, col: k === C.n - 1 ? C_GOLD : C_CYAN, drag: 0.92 }); }
    if (k === C.n - 1) gotStar();
  }
}
function gotStar() {
  FLY.got = true; const st = C.star; const p0 = st.position.clone(), s0 = st.scale.x;
  sfx('kilau', { vol: 0.8 }); sfx('bintang', { vol: 0.9, delay: 0.1 });
  tween(0.32, (e) => { st.position.lerpVectors(p0, R.inner.localToWorld(v3(0, R.h * 0.6, 0)), e); st.scale.setScalar(Math.max(0.01, s0 * (1 - e))); }, E.in).then(() => { st.visible = false; });
  tween(0.7, (e) => { R.gold = e; }, E.out);
  const c = R.inner.localToWorld(v3(0, R.h * 0.6, 0)); const ax = v3(0, 1, 0).applyQuaternion(R.g.quaternion);
  // cahaya emas lembut + cincin cahaya + taburan kilau bintang
  FXR.glow.spawn({ pos: c.clone(), v: v3(), life: 0.9, s0: 2, s1: 7, col: (t) => [2.2, 1.7, 0.6, 0.6 * (1 - t)], drag: 1 });
  FXR.glow.spawn({ pos: c.clone(), v: v3(), life: 0.5, s0: 1, s1: 5, col: (t) => [2.4, 2.4, 2.0, 0.9 * (1 - t)], drag: 1 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 64), new THREE.MeshBasicMaterial({ color: '#FFD45A', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  ring.position.copy(c); ring.quaternion.setFromUnitVectors(v3(0, 0, 1), ax); scene.add(ring);
  tween(0.8, (e, q) => { ring.scale.setScalar(0.4 + e * 2.6); ring.material.opacity = 0.9 * (1 - q); }, E.out).then(() => { scene.remove(ring); ring.geometry.dispose(); });
  for (let i = 0; i < 90 * QF; i++) { const d = rv(1).normalize(); FXR.spark.spawn({ pos: c.clone(), v: d.multiplyScalar(rnd(3, 11)), life: rnd(0.6, 1.3), s0: rnd(0.12, 0.22), s1: 0.02, stretch: 0.05, col: C_GOLD, drag: 0.93 }); }
  for (let i = 0; i < 40 * QF; i++) FXR.glow.spawn({ pos: c.clone().add(rv(1.6)), v: rv(0.8).addScaledVector(ax, -2), life: rnd(0.8, 1.6), s0: 0.05, s1: rnd(0.35, 0.6), sz: (x) => Math.sin(x * Math.PI), col: () => [2.4, 2.0, 1.0, 0.9], drag: 0.97 });
  CAM.shake = 0.08; screenFlash(0.18, 0.4);
  // bintang-bintang kecil ikut mengelilingi roket
  R.orbit = [];
  for (let i = 0; i < 9; i++) { const st2 = makeStar(0.13); st2.userData.a = (i / 9) * Math.PI * 2; st2.userData.r = rnd(1.0, 1.5); st2.userData.y = rnd(0.4, R.h); st2.userData.sp = rnd(1.6, 2.6); st2.scale.setScalar(0.01); R.inner.add(st2); R.orbit.push(st2); tween(0.5, (e) => st2.scale.setScalar(Math.max(0.01, e)), E.back); }
  FLY.winT = NOW + 0.85;
}
function exhaust(dt) {
  const pw = R.power; if (pw < 0.02) return;
  const ax = TG.set(0, 1, 0).applyQuaternion(R.g.quaternion); const back = TN.copy(ax).negate();
  const nzp = R.inner.localToWorld(v3(0, 0.12, 0)); const spd = FLY.on ? FLY.v : 0;
  const nf = Math.round(rnd(0.6, 1.4) * 480 * QF * dt * pw) + 1;
  for (let i = 0; i < nf; i++) FXR.fire.spawn({ pos: nzp.clone().addScaledVector(back, rnd(0.1, 0.45)), v: back.clone().multiplyScalar(rnd(5, 9) + spd * 0.12).add(rv(1.1)), life: rnd(0.14, 0.28), s0: rnd(0.3, 0.45) * pw, s1: rnd(0.6, 0.95) * pw, col: R.heat > 0.3 ? C_HOT : C_FIRE, drag: 0.9 });
  if (spd > 3) { const ns = Math.round(150 * QF * dt) + (Math.random() < 0.5 ? 1 : 0); for (let i = 0; i < ns; i++) FXR.smoke.spawn({ pos: nzp.clone().addScaledVector(back, rnd(1.2, 2.2)), v: back.clone().multiplyScalar(rnd(1, 3)).add(rv(0.5)), life: rnd(1.2, 2), s0: rnd(0.5, 0.8), s1: rnd(1.8, 3), sz: easeSz, col: C_SMOKE, drag: 0.97 }); }
  if (Math.random() < dt * 30 * pw) FXR.spark.spawn({ pos: nzp.clone(), v: back.clone().multiplyScalar(rnd(6, 12)).add(rv(2)), life: rnd(0.3, 0.6), s0: 0.07, s1: 0.02, stretch: 0.05, col: C_SPARK, drag: 0.95 });
  if (R.gold > 0.1) { const ng = Math.round(70 * QF * dt) + (Math.random() < 0.5 ? 1 : 0); for (let i = 0; i < ng; i++) FXR.spark.spawn({ pos: R.inner.localToWorld(v3(rnd(-0.5, 0.5), rnd(0.2, R.h), rnd(-0.5, 0.5))), v: back.clone().multiplyScalar(rnd(2, 5)).add(rv(0.6)), life: rnd(0.5, 1), s0: rnd(0.08, 0.16), s1: 0.02, col: C_GOLD, drag: 0.96 }); }
  if (spd > 6) { const nd = Math.round(320 * QF * dt); const qq = new THREE.Quaternion().setFromUnitVectors(UP, ax); for (let i = 0; i < nd; i++) { const a = rnd(0, 6.28), r = rnd(2.2, 9); const side = v3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(qq); FXR.dust.spawn({ pos: R.g.position.clone().addScaledVector(ax, rnd(4, 26)).addScaledVector(side, r), v: v3(), sv: ax.clone().multiplyScalar(-spd * 0.09), life: rnd(0.35, 0.6), s0: 0.05, s1: 0.05, stretch: 1, col: C_LINE, drag: 1 }); } }
}
function padSmoke(dt, amt) {
  const n = Math.round(160 * QF * dt * amt) + (Math.random() < amt * 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); FXR.smoke.spawn({ pos: v3(Math.cos(a) * 0.7, PAD_TOP + 0.25, Math.sin(a) * 0.7), v: v3(Math.cos(a) * rnd(3, 7), rnd(0.2, 1.2), Math.sin(a) * rnd(3, 7)), life: rnd(1.8, 2.8), s0: rnd(0.7, 1), s1: rnd(2.8, 4), sz: easeSz, col: C_SMOKE, drag: 0.95 }); }
}
const FIRE_PTS = [[0, 1.45, 0.52], [0.42, 2.1, 0.18], [-0.4, 2.4, 0.2], [0, 2.95, 0.35], [0.3, 1.0, 0.45], [-0.3, 1.2, 0.42], [0, 3.3, 0]].map((a) => v3(...a));
function rocketStep(dt) {
  const t = NOW - R.t0; let shake = 0;
  if (R.mode === 'fly') {
    R.power += (1 - R.power) * Math.min(1, dt * 6);
    if (FLY.t < 1.4) padSmoke(dt, 1 - FLY.t / 1.4);
    shake = FLY.t < 1.2 ? 0.03 : 0.012;
  } else if (R.mode === 'sputter') {
    // mesin batuk: menyala lemah, roket terangkat sedikit lalu turun lagi
    const pulses = [0, 0.28, 0.62, 1.0]; let p = 0; for (const d of pulses) { const k = t - d; if (k > 0 && k < 0.22) p = Math.max(p, Math.sin((k / 0.22) * Math.PI) * (0.45 - d * 0.25)); }
    R.power = p; R.inner.position.y = Math.max(0, Math.sin(clamp(t / 0.9, 0, 1) * Math.PI)) * 0.14;
    if (p > 0.15 && Math.random() < dt * 40) for (let i = 0; i < 3; i++) { const a = rnd(0, 6.28); FXR.smoke.spawn({ pos: v3(Math.cos(a) * 0.5, PAD_TOP + 0.2, Math.sin(a) * 0.5), v: v3(Math.cos(a) * rnd(1.5, 3), rnd(0.3, 1), Math.sin(a) * rnd(1.5, 3)), life: rnd(1, 1.6), s0: 0.4, s1: rnd(1.4, 2), sz: easeSz, col: C_PUFF, drag: 0.94 }); }
    if (t > 1.1 && Math.random() < dt * 6) FXR.smoke.spawn({ pos: v3(rnd(-0.2, 0.2), PAD_TOP + 0.3, rnd(-0.2, 0.2)), v: v3(rnd(-0.2, 0.2), rnd(0.6, 1), rnd(-0.2, 0.2)), life: rnd(1.4, 2), s0: 0.25, s1: 0.9, sz: easeSz, col: C_PUFF, drag: 0.98 });
    shake = p * 0.04;
  } else if (R.mode === 'overheat') {
    const h = clamp(t / 1.1, 0, 1); R.heat = h; R.power = 1 + h * 0.6; shake = 0.015 + h * 0.06; CAM.shake = Math.max(CAM.shake, h * 0.04);
    if (Math.random() < dt * 40 * h) { const p = FIRE_PTS[Math.floor(rnd(0, FIRE_PTS.length))]; FXR.spark.spawn({ pos: R.inner.localToWorld(p.clone()), v: rv(3).add(v3(0, 1.5, 0)), life: rnd(0.3, 0.6), s0: 0.08, s1: 0.02, stretch: 0.06, col: C_SPARK, drag: 0.95 }); }
    padSmoke(dt, 0.35 + h * 0.4);
  } else if (R.mode === 'burn') {
    const k = clamp(t / 0.8, 0, 1); R.char = k; R.heat = Math.max(0, 1 - t / 0.6) * 0.8; R.power = Math.max(0, 1 - t / 0.4);
    FIRE_PTS.forEach((p, j) => {
      const w = R.inner.localToWorld(p.clone()); const n = Math.round((j < 4 ? 130 : 90) * QF * dt) + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) FXR.fire.spawn({ pos: w.clone().add(rv(0.14)), v: v3(rnd(-0.5, 0.5), rnd(1.2, 2.8), rnd(-0.5, 0.5)), life: rnd(0.4, 0.7), s0: rnd(0.22, 0.32), s1: rnd(0.8, 1.25), sz: (x) => Math.sin(Math.min(1, x * 1.4) * Math.PI * 0.5), col: C_BURN, drag: 0.94 });
      if (Math.random() < dt * 30) FXR.dark.spawn({ pos: w.clone().add(v3(0, 0.4, 0)), v: v3(rnd(-0.4, 0.4), rnd(1, 2.2), rnd(-0.4, 0.4)), life: rnd(2.2, 3.6), s0: rnd(0.6, 0.9), s1: rnd(3, 4.6), sz: easeSz, col: C_SOOT, drag: 0.975, vr: rnd(-0.5, 0.5) });
    });
    if (Math.random() < dt * 25) FXR.spark.spawn({ pos: R.inner.localToWorld(FIRE_PTS[Math.floor(rnd(0, 4))].clone()), v: v3(rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1)), life: rnd(0.6, 1.2), s0: 0.07, s1: 0.02, stretch: 0.03, col: C_SPARK, drag: 0.98 });
  } else if (R.mode === 'idle') {
    if (G.state === 'title' && Math.random() < dt * 3) { const a = rnd(0, 6.28); FXR.smoke.spawn({ pos: v3(Math.cos(a) * 0.55, PAD_TOP + 0.3, Math.sin(a) * 0.55), v: v3(Math.cos(a) * 0.6, rnd(0.3, 0.7), Math.sin(a) * 0.6), life: rnd(1.6, 2.4), s0: 0.3, s1: 1.2, sz: easeSz, col: C_PUFF, drag: 0.98 }); }
    R.power = 0;
  }
  R.plume.setPower(R.power, NOW);
  R.inner.position.x = shake ? rnd(-shake, shake) : 0; R.inner.position.z = shake ? rnd(-shake, shake) : 0;
  if (R.mode !== 'sputter') R.inner.position.y = shake ? rnd(-shake, shake) * 0.5 : 0;
  if (R.orbit) for (const o of R.orbit) { const u = o.userData; u.a += dt * u.sp; o.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(u.a * 2) * 0.15, Math.sin(u.a) * u.r); o.rotation.y += dt * 4; }
  exhaust(dt); rocketLook();
}
function ringStep() {
  for (const r of C.rings) {
    const u = r.userData; const a = u.hit >= 0 ? clamp((NOW - u.hit) / 0.5, 0, 1) : 0; const pulse = u.hit >= 0 ? Math.sin(a * Math.PI) : 0;
    r.scale.setScalar(1 + 0.4 * pulse + (u.done ? a * 0.25 : 0));
    u.t.material.opacity = u.done ? 0.95 * (1 - a) + 0.3 : 0.95; u.t2.material.opacity = 0.18 + 0.45 * pulse; if (u.lab.visible && G.state !== 'fly' && G.state !== 'win') u.lab.material.opacity = 1;
    if (u.done) u.t.material.color.set(u.k === C.n ? '#FFD23A' : '#7DFFC4');
  }
  if (C.star && C.star.visible && !FLY.got) { C.star.rotation.y = NOW * 0.9; C.star.userData.halo.material.opacity = 0.65 + Math.sin(NOW * 4) * 0.15; C.star.position.y = C.starP.y + Math.sin(NOW * 2) * 0.08; }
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
function autoBar(el, sec, fn) { clearInterval(G.autoT); el.innerHTML = '<i style="animation-duration:' + sec + 's"></i>'; let s = sec; G.autoT = setInterval(() => { if (--s <= 0) { clearInterval(G.autoT); fn(); } }, 1000); }
function nilaiAkhir(tot, mx) { return tot >= mx ? 'Sempurna!' : tot >= Math.ceil(mx * 0.6) ? 'Hebat!' : 'Baik!'; }
function showWin() {
  const stars = G.attempts === 1 ? 3 : G.attempts === 2 ? 2 : 1;
  const pts = Math.round([0, 300, 600, 1000][stars] * TIERS[G.tier].mult);
  G.stars += stars; G.score += pts; G.levelStars[G.lv] = stars; hudUpdate();
  setState('win'); camWant('win'); hitungOff();
  $('#wRib').textContent = stars === 3 ? 'SEMPURNA!' : stars === 2 ? 'HEBAT!' : 'BERHASIL!';
  $('#wMsg').textContent = stars === 3 ? 'Bahan bakarnya pas, bintangnya didapat!' : 'Roketnya sampai ke bintang!';
  const box = $('#wStars'); box.innerHTML = [0, 1, 2].map((i) => starSvg(i < stars)).join('');
  $('#wScore').textContent = '0';
  const last = G.lv >= SESI - 1; $('#bNext').innerHTML = last ? '<i class="fa-solid fa-trophy"></i> LIHAT HASIL' : 'LANJUT MISI ' + (G.lv + 2) + ' <i class="fa-solid fa-arrow-right"></i>';
  ui.pWin.classList.add('on'); jingle(stars === 3 ? 'jingle-sempurna' : 'jingle-menang');
  confetti(stars === 3 ? 140 : 90);
  [...box.children].forEach((s, i) => setTimeout(() => { s.classList.add('in'); if (i < stars) sfx('bintang', { vol: 0.8, rate: 1 + i * 0.18 }); }, 450 + i * 260));
  setTimeout(() => countUp($('#wScore'), pts), 600);
  autoBar($('#wAuto'), 12, () => $('#bNext').click());
}
function showEnd() {
  setState('end'); closePops();
  const tot = G.stars, MX = SESI * 3;
  $('#eRank').textContent = nilaiAkhir(tot, MX); $('#eStarN').textContent = tot; $('#eScore').textContent = '0';
  const col = { mudah: ['#3ef0b0', '#0f9b72'], sedang: ['#5fc8ff', '#2257d6'], sulit: ['#c886ff', '#6a25d0'] }[G.tier];
  $('#badge').innerHTML = `<defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient><linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff07a"/><stop offset="1" stop-color="#ffad0a"/></linearGradient></defs>
    <path d="M38 70 L24 126 L44 116 L54 130 L62 78Z" fill="${col[1]}"/><path d="M82 70 L96 126 L76 116 L66 130 L58 78Z" fill="${col[1]}"/>
    <circle cx="60" cy="56" r="50" fill="url(#bg2)" stroke="#c26a00" stroke-width="5"/><circle cx="60" cy="56" r="38" fill="url(#bg1)"/>
    <path d="${starSvgD(26)}" transform="translate(60 58)" fill="#fff"/><path d="M28 34 A40 40 0 0 1 60 16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`;
  ui.pEnd.classList.add('on'); jingle('jingle-tamat'); confetti(240, true);
  setTimeout(() => countUp($('#eScore'), G.score, 1400), 700);
  autoBar($('#eAuto'), 25, () => toTitle());
}
$('#bNext').addEventListener('click', () => {
  if (!ui.pWin.classList.contains('on')) return;
  sfx('klik'); clearInterval(G.autoT);
  if (G.lv >= SESI - 1) { ui.pWin.classList.remove('on'); showEnd(); return; }
  ui.pWin.classList.remove('on'); G.lv++; startLevel();
});
$('#bRetry').addEventListener('click', () => { if (!ui.pLose.classList.contains('on')) return; sfx('klik'); retryLevel(); });
$('#bLoseMenu').addEventListener('click', () => { sfx('klik'); toSelect(); });
$('#bAgain').addEventListener('click', () => { sfx('pilih'); startSession(G.tier); });
$('#bEndMenu').addEventListener('click', () => { sfx('klik'); toSelect(); });
$('#bEndHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bHome').addEventListener('click', () => { sfx('klik'); toTitle(); });
$('#bPlay').addEventListener('click', () => { sfx('pilih'); unlockAudio(); toSelect(); });
$('#bSelBack').addEventListener('click', () => { sfx('klik'); toTitle(); });
$$('.card').forEach((c) => c.addEventListener('click', () => { sfx('pilih'); startSession(c.dataset.tier); }));
// ikon paket di kartu tingkat
$$('.card .gr').forEach((g) => { const k = +g.dataset.k || 1; g.innerHTML = k >= 4 ? '<span class="g4">' + '<i class="fa-solid fa-box"></i>'.repeat(4) + '</span>' : Array.from({ length: k }, () => '<span class="pkm"><i class="fa-solid fa-box"></i></span>').join('<em>+</em>'); });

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
  fxc.clearRect(0, 0, W, H); if (!conf.length) return;
  conf = conf.filter((p) => p.y < H + 40 && p.t < 6);
  for (const p of conf) {
    p.t += dt; p.vy += 900 * dt; p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.1 * dt); p.vy = Math.min(p.vy, 260);
    p.x += (p.vx + Math.sin(p.t * 6 + p.ph) * 40) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.r); fxc.scale(Math.cos(p.t * 8 + p.ph), 1); fxc.fillStyle = p.c;
    if (p.sh) { fxc.beginPath(); fxc.arc(0, 0, p.w * 0.5, 0, 7); fxc.fill(); } else fxc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    fxc.restore();
  }
}

/* ================= LOOP UTAMA ================= */
let lastT = performance.now(); let fpsAcc = 0, fpsN = 0, tuned = false;
function frame(dt, draw = true) {
  NOW += dt; stepTweens();
  if (FLY.on) flyStep(dt);
  if (FLY.on && FLY.winT > 0 && NOW >= FLY.winT && G.state === 'fly') { FLY.winT = -1; showWin(); }
  if (R.g) rocketStep(dt);
  ringStep();
  if (PAD && PAD.userData.thr) PAD.userData.thr.forEach((g, i) => { g.material.opacity = 0.65 + Math.sin(NOW * 13 + i * 1.7) * 0.15 + Math.random() * 0.08; g.scale.y = 1.3 + Math.sin(NOW * 9 + i) * 0.12; });
  if (G.state === 'title' && CAM.tR) { const a = 0.45 + Math.sin(NOW * 0.2) * 0.45; CAM.wOff.set(Math.sin(a) * CAM.tR, 0.9, Math.cos(a) * CAM.tR); }
  updateCamera(dt);
  updateSky(dt, NOW);
  for (const k in FXR) FXR[k].update(dt, camera);
  FXA.update(dt); FXN.update(dt);
  if (draw) renderer.render(scene, camera);
  G.idle += dt;
  if ((G.state === 'plan' && G.idle > 90) || (G.state === 'select' && G.idle > 40) || (G.state === 'result' && G.idle > 60)) toTitle();
}
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  frame(dt); drawConfetti();
  if (!tuned && NOW > 2.5) { fpsAcc += dt; fpsN++; if (fpsN >= 90) { tuned = true; if (fpsAcc / fpsN > 0.026 && PR > 1) { PR = 1; renderer.setPixelRatio(PR); renderer.setSize(W, H); } } }
}
function onResize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H); sizeFx(); layoutSky(); camWant(CAM.mode === 'intro' ? 'pad' : CAM.mode); }
window.addEventListener('resize', onResize);

/* ================= MASUK & KELUAR HALAMAN ================= */
function titleIn() { const t = $('#sTitle'); t.classList.remove('masuk'); void t.offsetWidth; t.classList.add('masuk'); sfx('muncul', { vol: 0.5 }); }
window.addEventListener('sbl:masuk', titleIn);
setTimeout(() => { if (!$('#sTitle').classList.contains('masuk')) $('#sTitle').classList.add('masuk'); }, 12000);
$$('a[href="games.html"]').forEach((a) => a.addEventListener('click', (e) => {
  if (!window.SBL) return; e.preventDefault(); sfx('klik'); AU.vol = 0;
  const r = a.getBoundingClientRect();
  SBL.go('games.html#kembali', { name: 'Sedaya Games', icon: 'assets/img/ikon-portal.webp', tip: 'Kembali ke portal…', x: r.left + r.width / 2, y: r.top + r.height / 2 });
}));

/* ================= MULAI ================= */
if (window.SBL) SBL.set(0.88, 'Merakit roket…');
(async () => {
  await buildPad(); await buildRocket(6);
  if (window.SBL) SBL.set(0.95, 'Mengisi bahan bakar…');
  W = innerWidth; H = innerHeight; sizeFx(); layoutSky();
  await toTitle();
  if (!DEBUG) loop();
  let n = 0; const ready = () => { if (++n < 3 && !DEBUG) { requestAnimationFrame(ready); return; } if (window.SBL) SBL.done(); else titleIn(); };
  requestAnimationFrame(ready); if (DEBUG) ready();
  window.RB.ready = true;
})().catch((e) => { console.error(e); window.sbErr && window.sbErr(String((e && e.message) || e)); });

// API uji (dipakai untuk cek visual otomatis)
window.RB = { G, R, C, FLY, CAM, TIERS, scene, camera, renderer, sky, THREE, makeStar, addCan, PAD: () => PAD, ready: false, togglePack, tick: async (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) { frame(dt, i === n - 1); await new Promise((r) => setTimeout(r, 0)); } drawConfetti(); }, start: startSession, toTitle, toSelect, addPack, launch, retryLevel, showEnd, get NOW() { return NOW; }, get state() { return G.state; } };
