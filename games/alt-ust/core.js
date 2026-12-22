/* Alt Üst – kurallar ve çözücü. Tarayıcıda düz betik, testlerde yan etkili modül olarak yüklenir. */
(function (root) {
  "use strict";
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  /** Harita: . boş, # delik, o ilmek, m güve, S başlangıç, E bitiş */
  function parse(level) {
    var rows = level.map, w = rows[0].length, h = rows.length, cells = rows.join("").split("");
    return { w: w, h: h, cells: cells, start: cells.indexOf("S"), exit: cells.indexOf("E"), knots: cells.filter(function (c) { return c === "o"; }).length, ties: level.ties || 0 };
  }
  function begin(b) { return { path: [b.start], tops: [true], tied: [], pending: false, ties: b.ties, got: 0, missed: 0, dead: false, won: false }; }
  function target(b, at, dir) {
    var x = at % b.w + DIRS[dir][0], y = Math.floor(at / b.w) + DIRS[dir][1];
    return x < 0 || y < 0 || x >= b.w || y >= b.h ? -1 : y * b.w + x;
  }
  /** Bir adım. Sonuç: {state} ya da {blocked: neden} */
  function step(b, s, dir) {
    if (s.dead || s.won) return { blocked: "over" };
    var to = target(b, s.path[s.path.length - 1], dir);
    if (to < 0 || b.cells[to] === "#") return { blocked: "edge" };
    if (s.path.indexOf(to) >= 0) return { blocked: "crossed" };
    var top = s.pending ? s.tops[s.tops.length - 1] : !s.tops[s.tops.length - 1], c = b.cells[to];
    if (c === "E" && (s.got < b.knots || !top)) return { blocked: s.got < b.knots ? "knots" : "under" };
    return { state: {
      path: s.path.concat(to), tops: s.tops.concat(top), tied: s.tied.concat(s.pending), pending: false, ties: s.ties - (s.pending ? 1 : 0),
      got: s.got + (c === "o" && top ? 1 : 0), missed: s.missed + (c === "o" && !top ? 1 : 0), dead: c === "m" && top, won: c === "E",
    } };
  }
  function toggleTie(s) { return s.dead || s.won || (!s.pending && s.ties < 1) ? s : Object.assign({}, s, { pending: !s.pending }); }

  /** Derinlik öncelikli arama: en çok `cap` çözüm bulur. */
  function solve(b, cap, budget) {
    var found = [], left = budget || 4e6, names = Object.keys(DIRS), seen = new Uint8Array(b.cells.length), path = [], ties = 0;
    function walk(at, top, tiesLeft, got) {
      if (found.length >= cap || --left < 0) return;
      for (var i = 0; i < 4; i++) {
        var to = target(b, at, names[i]); if (to < 0 || seen[to] || b.cells[to] === "#") continue;
        for (var tie = 0; tie <= (tiesLeft > 0 ? 1 : 0); tie++) {
          var t = tie ? top : !top, c = b.cells[to];
          if (c === "m" && t) continue; if (c === "o" && !t) continue; if (c === "E" && (!t || got < b.knots)) continue;
          path.push([names[i], tie === 1]);
          if (c === "E") { found.push({ moves: path.slice(), ties: b.ties - tiesLeft + tie }); }
          else { seen[to] = 1; walk(to, t, tiesLeft - tie, got + (c === "o" ? 1 : 0)); seen[to] = 0; }
          path.pop();
          if (found.length >= cap || left < 0) return;
        }
      }
    }
    seen[b.start] = 1; walk(b.start, true, b.ties, 0);
    return { found: found, complete: left >= 0 };
  }
  root.AltUst = { DIRS: DIRS, parse: parse, begin: begin, step: step, toggleTie: toggleTie, solve: solve };
})(typeof globalThis !== "undefined" ? globalThis : window);
