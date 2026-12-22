/* Alt Üst – çizim ve denetim. Depolama yok: oyun, platformun yalıtılmış çerçevesinde çalışacak biçimde yazıldı. */
(function () {
  "use strict";
  var A = window.AltUst, L = window.ALT_UST_LEVELS, $ = function (id) { return document.getElementById(id); };
  var canvas = $("board"), g = canvas.getContext("2d"), level = 0, board, state, past = [], done = {}, shake = 0, anim = 1, audio = null, sound = false;
  var C = { ground: "#161d3f", cloth: "#232c5c", warp: "#313c78", thread: "#ece7db", under: "#7f88b8", red: "#d8434b", gold: "#e2a32b", hole: "#0b1026" };
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function load(i) { level = i; board = A.parse(L[i]); state = A.begin(board); past = []; anim = 1; hint(L[i].hint || ""); hud(); draw(); }
  function hint(text) { $("hint").textContent = text; }
  function say(text) { $("live").textContent = text; }
  function beep(freq, len) {
    if (!sound) return;
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    var o = audio.createOscillator(), v = audio.createGain(); o.type = "triangle"; o.frequency.value = freq; v.gain.setValueAtTime(.12, audio.currentTime); v.gain.exponentialRampToValueAtTime(.001, audio.currentTime + len); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + len);
  }
  function hud() {
    var top = state.tops[state.tops.length - 1];
    $("name").textContent = L[level].name; $("count").textContent = "Bölüm " + (level + 1) + " / " + L.length;
    $("layer").textContent = top ? "Üstte" : "Altta"; $("knots").textContent = "İlmek " + state.got + " / " + board.knots;
    $("tie").textContent = "Düğüm at (" + state.ties + ")"; $("tie").setAttribute("aria-pressed", String(state.pending)); $("tie").disabled = !state.pending && state.ties < 1; $("undo").disabled = !past.length;
    $("prev").disabled = level === 0; $("next").disabled = level === L.length - 1; $("rug").disabled = !Object.keys(done).length;
  }
  var WHY = { crossed: "Atkı ipi kendi üstünden geçemez.", knots: "Çıkmadan önce bütün ilmekleri topla.", under: "Çıkışa üstten varmalısın. Bir düğüm sırayı değiştirir.", edge: "" };
  function go(dir) {
    if (state.won) return;
    if (state.dead) { hint("Güve ipi yedi. Geri al (Z) ya da baştan başla (R)."); return; }
    var r = A.step(board, state, dir);
    if (r.blocked) { if (WHY[r.blocked]) hint(WHY[r.blocked]); shake = 1; beep(110, .1); tick(); return; }
    past.push(state); state = r.state; anim = calm ? 1 : 0; hud(); tick();
    var prev = past[past.length - 1];
    if (state.dead) { hint("Güveye üstten bastın. Geri al (Z) ve altından geç."); say("Güveye yakalandın."); beep(90, .4); }
    else if (state.won) { win(); }
    else if (state.got > prev.got) { hint(""); say("İlmek alındı."); beep(660, .16); }
    else if (state.missed > prev.missed) { hint("İlmeğin altından geçtin; onu toplayamadın. Geri al (Z)."); beep(160, .2); }
    else beep(state.tops[state.tops.length - 1] ? 420 : 300, .06);
  }
  function undo() { if (!past.length) return; state = past.pop(); anim = 1; hint(L[level].hint || ""); hud(); draw(); }
  function tie() { state = A.toggleTie(state); hud(); draw(); say(state.pending ? "Düğüm atıldı." : "Düğüm kaldırıldı."); }

  /** Yürünen yol dört yöne aynalanır: her çözüm kendi halı motifini dokur. */
  function motif(ctx, solved, b, x0, y0, size) {
    var n = Math.max(b.w, b.h), px = size / (2 * n), at = {}; solved.path.forEach(function (c, i) { at[c] = solved.tops[i]; });
    ctx.fillStyle = C.ground; ctx.fillRect(x0, y0, size, size);
    for (var c in at) { var x = c % b.w, y = Math.floor(c / b.w); ctx.fillStyle = b.cells[c] === "o" ? C.gold : at[c] ? C.red : C.thread; [[x, y], [2 * n - 1 - x, y], [x, 2 * n - 1 - y], [2 * n - 1 - x, 2 * n - 1 - y]].forEach(function (p) { ctx.fillRect(x0 + p[0] * px, y0 + p[1] * px, px + .5, px + .5); }); }
  }
  function show(title, text, button, paint) { $("dtitle").textContent = title; $("dtext").textContent = text; $("dgo").textContent = button; var m = $("motif").getContext("2d"); m.fillStyle = C.ground; m.fillRect(0, 0, 340, 340); paint(m); $("dialog").showModal(); }
  function rug() { var keys = Object.keys(done); show(keys.length === L.length ? "Halı tamam" : "Halın", keys.length + " / " + L.length + " motif dokudun.", "Kapat", function (m) { keys.forEach(function (k) { var i = +k; motif(m, done[k], A.parse(L[i]), 6 + (i % 4) * 83, 6 + Math.floor(i / 4) * 83, 79); }); }); }
  function win() {
    done[level] = state; hud(); [523, 659, 784].forEach(function (f, i) { setTimeout(function () { beep(f, .25); }, i * 110); });
    setTimeout(function () { show(L[level].name + " dokundu", "Yolun dört yöne yansıdı ve bu motife dönüştü.", level < L.length - 1 ? "Sonraki bölüm" : "Halımı gör", function (m) { motif(m, state, board, 20, 20, 300); }); }, calm ? 0 : 450);
  }
  $("dgo").onclick = function () { $("dialog").close(); if (!state.won) return; if (level < L.length - 1) load(level + 1); else { state = A.begin(board); past = []; hud(); draw(); rug(); } };

  function size() { var r = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1; canvas.width = r.width * d; canvas.height = r.height * d; g.setTransform(d, 0, 0, d, 0, 0); return r; }
  function layout() { var r = canvas.getBoundingClientRect(), s = Math.floor(Math.min((r.width - 24) / board.w, (r.height - 24) / board.h, 96)); return { s: s, x: (r.width - s * board.w) / 2, y: (r.height - s * board.h) / 2 }; }
  function mid(o, c) { return [o.x + (c % board.w + .5) * o.s, o.y + (Math.floor(c / board.w) + .5) * o.s]; }
  function draw() {
    size(); var o = layout(), s = o.s, i, k; g.clearRect(0, 0, canvas.width, canvas.height);
    if (shake > 0) g.translate(Math.sin(shake * 30) * 4 * shake, 0);
    for (i = 0; i < board.cells.length; i++) {
      var x = o.x + (i % board.w) * s, y = o.y + Math.floor(i / board.w) * s, c = board.cells[i];
      if (c === "#") { g.fillStyle = C.hole; g.fillRect(x + 1, y + 1, s - 2, s - 2); continue; }
      g.fillStyle = C.cloth; g.fillRect(x + 1, y + 1, s - 2, s - 2); g.fillStyle = C.warp; for (k = 0; k < 5; k++) g.fillRect(x + s * (.12 + k * .19), y + 1, Math.max(1, s * .045), s - 2);
      if (c === "E") { g.strokeStyle = C.gold; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, s - 10, s - 10); }
    }
    // Alttaki ip kumaşın arkasında soluk ve kesik görünür, üstteki ip kalın ve dolu.
    var n = state.path.length;
    for (i = 1; i < n; i++) {
      var a = mid(o, state.path[i - 1]), b = mid(o, state.path[i]), part = i === n - 1 ? anim : 1, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], e = [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
      line(a, part < .5 ? e : m, state.tops[i - 1], s); if (part >= .5) line(m, e, state.tops[i], s);
    }
    for (i = 0; i < n; i++) if (state.tied[i - 1]) { var q = mid(o, state.path[i]); g.strokeStyle = C.gold; g.lineWidth = 3; g.beginPath(); g.arc(q[0], q[1], s * .2, 0, 7); g.stroke(); }
    for (i = 0; i < board.cells.length; i++) {
      var p = mid(o, i), at = state.path.indexOf(i), t = board.cells[i];
      if (t === "o" && !(at >= 0 && state.tops[at])) diamond(p, s * .24, at >= 0 ? C.under : C.gold);
      if (t === "m") moth(p, s, at >= 0 && !state.tops[at]);
    }
    var head = state.path[n - 1], from = mid(o, state.path[Math.max(0, n - 2)]), to = mid(o, head), h = [from[0] + (to[0] - from[0]) * anim, from[1] + (to[1] - from[1]) * anim], top = state.tops[n - 1], dx = to[0] - from[0], dy = to[1] - from[1];
    g.save(); g.translate(h[0], h[1]); g.rotate(n > 1 ? Math.atan2(dy, dx) : 0); g.beginPath(); g.ellipse(0, 0, s * .36, s * .17, 0, 0, 7); g.fillStyle = state.dead ? C.red : top ? C.thread : C.cloth; g.fill(); g.strokeStyle = top ? "#fff" : C.thread; g.lineWidth = top ? 2 : 3; if (!top) g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]); g.fillStyle = C.red; g.fillRect(-s * .14, -s * .045, s * .28, s * .09); g.restore();
    if (state.pending) { g.strokeStyle = C.gold; g.lineWidth = 4; g.beginPath(); g.arc(h[0], h[1], s * .44, 0, 7); g.stroke(); }
  }
  function line(a, b, top, s) { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineCap = top ? "round" : "butt"; g.strokeStyle = top ? C.red : C.under; g.lineWidth = top ? s * .2 : s * .1; if (!top) g.setLineDash([s * .1, s * .09]); g.stroke(); g.setLineDash([]); }
  function diamond(p, r, color) { g.fillStyle = color; g.beginPath(); g.moveTo(p[0], p[1] - r); g.lineTo(p[0] + r, p[1]); g.lineTo(p[0], p[1] + r); g.lineTo(p[0] - r, p[1]); g.fill(); g.fillStyle = C.ground; g.fillRect(p[0] - r * .22, p[1] - r * .22, r * .44, r * .44); }
  function moth(p, s, calmed) { g.fillStyle = calmed ? C.under : C.thread; [-1, 1].forEach(function (d) { g.beginPath(); g.moveTo(p[0], p[1] - s * .06); g.lineTo(p[0] + d * s * .32, p[1] - s * .24); g.lineTo(p[0] + d * s * .26, p[1] + s * .08); g.lineTo(p[0] + d * s * .14, p[1] + s * .22); g.fill(); }); g.fillStyle = calmed ? C.cloth : C.red; g.fillRect(p[0] - s * .045, p[1] - s * .18, s * .09, s * .36); }
  var running = false;
  function tick() { if (running) return; running = true; var last = performance.now(); (function frame(now) { var dt = (now - last) / 1000; last = now; anim = Math.min(1, anim + dt * 8); shake = calm ? 0 : Math.max(0, shake - dt * 5); draw(); if (anim < 1 || shake > 0) requestAnimationFrame(frame); else running = false; })(last); }

  var KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
  window.addEventListener("keydown", function (e) {
    if ($("dialog").open) return; var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[k]) { e.preventDefault(); go(KEYS[k]); } else if (k === " " && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); tie(); } else if (k === "z") undo(); else if (k === "r") load(level);
  });
  var down = null;
  canvas.addEventListener("pointerdown", function (e) { down = [e.clientX, e.clientY]; canvas.focus(); });
  canvas.addEventListener("pointerup", function (e) {
    if (!down) return; var dx = e.clientX - down[0], dy = e.clientY - down[1], r = canvas.getBoundingClientRect(); down = null;
    if (Math.hypot(dx, dy) < 18) { var h = mid(layout(), state.path[state.path.length - 1]); dx = e.clientX - r.left - h[0]; dy = e.clientY - r.top - h[1]; if (Math.hypot(dx, dy) < layout().s * .4) { tie(); return; } }
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  });
  $("tie").onclick = tie; $("undo").onclick = undo; $("reset").onclick = function () { load(level); }; $("prev").onclick = function () { load(level - 1); }; $("next").onclick = function () { load(level + 1); }; $("rug").onclick = rug;
  $("mute").onclick = function () { sound = !sound; this.textContent = sound ? "Ses açık" : "Ses kapalı"; this.setAttribute("aria-pressed", String(sound)); };
  new ResizeObserver(draw).observe(canvas);
  load(0); canvas.focus();
})();
