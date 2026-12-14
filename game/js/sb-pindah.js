/* Sedaya Games — layar muat & transisi antar halaman (dipakai portal + semua game)
   SBL.set(p, teks)  : atur target bar (0..1), bar bergerak halus & tidak pernah mundur
   SBL.load(files, k): unduh file script dengan progres byte (fetch), jalankan berurutan; k = porsi bar untuk unduhan
   SBL.done()        : bar dipenuhkan, lalu animasi keluar (layar game terlihat)
   SBL.go(url, opt)  : animasi keluar halaman ini (lingkaran membesar + bintang warp), lalu pindah halaman */
(function () {
  'use strict';
  var SBL = window.SBL = { shown: 0, target: 0, done_: false, onEnter: [], gone: false };
  var $ = function (s) { return document.querySelector(s); };
  var root, bar, pct, tip, canvas, ctx, raf = 0, stars = [], speed = 0.35, W = 0, H = 0, DPR = 1;

  function ensure() {
    root = $('#sbLoad');
    if (!root) {
      root = document.createElement('div'); root.id = 'sbLoad'; root.className = 'sbl';
      root.innerHTML = '<canvas class="sbl-warp"></canvas><div class="sbl-panel"><img class="sbl-ikon" alt=""><div class="sbl-judul"></div><div class="sbl-bar"><i></i></div><div class="sbl-info"><span class="sbl-tip"></span><b class="sbl-pct">0%</b></div></div>';
      (document.body || document.documentElement).appendChild(root);
    }
    bar = root.querySelector('.sbl-bar i'); pct = root.querySelector('.sbl-pct'); tip = root.querySelector('.sbl-tip');
    canvas = root.querySelector('.sbl-warp'); ctx = canvas.getContext('2d');
  }

  /* ---- bintang warp (kanvas 2D ringan) ---- */
  function size() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function makeStars() {
    stars = []; var n = Math.min(320, Math.round(W * H / 4200) + 90);
    for (var i = 0; i < n; i++) stars.push(newStar(true));
  }
  var PAL = ['255,255,255', '255,255,255', '140,230,255', '255,214,120', '255,150,210', '170,150,255'];
  function newStar(any) { return { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: any ? Math.random() * 0.95 + 0.05 : 1, c: PAL[(Math.random() * PAL.length) | 0] }; }
  var last = 0;
  function draw(t) {
    raf = requestAnimationFrame(draw);
    var dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    // bar halus
    var tgt = SBL.target;
    if (SBL.shown < tgt) SBL.shown = Math.min(tgt, SBL.shown + Math.max(0.004, (tgt - SBL.shown) * Math.min(1, dt * 6)) * (dt * 60));
    var p = SBL.shown;
    if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (pct) pct.textContent = Math.floor(p * 100) + '%';
    if (SBL.done_ && p >= 0.999 && !SBL.exiting) exit();
    // warp
    var cx = W / 2, cy = H / 2, f = Math.max(W, H) * 0.55;
    ctx.fillStyle = 'rgba(5,9,30,' + (speed > 2 ? 0.35 : 0.6) + ')'; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i]; var z0 = s.z; s.z -= dt * speed * 0.6;
      if (s.z <= 0.02) { stars[i] = newStar(false); continue; }
      var x0 = cx + s.x / z0 * f * 0.5, y0 = cy + s.y / z0 * f * 0.5, x1 = cx + s.x / s.z * f * 0.5, y1 = cy + s.y / s.z * f * 0.5;
      if (x1 < -50 || x1 > W + 50 || y1 < -50 || y1 > H + 50) { stars[i] = newStar(false); continue; }
      var a = Math.min(1, (1 - s.z) * 1.4); var w = Math.max(0.6, (1 - s.z) * 2.6);
      ctx.strokeStyle = 'rgba(' + s.c + ',' + a.toFixed(2) + ')'; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + 0.01, y1); ctx.stroke();
    }
  }
  function startAnim() { if (!raf) { size(); makeStars(); ctx.fillStyle = '#050a22'; ctx.fillRect(0, 0, W, H); last = 0; raf = requestAnimationFrame(draw); } }
  function stopAnim() { cancelAnimationFrame(raf); raf = 0; }
  window.addEventListener('resize', function () { if (raf) { size(); makeStars(); } });

  SBL.set = function (p, text) { SBL.target = Math.max(SBL.target, Math.min(1, p)); if (text && tip) tip.textContent = text; };
  SBL.info = function (o) {
    ensure();
    if (o.icon) root.querySelector('.sbl-ikon').src = o.icon;
    if (o.name) root.querySelector('.sbl-judul').textContent = o.name;
    if (o.tip && tip) tip.textContent = o.tip;
    if (o.color) root.style.setProperty('--sbl-c', o.color);
  };
  SBL.start = function () { ensure(); root.style.display = ''; root.classList.add('on'); startAnim(); };
  SBL.when = function (fn) { if (SBL.gone) fn(); else SBL.onEnter.push(fn); };

  /* ---- unduh dengan progres byte, jalankan berurutan ---- */
  SBL.load = function (files, portion, onAll) {
    ensure();
    var total = 0, got = 0, i = 0; files.forEach(function (f) { total += f.size || 100000; });
    function prog() { SBL.set(Math.min(portion, got / total * portion)); }
    function next() { if (i >= files.length) { if (onAll) onAll(); return; } var f = files[i++]; if (f.tag || !window.fetch || SBL.noFetch) tag(f, got, next); else viaFetch(f, next); }
    function tag(f, before, cb) {
      var s = document.createElement('script'); s.src = f.src; s.async = false;
      s.onload = function () { got = before + (f.size || 100000); prog(); cb(); };
      s.onerror = function () { window.sbErr && window.sbErr('file ' + f.src + ' tidak termuat'); };
      document.body.appendChild(s);
    }
    function viaFetch(f, cb) {
      var before = got;
      var fail = function () { SBL.noFetch = true; got = before; tag(f, before, cb); };
      fetch(f.src).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        if (!r.body || !r.body.getReader || typeof TextDecoder === 'undefined') return r.text();
        var rd = r.body.getReader(), dec = new TextDecoder('utf-8'), parts = [];
        return (function pump() {
          return rd.read().then(function (x) {
            if (x.done) { parts.push(dec.decode()); return parts.join(''); }
            got = Math.min(before + (f.size || 1e9), got + x.value.length); prog(); parts.push(dec.decode(x.value, { stream: true })); return pump();
          });
        })();
      }).then(function (t) {
        got = before + (f.size || t.length); prog();
        var s = document.createElement('script'); s.text = t + '\n//# sourceURL=' + f.src; document.body.appendChild(s);
        // kalau browser menolak script sisipan (aturan keamanan), pakai tag script biasa
        if (f.check && !f.check()) { fail(); return; }
        setTimeout(cb, 0);
      }, fail);
    }
    next();
  };

  /* ---- keluar dari layar muat ---- */
  SBL.done = function () { SBL.set(1); SBL.done_ = true; };
  function exit() {
    SBL.exiting = true; root.classList.add('siap');
    setTimeout(function () {
      speed = 6; root.classList.add('pergi');
      SBL.gone = true; var l = SBL.onEnter.splice(0); l.forEach(function (fn) { try { fn(); } catch (e) {} });
      try { window.dispatchEvent(new Event('sbl:masuk')); } catch (e) {}
      setTimeout(function () { root.classList.remove('on', 'siap', 'pergi'); root.style.display = 'none'; stopAnim(); }, 900);
    }, 380);
  }

  /* ---- pindah halaman dengan animasi ---- */
  SBL.go = function (url, o) {
    o = o || {}; ensure();
    if (SBL.leaving) return; SBL.leaving = true;
    SBL.info(o); SBL.shown = 0; SBL.target = 0; SBL.done_ = false; SBL.exiting = false;
    if (bar) bar.style.transform = 'scaleX(0)'; if (pct) pct.textContent = '0%';
    var x = o.x == null ? innerWidth / 2 : o.x, y = o.y == null ? innerHeight / 2 : o.y;
    root.style.display = ''; root.style.setProperty('--cx', x + 'px'); root.style.setProperty('--cy', y + 'px');
    root.classList.remove('pergi', 'siap'); root.classList.add('on', 'masuk');
    speed = 2.2; startAnim();
    try { if (o.onLeave) o.onLeave(); } catch (e) {}
    setTimeout(function () { speed = 0.6; }, 450);
    setTimeout(function () { location.href = url; }, 620);
  };
  // kembali dari cache browser (tombol back): sembunyikan layar transisi yang tertinggal
  window.addEventListener('pageshow', function (e) { if (e.persisted && root) { SBL.leaving = false; root.classList.remove('on', 'masuk'); root.style.display = 'none'; stopAnim(); } });

  /* ---- mulai: kalau halaman dibuka dengan layar muat aktif ---- */
  function boot() {
    ensure();
    if (root.classList.contains('on')) { startAnim(); SBL.set(0.04); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // jika layar muat ada di HTML, mulai seawal mungkin
  if (document.getElementById('sbLoad')) boot();
})();
