/* Sedaya Games — portal: intro menembus awan ke antariksa, latar bintang, kartu game, musik */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var html = document.documentElement;
  var KEMBALI = html.classList.contains('kembali');
  var cv = $('#langit'), g = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1, t0 = 0, T = 0, mode = KEMBALI ? 'space' : 'intro', skipTo = 0;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var ss = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  var mix = function (a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  var rgb = function (c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')'; };

  /* ---------- awan (digambar sekali ke kanvas kecil) ---------- */
  var CLOUDS = [];
  function makeCloud(seed) {
    var c = document.createElement('canvas'); c.width = 440; c.height = 240; var x = c.getContext('2d');
    var s = seed; var r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    var blobs = [];
    // semua gumpalan dijaga di dalam kanvas supaya tidak ada tepi kotak
    for (var i = 0; i < 16; i++) { var u = r(); var bx = 110 + u * 220, hump = Math.sin(u * Math.PI); var br = 26 + r() * 22 + hump * 22; var by = 150 - hump * 42 + (r() - 0.5) * 16; br = Math.min(br, bx - 6, 434 - bx, by - 6, 220 - by); blobs.push([bx, by, br]); }
    // bayangan bawah
    blobs.forEach(function (b) { var gr = x.createRadialGradient(b[0], b[1] + 14, 0, b[0], b[1] + 14, b[2]); gr.addColorStop(0, 'rgba(170,195,235,.9)'); gr.addColorStop(1, 'rgba(170,195,235,0)'); x.fillStyle = gr; x.beginPath(); x.arc(b[0], b[1] + 14, b[2], 0, 7); x.fill(); });
    // badan putih
    blobs.forEach(function (b) { var gr = x.createRadialGradient(b[0] - b[2] * 0.25, b[1] - b[2] * 0.3, 0, b[0], b[1], b[2]); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(250,252,255,.95)'); gr.addColorStop(1, 'rgba(240,246,255,0)'); x.fillStyle = gr; x.beginPath(); x.arc(b[0], b[1], b[2], 0, 7); x.fill(); });
    return c;
  }
  for (var k = 0; k < 5; k++) CLOUDS.push(makeCloud(1234 + k * 999));
  var clouds = [];
  (function () {
    for (var i = 0; i < 46; i++) {
      var dense = i < 16; // lapisan awan tebal yang ditembus
      clouds.push({ a: dense ? 0.42 + Math.random() * 0.14 : 0.08 + Math.random() * 0.8, d: dense ? 0.55 + Math.random() * 0.45 : 0.15 + Math.random() * 0.85, x: (Math.random() - 0.5) * 2.4, img: CLOUDS[i % CLOUDS.length], flip: Math.random() < 0.5 });
    }
    clouds.sort(function (p, q) { return p.d - q.d; });
  })();

  /* ---------- bintang & nebula ---------- */
  var stars = [];
  function makeStars() {
    stars = []; var n = Math.round(clamp(W * H / 2600, 160, 520));
    for (var i = 0; i < n; i++) stars.push({ x: Math.random() * W, y: Math.random() * H * 1.1, r: Math.random() < 0.08 ? 1.6 + Math.random() * 1.2 : 0.5 + Math.random() * 1, p: Math.random() * 6.28, s: 0.6 + Math.random() * 2, c: ['255,255,255', '255,255,255', '160,230,255', '255,220,150', '255,170,220'][(Math.random() * 5) | 0] });
  }
  var neb = null;
  function makeNebula() {
    neb = document.createElement('canvas'); neb.width = 512; neb.height = 512; var x = neb.getContext('2d');
    x.globalCompositeOperation = 'lighter';
    [[150, 170, 190, '122,60,255'], [360, 140, 170, '255,79,160'], [300, 330, 200, '34,211,238'], [120, 380, 150, '60,120,255']].forEach(function (b) { var gr = x.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]); gr.addColorStop(0, 'rgba(' + b[3] + ',.22)'); gr.addColorStop(1, 'rgba(' + b[3] + ',0)'); x.fillStyle = gr; x.fillRect(0, 0, 512, 512); });
  }
  var shoot = { on: false, next: 2 };

  function size() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); makeStars();
  }
  makeNebula(); size(); window.addEventListener('resize', size);

  var DAY_T = [58, 168, 255], DAY_B = [196, 236, 255], SPACE_T = [5, 10, 34], SPACE_B = [22, 14, 62];
  function drawEarth(lift, k) {
    if (lift <= 0) return;
    var R = Math.max(W, H) * 1.35, cx = W / 2, cy = H + R - lift;
    var gr = g.createRadialGradient(cx, cy - R * 0.4, R * 0.2, cx, cy, R);
    gr.addColorStop(0, '#0b2a74'); gr.addColorStop(0.85, '#1f58d6'); gr.addColorStop(0.97, '#5fb6ff'); gr.addColorStop(1, '#bff0ff');
    g.globalAlpha = k; g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    var at = g.createRadialGradient(cx, cy, R * 0.985, cx, cy, R * 1.07);
    at.addColorStop(0, 'rgba(150,230,255,.0)'); at.addColorStop(0.18, 'rgba(150,230,255,.65)'); at.addColorStop(1, 'rgba(120,160,255,0)');
    g.fillStyle = at; g.beginPath(); g.arc(cx, cy, R * 1.07, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  function drawStars(a, tt) {
    if (a <= 0.01) return;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i]; var tw = 0.55 + 0.45 * Math.sin(tt * s.s + s.p);
      g.fillStyle = 'rgba(' + s.c + ',' + (a * tw).toFixed(3) + ')';
      if (s.r > 1.5) { g.fillRect(s.x - s.r * 2, s.y - 0.5, s.r * 4, 1); g.fillRect(s.x - 0.5, s.y - s.r * 2, 1, s.r * 4); }
      g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill();
    }
  }
  function drawNeb(a) {
    if (a <= 0.01) return;
    var nt = performance.now() / 1000;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(neb, -W * 0.05 + Math.sin(nt * 0.05) * 20, 0, W * 1.1, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  function frameIntro(tt) {
    var sky = ss(0.95, 2.45, tt), alt = ss(0.1, 2.5, tt);
    var top = mix(DAY_T, SPACE_T, sky), bot = mix(DAY_B, SPACE_B, sky);
    var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, rgb(top)); gr.addColorStop(1, rgb(bot));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // matahari (siang)
    if (sky < 0.9) { var sg = g.createRadialGradient(W * 0.8, H * 0.12, 0, W * 0.8, H * 0.12, Math.max(W, H) * 0.45); sg.addColorStop(0, 'rgba(255,250,220,' + (0.9 * (1 - sky)) + ')'); sg.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = sg; g.fillRect(0, 0, W, H); }
    drawNeb(ss(1.6, 3, tt) * 0.9);
    drawStars(ss(1.6, 2.8, tt), tt);
    drawEarth(ss(1.7, 3.1, tt) * H * 0.2, ss(1.7, 2.4, tt));
    // garis angin saat melaju
    var spd = Math.sin(clamp((tt - 0.3) / 2.0, 0, 1) * Math.PI);
    if (spd > 0.02) {
      g.strokeStyle = 'rgba(255,255,255,' + (0.28 * spd) + ')'; g.lineWidth = 1.5;
      for (var i = 0; i < 26; i++) { var x = (i * 97.3 % 1) * W + ((i * 53) % W); x = x % W; var y = ((tt * 1900 + i * 211) % (H + 300)) - 150; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 90 * spd); g.stroke(); }
    }
    // awan: makin dekat makin besar & cepat
    for (var j = 0; j < clouds.length; j++) {
      var c = clouds[j]; var rel = c.a - alt; var k = 0.45 + c.d * 1.5;
      var y = H * 0.55 - rel * H * 3.4 * k; var sc = (0.55 + c.d * 1.9) * Math.max(W, 700) / 900;
      var w = 440 * sc, h = 240 * sc; if (y < -h || y > H + h) continue;
      var x2 = W / 2 + c.x * W * (0.35 + c.d * 0.5) - w / 2;
      g.globalAlpha = clamp(0.35 + c.d * 0.75, 0, 1) * (1 - sky * 0.6) * (mode === 'intro' ? ss(0, 0.4, tt) : 1);
      if (c.flip) { g.save(); g.translate(x2 + w, y - h / 2); g.scale(-1, 1); g.drawImage(c.img, 0, 0, w, h); g.restore(); } else g.drawImage(c.img, x2, y - h / 2, w, h);
    }
    g.globalAlpha = 1;
    // kilau putih saat menembus lapisan awan tebal
    var wh = Math.max(0, 1 - Math.abs(alt - 0.49) / 0.06) * 0.7; if (wh > 0) { g.fillStyle = 'rgba(255,255,255,' + wh + ')'; g.fillRect(0, 0, W, H); }
  }
  function frameSpace(tt) {
    var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, rgb(SPACE_T)); gr.addColorStop(1, rgb(SPACE_B));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    drawNeb(0.9);
    drawStars(1, tt);
    // bintang jatuh
    if (!shoot.on && tt > shoot.next) { shoot = { on: true, t: tt, x: Math.random() * W * 0.8 + W * 0.1, y: Math.random() * H * 0.4, dx: (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.4), next: 0 }; }
    if (shoot.on) {
      var p = (tt - shoot.t) / 1.1; if (p >= 1) { shoot.on = false; shoot.next = tt + 3 + Math.random() * 5; }
      else { var sx = shoot.x + shoot.dx * p * 420, sy = shoot.y + p * 220; var lg = g.createLinearGradient(sx, sy, sx - shoot.dx * 110, sy - 58); lg.addColorStop(0, 'rgba(255,255,255,' + Math.sin(p * Math.PI) + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.strokeStyle = lg; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - shoot.dx * 110, sy - 58); g.stroke(); }
    }
    drawEarth(H * 0.2, 1);
  }
  var lastF = 0, skip = false;
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    if (!t0) t0 = now;
    var tt = (now - t0) / 1000 + skipTo; T = tt;
    if (mode === 'outro') { outroStep(now); return; }
    if (mode === 'space') { skip = !skip; if (skip && !intro.running) return; frameSpace(tt); }
    else frameIntro(tt);
    if (mode === 'intro') introStep(tt);
  }

  /* ---------- muat aset portal (progres nyata) ---------- */
  var need = ['assets/img/ikon-hanzi.webp', 'assets/img/ikon-astro.webp', 'assets/img/ikon-vocab.webp', 'assets/img/ikon-portal.webp'];
  var done = 0, total = need.length + 1, ready = false;
  function tick() { done++; var p = done / total; $('#muatBar').style.transform = 'scaleX(' + p + ')'; if (done >= total) { ready = true; $('#muatTeks').textContent = 'Siap!'; } }
  need.forEach(function (u) { var im = new Image(); im.onload = im.onerror = tick; im.src = u; });
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(tick, tick);
  setTimeout(function () { if (!ready) { ready = true; } }, 9000);

  /* ---------- alur intro ---------- */
  var intro = { running: !KEMBALI, logo: false, end: false };
  function introStep(tt) {
    if (!intro.logo && tt > 2.45) { intro.logo = true; $('#logoIntro').classList.add('tampil'); $('#muat').style.opacity = '0'; }
    if (!intro.end && tt > 3.35 && ready) { intro.end = true; finishIntro(); }
  }
  function finishIntro() {
    // logo terbang ke posisi merek di kiri atas (FLIP)
    var li = $('#logoIntro'), mk = $('#merek');
    html.classList.add('siap');
    var a = li.getBoundingClientRect(), b = mk.getBoundingClientRect();
    var sc = b.height / a.height; var dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    mk.style.opacity = '0';
    li.style.animation = 'none'; li.style.opacity = '1';
    li.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(' + sc + ')' }], { duration: 750, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
    setTimeout(function () { mk.style.opacity = ''; html.classList.remove('intro'); mode = 'space'; intro.running = false; afterIn(); }, 760);
  }
  function skipIntro() { if (mode !== 'intro' || intro.logo) return; skipTo += Math.max(0, 2.2 - T); }
  $('#lewati').addEventListener('click', skipIntro);
  $('#intro').addEventListener('pointerdown', skipIntro);

  /* ---------- kembali dari game ---------- */
  if (KEMBALI) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    var root = $('#sbLoad'); root.classList.add('on');
    if (window.SBL) { SBL.info({ name: 'Sedaya Games', icon: 'assets/img/ikon-portal.webp', tip: 'Kembali ke portal…' }); SBL.start(); SBL.set(0.6); setTimeout(function () { SBL.done(); }, 350); SBL.when(function () { html.classList.add('siap'); afterIn(); }); }
    else { root.style.display = 'none'; html.classList.add('siap'); afterIn(); }
  }

  /* ---------- kartu: miring mengikuti kursor + transisi buka game ---------- */
  function afterIn() {
    document.querySelectorAll('.kartu').forEach(function (k) {
      k.addEventListener('animationend', function () { k.style.animation = 'none'; k.style.opacity = '1'; }, { once: true });
    });
  }
  var fine = window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;
  document.querySelectorAll('.kartu').forEach(function (k) {
    if (fine) {
      k.addEventListener('pointermove', function (e) { var r = k.getBoundingClientRect(); var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; k.style.transform = 'rotateY(' + (x * 10).toFixed(2) + 'deg) rotateX(' + (-y * 8).toFixed(2) + 'deg) translateY(-6px)'; });
      k.addEventListener('pointerleave', function () { k.style.transform = ''; });
    }
    k.addEventListener('click', function (e) {
      if (!window.SBL) return; e.preventDefault(); k.classList.add('tekan'); blip();
      var im = k.querySelector('.k-ikon').getBoundingClientRect();
      fadeMusic();
      setTimeout(function () { SBL.go(k.getAttribute('href'), { name: k.dataset.nama, icon: k.dataset.ikon, tip: k.dataset.tip, color: k.dataset.warna, x: im.left + im.width / 2, y: im.top + im.height / 2 }); }, 120);
    });
  });

  /* ---------- musik latar & bunyi klik ---------- */
  var KEY = 'sbgame:mute', muted = false;
  try { muted = JSON.parse(localStorage.getItem(KEY) || 'false'); } catch (e) {}
  var au = new Audio(); var ogg = au.canPlayType && au.canPlayType('audio/ogg; codecs="vorbis"');
  au.src = 'assets/audio/musik-judul.' + (ogg ? 'ogg' : 'mp3'); au.loop = true; au.volume = 0.4; au.preload = 'auto';
  var btn = $('#sbMusik');
  function ikon() { btn.querySelector('i').className = 'fa-solid ' + (muted ? 'fa-volume-xmark' : 'fa-volume-high'); }
  function play() { if (muted || html.classList.contains('pulang')) return; var p = au.play(); if (p && p.catch) p.catch(function () {}); }
  function fadeMusic() { var v = au.volume; var iv = setInterval(function () { v -= 0.05; if (v <= 0) { au.pause(); clearInterval(iv); } else au.volume = v; }, 40); }
  btn.addEventListener('click', function (e) { e.stopPropagation(); muted = !muted; try { localStorage.setItem(KEY, JSON.stringify(muted)); } catch (er) {} if (muted) au.pause(); else play(); ikon(); });
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { window.addEventListener(ev, play, { passive: true }); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) au.pause(); else if (!SBL.leaving) play(); });
  ikon(); play();
  var actx = null;
  function blip() {
    if (muted) return;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); var o = actx.createOscillator(), gn = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(520, actx.currentTime); o.frequency.exponentialRampToValueAtTime(1180, actx.currentTime + 0.12); gn.gain.setValueAtTime(0.18, actx.currentTime); gn.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.22); o.connect(gn); gn.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.25); } catch (e) {}
  }

  /* ---------- keluar: tanya dulu, lalu turun dari antariksa menembus awan ---------- */
  var tanya = $('#tanya'), kabut = $('#kabut'), tombolKeluar = $('#keluar'), tujuan = tombolKeluar.getAttribute('href') || '../index.html';
  var tutupT = 0;
  function bukaTanya() {
    if (mode !== 'space' || html.classList.contains('pulang')) return;
    clearTimeout(tutupT); tanya.hidden = false; void tanya.offsetWidth; tanya.classList.add('buka'); blip();
    setTimeout(function () { $('#tBatal').focus(); }, 60);
  }
  function tutupTanya(fokus) {
    tanya.classList.remove('buka'); tutupT = setTimeout(function () { tanya.hidden = true; }, 260);
    if (fokus) tombolKeluar.focus();
  }
  tombolKeluar.addEventListener('click', function (e) { e.preventDefault(); bukaTanya(); });
  $('#tBatal').addEventListener('click', function () { tutupTanya(true); });
  tanya.addEventListener('click', function (e) { if (e.target === tanya) tutupTanya(true); });
  document.addEventListener('keydown', function (e) {
    if (tanya.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); tutupTanya(true); }
    if (e.key === 'Tab') { var a = $('#tBatal'), b = $('#tYa'); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  });
  $('#tYa').addEventListener('click', function () { blip(); tutupTanya(false); setTimeout(pulang, 180); });

  var OUT = { t0: 0, from: 3.3, to: 1.15, dur: 2300, wait: 280, kabut: false, pergi: false };
  function pulang() {
    if (mode === 'outro') return;
    html.classList.add('pulang'); fadeMusic();
    // logo kembali dari pojok ke tengah layar (kebalikan intro)
    var li = $('#logoIntro'), mk = $('#merek');
    li.getAnimations().forEach(function (an) { an.cancel(); });
    li.classList.remove('tampil'); li.style.animation = 'none'; li.style.opacity = '1';
    var a = li.getBoundingClientRect(), b = mk.getBoundingClientRect();
    var sc = b.height / a.height, dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    li.animate([{ transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(' + sc + ')' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 650, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
    OUT.t0 = 0; OUT.kabut = false; OUT.pergi = false; OUT.logo = false; mode = 'outro';
  }
  var eio = function (x) { return 0.5 - 0.5 * Math.cos(Math.PI * x); };
  function outroStep(now) {
    if (!OUT.t0) OUT.t0 = now;
    var p = clamp((now - OUT.t0 - OUT.wait) / OUT.dur, 0, 1);
    var tt = OUT.from - (OUT.from - OUT.to) * eio(p);
    frameIntro(tt);
    if (!OUT.logo && tt < 2.6) {
      OUT.logo = true;
      $('#logoIntro').animate([{ opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-62%) scale(.86)' }], { duration: 520, easing: 'ease-in', fill: 'forwards' });
    }
    if (!OUT.kabut && p >= 0.72) { OUT.kabut = true; kabut.classList.add('penuh'); }
    if (!OUT.pergi && p >= 1) {
      OUT.pergi = true;
      setTimeout(function () { location.href = tujuan + '#dari-portal'; }, 120);
    }
  }
  // tombol Kembali di browser: halaman portal pulih seperti semula
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !html.classList.contains('pulang')) return;
    html.classList.remove('pulang'); kabut.classList.remove('penuh'); mode = 'space';
    var li = $('#logoIntro'); li.getAnimations().forEach(function (an) { an.cancel(); }); li.style.opacity = '0';
    au.volume = 0.4; play();
  });

  requestAnimationFrame(loop);
  window.PORTAL = { get T() { return T; }, skipTo: function (s) { skipTo = s - (T - skipTo); }, mode: function () { return mode; }, bukaTanya: bukaTanya, pulang: pulang };
})();
