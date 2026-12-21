/* ============================================================
   Roni — the tulip bouquet.
   A JavaScript port of the character-cell bouquet renderer by
   diamondart.dev (original: Python + numpy + pygame). Geometry,
   palette, shading, glyph choice and choreography follow the
   original; only the language changed.
   ============================================================ */
(function () {
  "use strict";

  var HOST = document.getElementById("bouquet");
  if (!HOST) return;

  var REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DPR = Math.min(window.devicePixelRatio || 1, 2);

  /* ---------- constants (from the original) ---------- */
  var INTRO_SECONDS = 7.0, LOOP_SECONDS = 17.0, FPS = 60;
  var BACKGROUND = [5, 5, 5];
  var PAPER_TIMES = [0.00, 0.42], TULIP_TIMES = [0.14, 0.88], SPRAY_TIMES = [0.26, 0.92],
      RIBBON_TIMES = [0.62, 0.97], BLOOM_TIMES = [0.52, 1.00];
  var ENTRY_DISTANCE = 8.5, ENTRY_FLIGHT = 0.52, ENTRY_DIP = 0.09;

  var TULIPS = [[0.05,-1.05],[-1.00,-0.85],[0.98,-0.72],[-1.60,-0.15],[1.55,-0.15],[-0.52,-0.20],
                [0.55,-0.15],[-1.12,0.62],[1.08,0.66],[0.08,0.62],[-0.45,1.25],[0.62,1.30]];
  var TULIP_HEIGHT = 1.24, TULIP_WIDTH = 1.16, DEW_PER_PETAL = 3;
  var LEAF_COUNT = 20, SPRAY_COUNT = 40, BLOSSOMS_PER_SPRAY = 11;

  /* Detail knobs. A phone gets a coarser, cheaper bouquet that still reads
     the same from where it is seen; a desktop keeps the full grid. */
  var LEAF_FULL = LEAF_COUNT, SPRAY_FULL = SPRAY_COUNT, BLOSSOM_FULL = BLOSSOMS_PER_SPRAY;
  var COARSE = false;
  /* sheet density: how many 3D points each petal, leaf and blossom is made of.
     The character grid decides how fine the picture looks; this decides how
     much geometry is behind it, and it is the expensive half on a phone. */
  var SHEET = 1;

  var TURN_ANGLE = 23.0, SWAY = 0.05, BREATH = 0.22;
  var CAMERA_TILT = 20.0, CAMERA_DISTANCE = 17.0, VIEW_WIDTH = 5.7, CENTER_HEIGHT = -0.55;

  var SUN_SHADOW = 0.30, SUN_DRIFT = 0.9, DUST_COUNT = 70, DUST_SIZE = 24, RAY_LIGHT = 0.30, GROW_GLOW = 0.95;
  var PETAL_COUNT = 190, FALLING_PETALS = 30, PETAL_SIZE_MIN = 0.17, PETAL_SIZE_MAX = 0.30;
  var DUST_FULL = DUST_COUNT, PETAL_FULL = PETAL_COUNT, FALLING_FULL = FALLING_PETALS;
  function setDetail(coarse) {
    COARSE = coarse;
    SHEET = coarse ? 0.66 : 1;
    LEAF_COUNT = coarse ? 16 : LEAF_FULL;
    SPRAY_COUNT = coarse ? 28 : SPRAY_FULL;
    BLOSSOMS_PER_SPRAY = coarse ? 8 : BLOSSOM_FULL;
    DUST_COUNT = coarse ? 45 : DUST_FULL;
    PETAL_COUNT = coarse ? 140 : PETAL_FULL;
    FALLING_PETALS = coarse ? 18 : FALLING_FULL;
  }
  var VORTEX_TURNS = 1.6, VORTEX_ARMS = 3, VORTEX_FLIGHT = 0.52;

  var CHAR_SIZE = 9, LINE_HEIGHT = 0.95, CELL_FILL = 0.56, BRIGHTNESS = 1.55, OUTLINE = 0.52,
      OCCLUSION = 0.62, TRANSLUCENCY = 0.42;

  var PETAL_PINK = [246,112,146], PETAL_DEEP = [206,30,86], PETAL_PALE = [255,230,226], PETAL_BASE = [244,226,170];
  var STEM_COLOR = [112,150,70], LEAF_LIGHT = [116,160,66], LEAF_DARK = [22,56,26], TWIG_COLOR = [116,136,60];
  var BLOSSOM_COLORS = [[255,246,224],[255,246,224],[236,150,168],[188,196,134]];
  var PAPER_LIGHT = [250,228,196], PAPER_DARK = [150,108,76];
  var RIBBON_LIGHT = [255,176,180], RIBBON_DARK = [176,78,92];
  var SUN_COLOR = [255,232,198], SHADE_COLOR = [228,184,170], DUST_COLOR = [255,206,130];
  var RAY_COLOR = [255,176,104], GLOW_COLOR = [255,214,140];
  var ANTHER_COLOR = [92,62,40], PISTIL_COLOR = [222,218,132];
  var USERNAME = "diamondart.dev", HUD_COLOR = [190,190,190], HUD_DIM = [130,130,130];

  /* the original numbers materials EMPTY,TULIP,STEM,LEAF,BLOSSOM,PAPER,RIBBON,PETAL = 0..7 */
  var NO_M = 0, TULIP_M = 1, STEM_M = 2, LEAF_M = 3, BLOSSOM_M = 4, PAPER_M = 5, RIBBON_M = 6, PETAL_M = 7;

  var TOKENS = [
    [" ", " ", " "],
    ["(;)", "tulip()", "tulip{}bloom()"],
    ["|;", "stem|", "stem()"],
    [";,", "leaf;", "leaf()"],
    ["*", "*o", "@*"],
    [":;", "wrap=", "paper[]="],
    ["=-", "bow()", "ribbon[]"],
    ["~", "petal", "petal"]
  ];
  var TAU = Math.PI * 2;
  var KNOT = [0.0, -2.30, 0.0];
  var KL = Math.hypot(-0.62, 0.55, 0.56);
  var KEY_LIGHT = [-0.62 / KL, 0.55 / KL, 0.56 / KL];

  /* ---------- math ---------- */
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  /* a small sine table: the shading pass asks for a sine per point per frame,
     and that single call was most of the frame cost at 60fps */
  var SIN_N = 2048, SIN_SCALE = SIN_N / TAU;
  var SIN_TAB = new Float32Array(SIN_N);
  for (var _si = 0; _si < SIN_N; _si++) SIN_TAB[_si] = Math.sin(_si / SIN_N * TAU);
  function fastSin(x) { var k = (x * SIN_SCALE) % SIN_N; if (k < 0) k += SIN_N; return SIN_TAB[k | 0]; }
  function smoothstep(lo, hi, x) { var t = clamp((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); }
  function domeHeight(x, z) { return 1.55 - 0.24 * x * x - 0.62 * z; }

  /* deterministic PRNG (mulberry32) with the numpy-ish surface we need */
  function makeRng(seed) {
    var s = seed >>> 0;
    function next() {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      random: next,
      uniform: function (a, b) { return a + (b - a) * next(); },
      integers: function (n) { return Math.min(n - 1, Math.floor(next() * n)); },
      normal3: function () {
        var u = Math.max(next(), 1e-9), v = next();
        var r = Math.sqrt(-2 * Math.log(u)), a = TAU * v;
        return [r * Math.cos(a), r * Math.sin(a), r * Math.sin(a + 1.2)];
      },
      permute: function (n) {
        var a = new Int32Array(n), i, j, tmp;
        for (i = 0; i < n; i++) a[i] = i;
        for (i = n - 1; i > 0; i--) { j = Math.floor(next() * (i + 1)); tmp = a[i]; a[i] = a[j]; a[j] = tmp; }
        return a;
      }
    };
  }

  function norm3(v) {
    var l = Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]);
    if (l < 1e-9) return [0, 1, 0];
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function flowerFrame(axis, spin) {
    var ref = Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    var side = norm3([ref[1]*axis[2] - ref[2]*axis[1], ref[2]*axis[0] - ref[0]*axis[2], ref[0]*axis[1] - ref[1]*axis[0]]);
    var other = [side[1]*axis[2] - side[2]*axis[1], side[2]*axis[0] - side[0]*axis[2], side[0]*axis[1] - side[1]*axis[0]];
    var c = Math.cos(spin), s = Math.sin(spin);
    return [
      c*side[0] + s*other[0], axis[0], c*other[0] - s*side[0],
      c*side[1] + s*other[1], axis[1], c*other[1] - s*side[1],
      c*side[2] + s*other[2], axis[2], c*other[2] - s*side[2]
    ];
  }
  function bezier(p, n) {
    var out = new Float32Array(n * 3), i, t, mt, a, b, c, d;
    for (i = 0; i < n; i++) {
      t = n > 1 ? i / (n - 1) : 0; mt = 1 - t;
      a = mt*mt*mt; b = 3*t*mt*mt; c = 3*t*t*mt; d = t*t*t;
      out[i*3]   = a*p[0][0] + b*p[1][0] + c*p[2][0] + d*p[3][0];
      out[i*3+1] = a*p[0][1] + b*p[1][1] + c*p[2][1] + d*p[3][1];
      out[i*3+2] = a*p[0][2] + b*p[1][2] + c*p[2][2] + d*p[3][2];
    }
    return out;
  }
  function resample(path, n) {
    var m = path.length / 3, out = new Float32Array(n * 3), i, k;
    for (i = 0; i < n; i++) {
      var t = n > 1 ? (i / (n - 1)) * (m - 1) : 0;
      var i0 = Math.floor(t), f = t - i0, i1 = Math.min(i0 + 1, m - 1);
      for (k = 0; k < 3; k++) out[i*3+k] = path[i0*3+k] + (path[i1*3+k] - path[i0*3+k]) * f;
    }
    return out;
  }
  function pathLength(path) {
    var m = path.length / 3, sum = 0, i;
    for (i = 1; i < m; i++) {
      var dx = path[i*3] - path[(i-1)*3], dy = path[i*3+1] - path[(i-1)*3+1], dz = path[i*3+2] - path[(i-1)*3+2];
      sum += Math.sqrt(dx*dx + dy*dy + dz*dz);
    }
    return sum;
  }
  /* normals of a (rows x cols x 3) point grid, like np.gradient + cross */
  function sheetNormals(grid, rows, cols) {
    var out = new Float32Array(rows * cols * 3), r, c, o;
    function at(r, c, k) { return grid[(r*cols + c)*3 + k]; }
    for (r = 0; r < rows; r++) {
      var dr0 = r > 0 ? r - 1 : r, dr1 = r < rows - 1 ? r + 1 : r;
      var sr = (dr1 - dr0) || 1;
      for (c = 0; c < cols; c++) {
        var dc0 = c > 0 ? c - 1 : c, dc1 = c < cols - 1 ? c + 1 : c;
        var sc = (dc1 - dc0) || 1;
        var a0 = (at(dr1, c, 0) - at(dr0, c, 0)) / sr,
            a1 = (at(dr1, c, 1) - at(dr0, c, 1)) / sr,
            a2 = (at(dr1, c, 2) - at(dr0, c, 2)) / sr;
        var b0 = (at(r, dc1, 0) - at(r, dc0, 0)) / sc,
            b1 = (at(r, dc1, 1) - at(r, dc0, 1)) / sc,
            b2 = (at(r, dc1, 2) - at(r, dc0, 2)) / sc;
        var nx = a1*b2 - a2*b1, ny = a2*b0 - a0*b2, nz = a0*b1 - a1*b0;
        var l = Math.sqrt(nx*nx + ny*ny + nz*nz);
        if (l < 1e-9) { nx = 0; ny = 1; nz = 0; l = 1; }
        o = (r*cols + c) * 3;
        out[o] = nx/l; out[o+1] = ny/l; out[o+2] = nz/l;
      }
    }
    return out;
  }
  function tube(path, radius, spacing) {
    var n = Math.max(3, Math.floor(pathLength(path) / spacing));
    var center = resample(path, n);
    var profile = typeof radius === "number" ? [radius] : radius;
    var r = new Float32Array(n), i, m;
    for (i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) : 0, pos = t * (profile.length - 1), p0 = Math.floor(pos), f = pos - p0;
      var p1 = Math.min(p0 + 1, profile.length - 1);
      r[i] = profile[p0] + (profile[p1] - profile[p0]) * f;
    }
    var rmax = 0;
    for (i = 0; i < n; i++) if (r[i] > rmax) rmax = r[i];
    m = Math.max(6, Math.floor(TAU * rmax / spacing));
    var pos3 = new Float32Array(n * m * 3), nrm3 = new Float32Array(n * m * 3);
    for (i = 0; i < n; i++) {
      var i0 = i > 0 ? i - 1 : 0, i1 = i < n - 1 ? i + 1 : n - 1;
      var tx = center[i1*3] - center[i0*3], ty = center[i1*3+1] - center[i0*3+1], tz = center[i1*3+2] - center[i0*3+2];
      var tl = Math.sqrt(tx*tx + ty*ty + tz*tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      /* side = normalize(cross(tangent, [0.31,0.22,0.92])) */
      var sx = ty*0.92 - tz*0.22, sy = tz*0.31 - tx*0.92, sz = tx*0.22 - ty*0.31;
      var sl = Math.sqrt(sx*sx + sy*sy + sz*sz) || 1;
      sx /= sl; sy /= sl; sz /= sl;
      var ux = sy*tz - sz*ty, uy = sz*tx - sx*tz, uz = sx*ty - sy*tx;
      var ul = Math.sqrt(ux*ux + uy*uy + uz*uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      for (var j = 0; j < m; j++) {
        var a = (j / m) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        var nx = sx*ca + ux*sa, ny = sy*ca + uy*sa, nz = sz*ca + uz*sa;
        var o = (i*m + j) * 3;
        pos3[o] = center[i*3] + nx*r[i];
        pos3[o+1] = center[i*3+1] + ny*r[i];
        pos3[o+2] = center[i*3+2] + nz*r[i];
        nrm3[o] = nx; nrm3[o+1] = ny; nrm3[o+2] = nz;
      }
    }
    return { pos: pos3, nrm: nrm3, count: n * m };
  }

  /* ============================================================
     Bouquet: every petal, stem, leaf, blossom, the wrap and the
     ribbon, built once at the density the cell grid can show.
     ============================================================ */
  function Bouquet(spacing) {
    this.spacing = spacing;
    this.rng = makeRng(7);
    this.grain = makeRng(9);
    this.parts = [];
    this.kinds = [];
    this.delays = [];
    this.headings = [];
    var i;
    this._paper();
    this._ribbon();
    for (i = 0; i < TULIPS.length; i++) this._tulip(i, [TULIPS[i][0], domeHeight(TULIPS[i][0], TULIPS[i][1]), TULIPS[i][1]]);
    for (i = 0; i < LEAF_COUNT; i++) this._leaf(i);
    for (i = 0; i < SPRAY_COUNT; i++) this._spray(i);
    this.flatten();
  }

  Bouquet.prototype._item = function (kind, delay, end) {
    end = end || [0, 1, 0];
    this.headings.push(norm3(end));
    this.kinds.push(kind);
    this.delays.push(delay || 0);
  };

  /* flat(v) -> Float32Array of length 3n; v may be one vec3 or n of them */
  function flat3(v, n) {
    if (v.length === 3 && n !== 1) {
      var out = new Float32Array(n * 3), i;
      for (i = 0; i < n; i++) { out[i*3] = v[0]; out[i*3+1] = v[1]; out[i*3+2] = v[2]; }
      return out;
    }
    return v instanceof Float32Array ? v : Float32Array.from(v);
  }
  function flat1(v, n) {
    if (typeof v === "number") { var out = new Float32Array(n), i; for (i = 0; i < n; i++) out[i] = v; return out; }
    return v instanceof Float32Array ? v : Float32Array.from(v);
  }

  Bouquet.prototype._add = function (offset, local, nrm, color, material, opened, nrmOpen, arrive, keep) {
    if (!(nrm instanceof Float32Array)) nrm = Float32Array.from(nrm);
    var n = nrm.length / 3, i;
    var off = flat3(offset, n), loc = flat3(local, n), col = flat3(color, n);
    var op = new Float32Array(n * 3);
    if (opened) {
      var opf = flat3(opened, n);
      for (i = 0; i < n * 3; i++) op[i] = opf[i] - loc[i];
    }
    var no = nrmOpen ? flat3(nrmOpen, n) : nrm;
    var ar = flat1(arrive === undefined || arrive === null ? 0 : arrive, n);
    var mat = new Uint8Array(n), item = new Int32Array(n);
    for (i = 0; i < n; i++) { mat[i] = material; item[i] = this.kinds.length - 1; }
    if (keep) {
      var kept = 0, j;
      for (i = 0; i < n; i++) if (keep[i]) kept++;
      var o2 = new Float32Array(kept*3), l2 = new Float32Array(kept*3), p2 = new Float32Array(kept*3),
          n2 = new Float32Array(kept*3), no2 = new Float32Array(kept*3), c2 = new Float32Array(kept*3),
          a2 = new Float32Array(kept), m2 = new Uint8Array(kept), it2 = new Int32Array(kept);
      var k = 0;
      for (i = 0; i < n; i++) {
        if (!keep[i]) continue;
        for (j = 0; j < 3; j++) {
          o2[k*3+j] = off[i*3+j]; l2[k*3+j] = loc[i*3+j]; p2[k*3+j] = op[i*3+j];
          n2[k*3+j] = nrm[i*3+j]; no2[k*3+j] = no[i*3+j]; c2[k*3+j] = col[i*3+j];
        }
        a2[k] = ar[i]; m2[k] = mat[i]; it2[k] = item[i];
        k++;
      }
      this.parts.push({ offset: o2, local: l2, opening: p2, nrm: n2, nrm_open: no2, color: c2,
                        material: m2, item: it2, arrive: a2 });
      return;
    }
    this.parts.push({ offset: off, local: loc, opening: op, nrm: nrm, nrm_open: no, color: col,
                      material: mat, item: item, arrive: ar });
  };

  Bouquet.prototype._paper = function () {
    var sp = this.spacing, i, j, layer, c, lc = [0, 0, 0];
    this._item(PAPER_M, 0);
    for (layer = 0; layer < 2; layer++) {
      var corners = layer === 0 ? 5 : 7, turn = layer === 0 ? 0.5 : 0.1;
      var A = Math.floor(TAU * 2.6 / sp), S = Math.floor(5.8 / sp);
      if (A < 8) A = 8; if (S < 3) S = 3;
      var n = S * A;
      var grid = new Float32Array(n * 3), color = new Float32Array(n * 3), arrive = new Float32Array(n);
      var keep = new Uint8Array(n);
      for (j = 0; j < A; j++) {
        var a = -Math.PI + j * TAU / A;
        var side = Math.abs(a) / Math.PI;
        var wedge = Math.abs(((a / TAU * corners + turn) % 1.0) * 2 - 1);
        var limit = 0.35 + 0.50 * smoothstep(0, 0.55, side) + 0.10 * smoothstep(0.5, 1, side);
        var fold = Math.sin(a * 9 + 1.4 * layer) + 0.5 * Math.sin(a * 16 + 2.0);
        for (i = 0; i < S; i++) {
          var s = i / (S - 1);
          var q = s * (limit + 0.12 * wedge * smoothstep(0.05, 0.3, side) - 0.05 * layer);
          var lip = smoothstep(0.80, 1.0, s) * (1.0 - smoothstep(0.35, 0.75, side));
          var r = 0.30 + 2.35 * Math.pow(Math.max(q, 0), 0.80) + 0.10 * layer * smoothstep(0.1, 0.5, q) + 0.14 * lip;
          r = r + 0.055 * fold * smoothstep(0, 0.2, q) * (1 - 0.6 * q);
          var y = 5.0 * q - 0.16 * lip * lip;
          var k = (i * A + j) * 3;
          grid[k] = r * Math.sin(a); grid[k+1] = y; grid[k+2] = r * Math.cos(a);
          var tone = 0.66 + 0.16 * fold * (1 - 0.6 * q) + 0.10 * s - 0.35 * Math.exp(-Math.pow(q / 0.07, 2));
          tone = clamp(tone, 0, 1);
          lc[0] = PAPER_DARK[0] + (PAPER_LIGHT[0] - PAPER_DARK[0]) * tone;
          lc[1] = PAPER_DARK[1] + (PAPER_LIGHT[1] - PAPER_DARK[1]) * tone;
          lc[2] = PAPER_DARK[2] + (PAPER_LIGHT[2] - PAPER_DARK[2]) * tone;
          var e = 0.8 * smoothstep(0.975, 0.99, s);
          color[k]   = lc[0] + (255 - lc[0]) * e;
          color[k+1] = lc[1] + (244 - lc[1]) * e;
          color[k+2] = lc[2] + (216 - lc[2]) * e;
          arrive[i * A + j] = 0.15 + 0.85 * q;
          keep[i * A + j] = !(layer === 1 && side > 0.62 && s < 0.80) ? 1 : 0;
        }
      }
      this._add(grid, [0, 0, 0], sheetNormals(grid, S, A), color, PAPER_M, null, null, arrive, keep);
    }
    /* the pointed foot of the wrap */
    var A2 = Math.floor(TAU * 1.4 / sp), S2 = Math.floor(2.5 / sp);
    if (A2 < 8) A2 = 8; if (S2 < 3) S2 = 3;
    var n2 = S2 * A2;
    var g2 = new Float32Array(n2 * 3), c2 = new Float32Array(n2 * 3), a2 = new Float32Array(n2), k2 = new Uint8Array(n2);
    for (j = 0; j < A2; j++) {
      var a3 = j * TAU / A2;
      var fold2 = Math.sin(a3 * 7) + 0.5 * Math.sin(a3 * 12 + 1.0);
      var keepA = Math.cos(a3) > -0.55;
      for (i = 0; i < S2; i++) {
        var s2 = i / (S2 - 1);
        var r2 = (0.30 + 0.72 * Math.sin(Math.PI / 2 * Math.pow(s2, 0.8))) * (1 + 0.10 * fold2 * (1 - 0.4 * s2));
        var kk = (i * A2 + j) * 3;
        g2[kk] = r2 * Math.sin(a3);
        g2[kk+1] = -1.75 * s2 + 0.05 * fold2 * s2;
        g2[kk+2] = r2 * Math.cos(a3);
        var t2 = clamp(0.55 + 0.26 * fold2 + 0.15 * s2, 0, 1);
        c2[kk]   = PAPER_DARK[0] + (PAPER_LIGHT[0] - PAPER_DARK[0]) * t2;
        c2[kk+1] = PAPER_DARK[1] + (PAPER_LIGHT[1] - PAPER_DARK[1]) * t2;
        c2[kk+2] = PAPER_DARK[2] + (PAPER_LIGHT[2] - PAPER_DARK[2]) * t2;
        a2[i * A2 + j] = 0.45 * s2;
        k2[i * A2 + j] = keepA && s2 >= 0 ? 1 : 0;
      }
    }
    this._add(g2, [0, 0, 0], sheetNormals(g2, S2, A2), c2, PAPER_M, null, null, a2, k2);
  };

  Bouquet.prototype._ribbon = function () {
    var sp = this.spacing, i, j, sign, k;
    this._item(RIBBON_M, 0);
    /* the band around the waist */
    var A = Math.max(8, Math.floor(TAU * 0.5 / sp)), H = Math.max(6, Math.floor(0.30 / sp));
    var n = A * H, band = new Float32Array(n * 3), bc = new Float32Array(n * 3), ar = new Float32Array(n);
    for (i = 0; i < H; i++) {
      var h = -1 + 2 * i / (H - 1);
      for (j = 0; j < A; j++) {
        var a = j * TAU / A, o = (i * A + j) * 3;
        band[o] = 0.40 * Math.sin(a); band[o+1] = 0.13 * h; band[o+2] = 0.40 * Math.cos(a);
        var tone = clamp(0.6 + 0.3 * Math.cos(h * 7), 0, 1);
        bc[o]   = RIBBON_DARK[0] + (RIBBON_LIGHT[0] - RIBBON_DARK[0]) * tone;
        bc[o+1] = RIBBON_DARK[1] + (RIBBON_LIGHT[1] - RIBBON_DARK[1]) * tone;
        bc[o+2] = RIBBON_DARK[2] + (RIBBON_LIGHT[2] - RIBBON_DARK[2]) * tone;
        ar[i * A + j] = 0.30 * Math.abs(((a - Math.PI) % TAU) / Math.PI - 1.0);
      }
    }
    this._add([0, 0, 0], band, sheetNormals(band, H, A), bc, RIBBON_M, null, null, ar);

    var front = [0.0, 0.02, 0.46];
    for (var si = 0; si < 2; si++) {
      sign = si === 0 ? -1 : 1;
      var loop = bezier([[0,0,0],[sign*1.25,0.95,0.20],[sign*1.75,-0.70,0.34],[0,0,0.10]], 80);
      var tail = bezier([[0,0,0.05],[sign*0.35,-0.50,0.42],[sign*0.50,-1.15,0.75],[sign*1.05,-2.05,0.80]], 60);
      for (var p = 0; p < 2; p++) {
        var path = p === 0 ? loop : tail, width = p === 0 ? 0.14 : 0.15;
        var cnt = Math.max(3, Math.floor(pathLength(path) / sp * 1.2));
        var center = resample(path, cnt);
        var V = Math.max(7, Math.floor(2 * width / sp * 1.2));
        var grid = new Float32Array(cnt * V * 3), gc = new Float32Array(cnt * V * 3), ga = new Float32Array(cnt * V);
        for (i = 0; i < cnt; i++) {
          var i0 = i > 0 ? i - 1 : 0, i1 = i < cnt - 1 ? i + 1 : cnt - 1;
          var tx = center[i1*3] - center[i0*3], ty = center[i1*3+1] - center[i0*3+1];
          /* flat = normalize(cross(tangent, [0,0,1])) = (ty, -tx, 0) */
          var fl = Math.sqrt(ty*ty + tx*tx) || 1;
          var fx = ty / fl, fy = -tx / fl;
          var ax = 0.8 * fx, ay = 0.8 * fy, az = 0.5;
          var al = Math.sqrt(ax*ax + ay*ay + az*az) || 1;
          ax /= al; ay /= al; az /= al;
          var t = cnt > 1 ? i / (cnt - 1) : 0;
          var w = width * (0.35 + 0.65 * smoothstep(0, 0.2, t));
          for (j = 0; j < V; j++) {
            var v = -1 + 2 * j / (V - 1);
            var o2 = (i * V + j) * 3;
            grid[o2]   = front[0] + center[i*3]   + ax * (w * v);
            grid[o2+1] = front[1] + center[i*3+1] + ay * (w * v);
            grid[o2+2] = front[2] + center[i*3+2] + az * (w * v);
            var tone2 = clamp(0.55 + 0.35 * Math.sin(9 * t + sign) + 0.25 * Math.pow(Math.abs(v), 4), 0, 1);
            gc[o2]   = RIBBON_DARK[0] + (RIBBON_LIGHT[0] - RIBBON_DARK[0]) * tone2;
            gc[o2+1] = RIBBON_DARK[1] + (RIBBON_LIGHT[1] - RIBBON_DARK[1]) * tone2;
            gc[o2+2] = RIBBON_DARK[2] + (RIBBON_LIGHT[2] - RIBBON_DARK[2]) * tone2;
            ga[i * V + j] = 0.32 + 0.68 * t;
          }
        }
        this._add([0, 0, 0], grid, sheetNormals(grid, cnt, V), gc, RIBBON_M, null, null, ga);
      }
    }
    /* the knot */
    var NB = 900, ball = new Float32Array(NB * 3), bp = new Float32Array(NB * 3);
    for (i = 0; i < NB; i++) {
      var nv = norm3(this.grain.normal3());
      ball[i*3] = nv[0]; ball[i*3+1] = nv[1]; ball[i*3+2] = nv[2];
      bp[i*3]   = front[0] + nv[0] * 0.15;
      bp[i*3+1] = front[1] + nv[1] * 0.14;
      bp[i*3+2] = front[2] + 0.08 + nv[2] * 0.10;
    }
    this._add([0, 0, 0], bp, ball, [RIBBON_LIGHT[0], RIBBON_LIGHT[1], RIBBON_LIGHT[2]], RIBBON_M, null, null, 0.28);
  };

  Bouquet.prototype._stem = function (end, radius, color, material) {
    var e = [end[0] - KNOT[0], end[1] - KNOT[1], end[2] - KNOT[2]];
    var path = bezier([[0,0,0],[e[0]*0.15, e[1]*0.35, e[2]*0.15],[e[0]*0.75, e[1]*0.68, e[2]*0.75], e], 40);
    var t = tube(path, radius, this.spacing);
    this._add(t.pos, [0, 0, 0], t.nrm, color, material);
    return path;
  };

  /* Lagrange interpolation of 5 knots at a degree-4 polynomial (np.polyfit equivalent) */
  function polyFit4(knots, vals, s) {
    var out = 0, i, j, term;
    for (i = 0; i < 5; i++) {
      term = vals[i];
      for (j = 0; j < 5; j++) if (j !== i) term *= (s - knots[j]) / (knots[i] - knots[j]);
      out += term;
    }
    return out;
  }

  Bouquet.prototype._tulip = function (k, base) {
    var sp = this.spacing, rng = this.rng, i, j, p;
    this._item(TULIP_M, k / (TULIPS.length - 1), [base[0] - KNOT[0], base[1] - KNOT[1], base[2] - KNOT[2]]);
    var size = rng.uniform(0.88, 1.10), deep = rng.uniform(0.0, 0.55), loose = rng.uniform(0.35, 1.0);
    var path = this._stem(base, 0.055, STEM_COLOR, STEM_M);
    var m = path.length / 3;
    var tip = [path[(m-1)*3], path[(m-1)*3+1], path[(m-1)*3+2]];
    var back = [path[(m-6)*3], path[(m-6)*3+1], path[(m-6)*3+2]];
    var dir = norm3([tip[0]-back[0], tip[1]-back[1], tip[2]-back[2]]);
    var jitter = [rng.uniform(-0.2,0.2), rng.uniform(-0.2,0.2), rng.uniform(-0.2,0.2)];
    var axis = norm3([dir[0]+jitter[0], dir[1]+jitter[1]+0.12, dir[2]+jitter[2]]);
    var frame = flowerFrame(axis, rng.uniform(0, TAU));
    var knots = [0.0, 0.14, 0.42, 0.75, 1.0];
    var closed = [0.04, 0.25, 0.35, 0.27, 0.08];
    var open = [0.04 + loose*(0.04-0.04), 0.25 + loose*(0.29-0.25), 0.35 + loose*(0.43-0.35),
                0.27 + loose*(0.41-0.27), 0.08 + loose*(0.35-0.08)];
    var S = Math.max(3, Math.floor(SHEET * 1.25 * TULIP_HEIGHT / sp));
    var U = Math.max(3, Math.floor(SHEET * 1.15 / sp));
    var sArr = new Float32Array(S), uArr = new Float32Array(U), outline = new Float32Array(S);
    for (i = 0; i < S; i++) {
      sArr[i] = i / (S - 1);
      outline[i] = Math.pow(Math.sin(Math.PI * (0.15 + 0.62 * sArr[i])), 0.65) * Math.pow(1 - Math.pow(sArr[i], 6), 0.55);
    }
    for (j = 0; j < U; j++) uArr[j] = -1 + 2 * j / (U - 1);

    var c0 = [0, 0, 0], c1 = [0, 0, 0];
    for (p = 0; p < 6; p++) {
      var outer = p % 2 === 0;
      var turn = rng.uniform(-0.10, 0.10), tall = rng.uniform(0.93, 1.06),
          lean = rng.uniform(-0.03, 0.05), wave = rng.uniform(0, TAU);
      var n = S * U;
      var gClosed = new Float32Array(n * 3), gOpen = new Float32Array(n * 3), color = new Float32Array(n * 3);
      for (i = 0; i < S; i++) {
        var s = sArr[i];
        for (j = 0; j < U; j++) {
          var u = uArr[j];
          var angle = TAU * p / 6 + turn + 1.0821 * outline[i] * u; /* radians(62) */
          var ca = Math.cos(angle), sa = Math.sin(angle);
          var idx = i * U + j, o = idx * 3;
          for (var pr = 0; pr < 2; pr++) {
            var profile = pr === 0 ? closed : open, flare = pr === 0 ? 0 : loose;
            var r = polyFit4(knots, profile, s) * TULIP_WIDTH;
            r = r * ((outer ? 1.07 : 0.90) + 0.060 * u - 0.07 * u * u);
            r = r + lean * flare * s * s + 0.020 * Math.exp(-Math.pow(u / 0.10, 2)) * Math.sin(Math.PI * s);
            r = r + 0.010 * Math.cos(u * 11) * Math.sin(Math.PI * s);
            r = r + (0.012 * Math.sin(5 * u + wave) * Math.abs(u) + 0.05 * flare * (1 - u * u)) * Math.pow(s, 5);
            var height = TULIP_HEIGHT * tall * s * (outer ? 1.0 : 1.04) - 0.035 * flare * Math.pow(s, 6);
            var lx = r * ca * size, ly = height * size, lz = r * sa * size;
            var g = pr === 0 ? gClosed : gOpen;
            g[o]   = lx*frame[0] + ly*frame[3] + lz*frame[6];
            g[o+1] = lx*frame[1] + ly*frame[4] + lz*frame[7];
            g[o+2] = lx*frame[2] + ly*frame[5] + lz*frame[8];
          }
          /* petal colour */
          var border = 0.70 + 0.07 * Math.sin(17 * s + wave) + 0.05 * Math.sin(31 * s + 2 * wave * (u < 0 ? -1 : 1)) - 0.30 * smoothstep(0.55, 1.0, s);
          var flame = smoothstep(border + 0.20, border - 0.22, Math.abs(u));
          var k1 = flame * (0.55 + 0.45 * smoothstep(1.0, 0.6, s));
          c0[0] = PETAL_PALE[0] + (PETAL_PINK[0] - PETAL_PALE[0]) * k1;
          c0[1] = PETAL_PALE[1] + (PETAL_PINK[1] - PETAL_PALE[1]) * k1;
          c0[2] = PETAL_PALE[2] + (PETAL_PINK[2] - PETAL_PALE[2]) * k1;
          var heart = Math.exp(-Math.pow(u / (0.48 - 0.22 * s), 2)) * smoothstep(0.98, 0.40, s);
          var k2 = clamp(0.72 * heart + deep * 0.45 * flame, 0, 1);
          c1[0] = c0[0] + (PETAL_DEEP[0] - c0[0]) * k2;
          c1[1] = c0[1] + (PETAL_DEEP[1] - c0[1]) * k2;
          c1[2] = c0[2] + (PETAL_DEEP[2] - c0[2]) * k2;
          var vein = Math.pow(0.5 + 0.5 * Math.cos(u * 14 * (1 - 0.2 * s) + 0.5 * Math.sin(5 * s + wave)), 3);
          var k3 = 0.30 * vein * flame;
          c0[0] = c1[0] + (PETAL_DEEP[0] - c1[0]) * k3;
          c0[1] = c1[1] + (PETAL_DEEP[1] - c1[1]) * k3;
          c0[2] = c1[2] + (PETAL_DEEP[2] - c1[2]) * k3;
          var k4 = 0.35 * Math.exp(-Math.pow(u / 0.07, 2)) * smoothstep(0.95, 0.5, s) * smoothstep(0.1, 0.3, s);
          c1[0] = c0[0] + (PETAL_PALE[0] - c0[0]) * k4;
          c1[1] = c0[1] + (PETAL_PALE[1] - c0[1]) * k4;
          c1[2] = c0[2] + (PETAL_PALE[2] - c0[2]) * k4;
          var k5 = 0.85 * smoothstep(0.22, 0.02, s);
          c0[0] = c1[0] + (PETAL_BASE[0] - c1[0]) * k5;
          c0[1] = c1[1] + (PETAL_BASE[1] - c1[1]) * k5;
          c0[2] = c1[2] + (PETAL_BASE[2] - c1[2]) * k5;
          if (!outer) {
            var dk = 0.92 - 0.34 * smoothstep(0.35, 0.95, Math.abs(u)) * smoothstep(0.98, 0.70, s);
            c0[0] *= dk; c0[1] *= dk; c0[2] *= dk;
          }
          color[o] = c0[0]; color[o+1] = c0[1]; color[o+2] = c0[2];
        }
      }
      /* dew */
      for (var d = 0; d < (outer ? DEW_PER_PETAL : 0); d++) {
        var sPick = rng.uniform(0.25, 0.85), uPick = rng.uniform(-0.7, 0.7), drop = rng.uniform(0.026, 0.040);
        for (i = 0; i < S; i++) {
          var ds2 = (sArr[i] - sPick) * TULIP_HEIGHT;
          for (j = 0; j < U; j++) {
            var du2 = (uArr[j] - uPick) * 0.42;
            var o2 = (i * U + j) * 3;
            var shade = 1.0 - 0.30 * Math.exp(-(Math.pow(ds2 + 0.9 * drop, 2) + du2 * du2) / (drop * drop));
            color[o2] *= shade; color[o2+1] *= shade; color[o2+2] *= shade;
            var glint = 0.92 * Math.exp(-(ds2 * ds2 + du2 * du2) / Math.pow(0.75 * drop, 2));
            color[o2] += (255 - color[o2]) * glint;
            color[o2+1] += (255 - color[o2+1]) * glint;
            color[o2+2] += (255 - color[o2+2]) * glint;
          }
        }
      }
      this._add(tip, gClosed, sheetNormals(gClosed, S, U), color, TULIP_M,
                gOpen, sheetNormals(gOpen, S, U));
    }
    /* stamens */
    for (var q = 0; q < 7; q++) {
      var ang = TAU * q / 6, rad = q === 6 ? 0 : 0.13;
      var ox = Math.cos(ang) * rad, oz = Math.sin(ang) * rad;
      var tallS = q === 6 ? 0.46 : 0.50;
      var line = new Float32Array(9), lx2, ly2, lz2;
      for (var L = 0; L < 3; L++) {
        var fx = L === 0 ? ox * 0.4 : (L === 1 ? ox : ox * 1.15);
        var fy = L === 0 ? 0 : (L === 1 ? tallS * 0.5 : tallS);
        var fz = L === 0 ? oz * 0.4 : (L === 1 ? oz : oz * 1.15);
        lx2 = fx * size; ly2 = fy * size; lz2 = fz * size;
        line[L*3]   = lx2*frame[0] + ly2*frame[3] + lz2*frame[6];
        line[L*3+1] = lx2*frame[1] + ly2*frame[4] + lz2*frame[7];
        line[L*3+2] = lx2*frame[2] + ly2*frame[5] + lz2*frame[8];
      }
      var radii = q === 6 ? [0.05, 0.05, 0.07] : [0.014, 0.018, 0.036];
      var tb = tube(line, radii, sp);
      var tcol = new Float32Array(tb.count * 3);
      for (i = 0; i < tb.count; i++) {
        var along = tb.count > 1 ? i / (tb.count - 1) : 0;
        var src = (q !== 6 && along > 0.45) ? ANTHER_COLOR : PISTIL_COLOR;
        tcol[i*3] = src[0]; tcol[i*3+1] = src[1]; tcol[i*3+2] = src[2];
      }
      this._add(tip, tb.pos, tb.nrm, tcol, STEM_M);
    }
  };

  Bouquet.prototype._leaf = function (k) {
    var sp = this.spacing, rng = this.rng, i, j;
    var azimuth = TAU * k * 0.618;
    var reach = rng.uniform(0.7, 1.75);
    var x = reach * Math.sin(azimuth), z = reach * Math.cos(azimuth) * 0.8;
    var end = [x - KNOT[0], domeHeight(x, z) - rng.uniform(0.0, 0.55) - KNOT[1], z - KNOT[2]];
    this._item(LEAF_M, k / LEAF_COUNT, end);
    var path = resample(bezier([[0,0,0],[end[0]*0.2, end[1]*0.35, end[2]*0.2],
                                [end[0]*0.6, end[1]*0.75, end[2]*0.6], end], 60),
                        Math.max(3, Math.floor(5.0 / sp)));
    var N = path.length / 3, V = Math.max(3, Math.floor(SHEET * 0.55 / sp));
    var out = norm3([x, 0, z]);
    var jit = rng.uniform(-0.5, 0.5);
    var side = norm3([out[2] + jit * out[0], jit * out[1], -out[0] + jit * out[2]]); /* cross([0,1,0], out) + j*out */
    var grid = new Float32Array(N * V * 3), col = new Float32Array(N * V * 3);
    for (i = 0; i < N; i++) {
      var t = N > 1 ? i / (N - 1) : 0;
      var w = rng.uniform(0.17, 0.25) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 1.5)), 0.8);
      for (j = 0; j < V; j++) {
        var v = -1 + 2 * j / (V - 1);
        var o = (i * V + j) * 3;
        grid[o]   = path[i*3]   + side[0] * (w * v) + out[0] * 0.10 * v * v;
        grid[o+1] = path[i*3+1] + side[1] * (w * v) + out[1] * 0.10 * v * v;
        grid[o+2] = path[i*3+2] + side[2] * (w * v) + out[2] * 0.10 * v * v;
        var tone = clamp(0.20 + 0.60 * t - 0.30 * Math.exp(-Math.pow(v / 0.16, 2)) + 0.12 * Math.cos(v * 16), 0, 1);
        col[o]   = LEAF_DARK[0] + (LEAF_LIGHT[0] - LEAF_DARK[0]) * tone;
        col[o+1] = LEAF_DARK[1] + (LEAF_LIGHT[1] - LEAF_DARK[1]) * tone;
        col[o+2] = LEAF_DARK[2] + (LEAF_LIGHT[2] - LEAF_DARK[2]) * tone;
      }
    }
    this._add(grid, [0, 0, 0], sheetNormals(grid, N, V), col, LEAF_M);
  };

  Bouquet.prototype._spray = function (k) {
    var sp = this.spacing, rng = this.rng, i, j;
    var azimuth = TAU * k * 0.618, reach = 1.85 * Math.sqrt((k + 0.5) / SPRAY_COUNT);
    var x = reach * Math.sin(azimuth), z = reach * Math.cos(azimuth) * (Math.cos(azimuth) > 0 ? 0.55 : 0.85);
    if (z > 0) x *= 0.82;
    var lift = z < -0.3 ? 0.75 + 0.35 * rng.random() : 0.30 * rng.random() + 0.42;
    var end = [x, domeHeight(x, z) + lift, z];
    this._item(BLOSSOM_M, k / SPRAY_COUNT, [end[0] - KNOT[0], end[1] - KNOT[1], end[2] - KNOT[2]]);
    var path = this._stem(end, 0.014, TWIG_COLOR, STEM_M);
    var base = BLOSSOM_COLORS[rng.integers(BLOSSOM_COLORS.length)];
    var NB = Math.max(COARSE ? 11 : 30, Math.floor(SHEET * 0.10 / (sp * sp)));
    var ball = new Float32Array(NB * 3);
    for (i = 0; i < NB; i++) { var nv = norm3(rng.normal3()); ball[i*3] = nv[0]; ball[i*3+1] = nv[1]; ball[i*3+2] = nv[2]; }
    var PN = path.length / 3;
    for (j = 0; j < BLOSSOMS_PER_SPRAY; j++) {
      var ri = Math.min(PN - 1, Math.floor(PN * rng.uniform(0.80, 0.99)));
      var root = [path[ri*3], path[ri*3+1], path[ri*3+2]];
      var dir = norm3([rng.normal3()[0], rng.normal3()[1] + 0.9, rng.normal3()[2]]);
      var len = rng.uniform(0.16, 0.44);
      var end2 = [root[0] + dir[0]*len, root[1] + dir[1]*len, root[2] + dir[2]*len];
      var TW = Math.max(4, Math.floor(0.5 / sp));
      var twig = new Float32Array(TW * 3);
      for (i = 0; i < TW; i++) {
        var t = TW > 1 ? i / (TW - 1) : 0;
        twig[i*3]   = root[0] + (end2[0]-root[0]) * t;
        twig[i*3+1] = root[1] + (end2[1]-root[1]) * t;
        twig[i*3+2] = root[2] + (end2[2]-root[2]) * t;
      }
      this._add(twig, [0,0,0], [0, 0.5, 0.8], [TWIG_COLOR[0]*0.9, TWIG_COLOR[1]*0.9, TWIG_COLOR[2]*0.9], STEM_M);
      var sz = rng.uniform(0.032, 0.054), sh = rng.uniform(0.85, 1.05);
      var bp = new Float32Array(NB * 3);
      for (i = 0; i < NB; i++) {
        bp[i*3] = ball[i*3]*sz; bp[i*3+1] = ball[i*3+1]*sz; bp[i*3+2] = ball[i*3+2]*sz;
      }
      this._add(end2, bp, ball, [base[0]*sh, base[1]*sh, base[2]*sh], BLOSSOM_M);
    }
  };

  Bouquet.prototype.flatten = function () {
    var total = 0, i, p, j;
    for (i = 0; i < this.parts.length; i++) total += this.parts[i].material.length;
    var F = function (n) { return new Float32Array(n); };
    this.offset = F(total*3); this.local = F(total*3); this.opening = F(total*3);
    this.nrm = F(total*3); this.nrmOpen = F(total*3); this.color = F(total*3);
    this.material = new Uint8Array(total); this.item = new Int32Array(total);
    this.arrive = F(total);
    var at = 0;
    for (i = 0; i < this.parts.length; i++) {
      p = this.parts[i];
      var n = p.material.length;
      this.offset.set(p.offset.subarray(0, n*3), at*3);
      this.local.set(p.local.subarray(0, n*3), at*3);
      this.opening.set(p.opening.subarray(0, n*3), at*3);
      this.nrm.set(p.nrm.subarray(0, n*3), at*3);
      this.nrmOpen.set(p.nrm_open.subarray(0, n*3), at*3);
      this.color.set(p.color.subarray(0, n*3), at*3);
      this.material.set(p.material, at);
      this.item.set(p.item, at);
      this.arrive.set(p.arrive.subarray(0, n), at);
      at += n;
    }
    this.count = total;
    this.kind = Int32Array.from(this.kinds);
    this.delay = Float32Array.from(this.delays);
    this.heading = new Float32Array(this.headings.length * 3);
    for (i = 0; i < this.headings.length; i++) {
      this.heading[i*3] = this.headings[i][0];
      this.heading[i*3+1] = this.headings[i][1];
      this.heading[i*3+2] = this.headings[i][2];
    }
    this.parts = null;
    /* per-point bend, and per-item phase */
    this.base = F(total * 3);
    for (i = 0; i < total; i++) {
      this.base[i*3] = this.offset[i*3] + this.local[i*3];
      this.base[i*3+1] = this.offset[i*3+1] + this.local[i*3+1];
      this.base[i*3+2] = this.offset[i*3+2] + this.local[i*3+2];
    }
    this.bend = F(total);
    for (i = 0; i < total; i++) {
      var mat = this.material[i];
      if (mat === TULIP_M || mat === STEM_M || mat === LEAF_M || mat === BLOSSOM_M) {
        var b = clamp(this.offset[i*3+1] / 4.0, 0, 1.3);
        this.bend[i] = b * b;
      }
    }
    var items = this.kinds.length;
    this.phase = F(items);
    for (i = 0; i < items; i++) this.phase[i] = this.rng.uniform(0, TAU);
    /* item start offsets, for fast per-item lookups */
    this.itemStart = new Int32Array(items + 1);
    var it = 0;
    for (i = 0; i < total; i++) { if (this.item[i] !== it) { for (j = it + 1; j <= this.item[i]; j++) this.itemStart[j] = i; it = this.item[i]; } }
    for (j = it + 1; j <= items; j++) this.itemStart[j] = total;
    this.tulipItems = [];
    for (i = 0; i < items; i++) if (this.kinds[i] === TULIP_M) this.tulipItems.push(i);
  };

  /* per-item growth / bloom / sway / flight, exactly as the original */
  Bouquet.prototype.state = function (t, phase, out) {
    var items = this.kinds.length, i, hd = this.heading;
    for (i = 0; i < items; i++) {
      var k = this.kinds[i];
      var span = k === PAPER_M ? PAPER_TIMES : (k === RIBBON_M ? RIBBON_TIMES : (k === BLOSSOM_M ? SPRAY_TIMES : TULIP_TIMES));
      var begin = span[0], end = span[1];
      var plant = (k === TULIP_M || k === LEAF_M || k === BLOSSOM_M);
      var length = (plant ? ENTRY_FLIGHT : 1.0) * (end - begin);
      begin += this.delays[i] * (end - begin - length);
      var grow = clamp((t - begin) / length, 0, 1);
      var glide = plant ? Math.pow(1 - grow, 2.4) : 0;
      var dip = plant ? ENTRY_DIP * Math.pow(Math.sin(Math.PI * clamp((grow - 0.62) / 0.38, 0, 1)), 2) : 0;
      var reach = ENTRY_DISTANCE * glide - dip;
      var e0 = hd[i*3] * reach, e1 = hd[i*3+1] * reach, e2 = hd[i*3+2] * reach;
      e0 += 0.16 * glide * Math.sin(5.0 * grow + this.phase[i]);
      grow = plant ? (grow > 0 ? 1 : 0) : (k === PAPER_M ? smoothstep(0, 1, grow) : grow);
      var late = BLOOM_TIMES[0] + 0.35 * this.delays[i] * (BLOOM_TIMES[1] - BLOOM_TIMES[0]);
      var bloom = smoothstep(0, 1, (t - late) / (0.65 * (BLOOM_TIMES[1] - BLOOM_TIMES[0])));
      bloom *= 1.0 - BREATH * (0.5 - 0.5 * Math.cos(phase + this.phase[i] * 0.3));
      var sw = SWAY * (1.0 - glide);
      out.grow[i] = grow;
      out.bloom[i] = bloom;
      out.sway[i*3] = Math.sin(2 * phase + this.phase[i]) * sw;
      out.sway[i*3+1] = 0;
      out.sway[i*3+2] = Math.cos(phase + this.phase[i]) * sw;
      out.entry[i*3] = e0; out.entry[i*3+1] = e1; out.entry[i*3+2] = e2;
    }
  };

  Bouquet.prototype.positions = function (t, phase, chosen, st, out) {
    var n = chosen.length, m = 0, i, id, it;
    var off = this.offset, base = this.base, op = this.opening, ben = this.bend, mat = this.material;
    var pos = out.pos, ids = out.ids, fresh = out.fresh, openedOut = out.opened;
    var KX = KNOT[0], KY = KNOT[1], KZ = KNOT[2];
    for (i = 0; i < n; i++) {
      id = chosen[i];
      it = this.item[id];
      var gr = st.grow[it], op0 = st.bloom[it];
      if (t < 1 && !(gr > 0 && this.arrive[id] <= 1.25 * gr)) continue;
      var paper = mat[id] === PAPER_M;
      var rise = 1, riseX = 1, riseZ = 1;
      if (t < 1) {
        if (paper) { var spread = 0.30 + 0.70 * gr; riseX = spread; riseZ = spread; }
        else { riseX = 1; riseZ = 1; }
        rise = 1;
      }
      var sx = st.sway[it*3], sy = st.sway[it*3+1], sz = st.sway[it*3+2];
      var b = ben[id];
      var o3 = id * 3, p3 = m * 3;
      var px = KX + base[o3] + op[o3] * op0 + sx * b;
      var py = KY + base[o3+1] + op[o3+1] * op0 + sy * b;
      var pz = KZ + base[o3+2] + op[o3+2] * op0 + sz * b;
      if (t < 1) {
        px += off[o3] * (riseX - 1);
        py += off[o3+1] * (rise - 1);
        pz += off[o3+2] * (riseZ - 1);
      }
      if (t < 1) {
        px += st.entry[it*3]; py += st.entry[it*3+1]; pz += st.entry[it*3+2];
      }
      pos[p3] = px; pos[p3+1] = py; pos[p3+2] = pz;
      ids[m] = id;
      openedOut[m] = op0;
      if (t < 1) {
        var edge = Math.exp(-(1.25 * gr - this.arrive[id]) / 0.07) * smoothstep(1.0, 0.8, gr);
        var inner = 0.75 * op0 * (1 - op0) * (mat[id] === TULIP_M ? 1 : 0);
        fresh[m] = GROW_GLOW * (paper ? edge : inner * smoothstep(1.0, 0.85, t));
      } else {
        fresh[m] = 0;
      }
      m++;
    }
    out.count = m;
    var sum = 0, cnt = 0;
    for (i = 0; i < this.tulipItems.length; i++) { sum += st.bloom[this.tulipItems[i]]; cnt++; }
    out.bloomMean = cnt ? sum / cnt : 0;
  };

  /* ============================================================
     The petals: a vortex that settles into a slow fall
     ============================================================ */
  function Petals() {
    var rng = makeRng(10), i, j;
    var ROWS = 13, COLS = 10;
    this.shape = new Float32Array(ROWS * COLS * 3);
    this.normal = new Float32Array(ROWS * COLS * 3);
    var grid = new Float32Array(ROWS * COLS * 3);
    for (i = 0; i < ROWS; i++) {
      var s = i / (ROWS - 1), width = 0.40 * Math.pow(Math.sin(Math.PI * (0.10 + 0.82 * s)), 0.7);
      for (j = 0; j < COLS; j++) {
        var u = -1 + 2 * j / (COLS - 1), o = (i * COLS + j) * 3;
        grid[o] = width * u;
        grid[o+1] = 0.16 * u * u + 0.22 * Math.pow(s - 0.5, 2);
        grid[o+2] = s - 0.5;
      }
    }
    var nrm = sheetNormals(grid, ROWS, COLS);
    this.shape.set(grid); this.normal.set(nrm);
    this.colors = new Float32Array(PETAL_COUNT * ROWS * COLS * 3);
    this.size = new Float32Array(PETAL_COUNT);
    this.axis = new Float32Array(PETAL_COUNT * 3);
    this.angle = new Float32Array(PETAL_COUNT);
    this.drift = new Float32Array(PETAL_COUNT);
    this.spin = new Int32Array(PETAL_COUNT);
    this.launch = new Float32Array(PETAL_COUNT);
    this.around = new Float32Array(PETAL_COUNT);
    this.spread = new Float32Array(PETAL_COUNT);
    this.start = new Float32Array(PETAL_COUNT);
    this.home = new Float32Array(PETAL_COUNT);
    this.depth = new Float32Array(PETAL_COUNT);
    var perm = rng.permute(PETAL_COUNT);
    for (i = 0; i < PETAL_COUNT; i++) {
      this.size[i] = rng.uniform(PETAL_SIZE_MIN, PETAL_SIZE_MAX);
      var ax = norm3(rng.normal3());
      this.axis[i*3] = ax[0]; this.axis[i*3+1] = ax[1]; this.axis[i*3+2] = ax[2];
      this.angle[i] = rng.uniform(0, TAU);
      this.drift[i] = rng.uniform(0, TAU);
      this.spin[i] = 2 + rng.integers(3);
      this.launch[i] = (perm[i] / (PETAL_COUNT - 1)) * (1 - VORTEX_FLIGHT);
      this.around[i] = TAU * (i % VORTEX_ARMS) / VORTEX_ARMS + (rng.random() - 0.5) * 0.32;
      this.spread[i] = rng.uniform(0.92, 1.14);
      this.start[i] = (i * 0.618) % 1.0;
      var side = i % 2 === 0 ? 1 : -1;
      this.home[i] = side * Math.pow(rng.uniform(0.2, 1.0), 0.6) * VIEW_WIDTH * 0.52;
      this.depth[i] = i % 4 === 0 ? 2.7 : -3.2;
      var tone = rng.uniform(0.82, 1.05);
      for (j = 0; j < ROWS * COLS; j++) {
        var s2 = ((j / COLS) | 0) / (ROWS - 1), u2 = -1 + 2 * (j % COLS) / (COLS - 1);
        var k1 = smoothstep(0.0, 0.35, s2);
        var c = [PETAL_BASE[0] + (PETAL_PINK[0] - PETAL_BASE[0]) * k1,
                 PETAL_BASE[1] + (PETAL_PINK[1] - PETAL_BASE[1]) * k1,
                 PETAL_BASE[2] + (PETAL_PINK[2] - PETAL_BASE[2]) * k1];
        var k2 = 0.7 * u2 * u2;
        var o2 = (i * ROWS * COLS + j) * 3;
        this.colors[o2]   = (c[0] + (PETAL_PALE[0] - c[0]) * k2) * tone;
        this.colors[o2+1] = (c[1] + (PETAL_PALE[1] - c[1]) * k2) * tone;
        this.colors[o2+2] = (c[2] + (PETAL_PALE[2] - c[2]) * k2) * tone;
      }
    }
    this.n = ROWS * COLS;
  }

  Petals.prototype.points = function (t, phase, out) {
    var count = t < 1 ? PETAL_COUNT : FALLING_PETALS, i, j;
    var tilt = CAMERA_TILT * Math.PI / 180;
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    var m = 0;
    var pos = out.pos, nrm = out.nrm, ids = out.ids;
    for (i = 0; i < count; i++) {
      var fall = (this.start[i] + phase / TAU) % 1.0;
      var x = this.home[i] + 0.40 * Math.sin(phase + this.drift[i]) + 0.14 * Math.sin(3 * phase + this.drift[i]);
      var px = x, py = 5.7 - 11.6 * fall, pz = this.depth[i];
      var size = this.size[i] * smoothstep(0.0, 0.03, fall) * smoothstep(1.0, 0.97, fall);
      var angle = this.angle[i] + this.spin[i] * phase;
      if (t < 1) {
        var p = clamp((t - this.launch[i]) / VORTEX_FLIGHT, 0, 1);
        var orbit = this.around[i] + TAU * VORTEX_TURNS * Math.pow(p, 0.85);
        var radius = this.spread[i] * (1.30 + 2.30 * Math.pow(p, 0.75));
        var height = -5.4 + 11.6 * Math.pow(p, 1.15), toward = radius * Math.cos(orbit);
        var sx = radius * Math.sin(orbit);
        var sy = height * ct - toward * st;
        var sz = height * st + toward * ct;
        var settle = smoothstep(0.50, 1.0, t) * (i < FALLING_PETALS ? 1 : 0);
        px = sx + (px - sx) * settle;
        py = sy + (py - sy) * settle;
        pz = sz + (pz - sz) * settle;
        var s2 = size * settle + this.size[i] * smoothstep(0.0, 0.08, p) * smoothstep(1.0, 0.94, p) * (1 - settle);
        size = s2 * (i < FALLING_PETALS ? smoothstep(0.15, 0.9, Math.abs(2 * settle - 1)) : 1);
        angle = angle + 5.0 * p;
      }
      size = size * (1.0 - smoothstep(0.2, -0.5, px) * smoothstep(-4.0, -4.7, py));
      if (!(size > 0.01)) continue;
      var ca = Math.cos(angle), sa = Math.sin(angle);
      var ax = this.axis[i*3], ay = this.axis[i*3+1], az = this.axis[i*3+2];
      /* rotation matrix from axis-angle */
      var m00 = ca + ax*ax*(1-ca),      m01 = ax*ay*(1-ca) - az*sa, m02 = ax*az*(1-ca) + ay*sa;
      var m10 = ay*ax*(1-ca) + az*sa,   m11 = ca + ay*ay*(1-ca),     m12 = ay*az*(1-ca) - ax*sa;
      var m20 = az*ax*(1-ca) - ay*sa,   m21 = az*ay*(1-ca) + ax*sa,  m22 = ca + az*az*(1-ca);
      var base = i * this.n;
      for (j = 0; j < this.n; j++) {
        var o = (base + j) * 3;
        var vx = this.shape[o] * size, vy = this.shape[o+1] * size, vz = this.shape[o+2] * size;
        var oo = m * 3;
        pos[oo]   = vx*m00 + vy*m01 + vz*m02 + px;
        pos[oo+1] = vx*m10 + vy*m11 + vz*m12 + py;
        pos[oo+2] = vx*m20 + vy*m21 + vz*m22 + pz;
        var nx = this.normal[o], ny = this.normal[o+1], nz = this.normal[o+2];
        nrm[oo]   = nx*m00 + ny*m01 + nz*m02;
        nrm[oo+1] = nx*m10 + ny*m11 + nz*m12;
        nrm[oo+2] = nx*m20 + ny*m21 + nz*m22;
        ids[m] = base + j;
        m++;
      }
    }
    out.count = m;
  };

  var SHINE = [0, 0.10, 0.08, 0.12, 0.05, 0.08, 0.40, 0.10];
  var AMBIENT = [0, 0.50, 0.42, 0.36, 0.66, 0.42, 0.50, 0.60];

  /* ============================================================
     Scene: project, z-buffer per cell, shade, composite
     ============================================================ */
  function Scene(width, height, cellW, cellH) {
    this.cellW = cellW; this.cellH = cellH;
    this.W_ = width;
    this.cols = Math.ceil(width / cellW);
    this.rows = Math.ceil(height / cellH);
    this.cx = width / 2; this.cy = height / 2;
    /* the frame shows ~8 world units top to bottom: the whole bouquet,
       framed like the reference clip on a taller-than-wide canvas */
    this.viewH = 10.4;
    this.centerY = 0.35;
    this.focal = height * CAMERA_DISTANCE / this.viewH;
    this.viewW = this.W_ * this.viewH / height;
    this.bouquet = new Bouquet(1.08 * cellW / this.focal * CAMERA_DISTANCE);
    this.petals = new Petals();
    this.fixed = this.bouquet.count;
    this.total = this.cols * this.rows;
    var maxPts = this.fixed + PETAL_COUNT * this.petals.n;

    this.st = {
      grow: new Float32Array(this.bouquet.kinds.length),
      bloom: new Float32Array(this.bouquet.kinds.length),
      sway: new Float32Array(this.bouquet.kinds.length * 3),
      entry: new Float32Array(this.bouquet.kinds.length * 3)
    };
    this.bo = {
      pos: new Float32Array(this.fixed * 3), ids: new Int32Array(this.fixed),
      fresh: new Float32Array(this.fixed), opened: new Float32Array(this.fixed), count: 0, bloomMean: 0
    };
    this.po = {
      pos: new Float32Array(maxPts * 3), nrm: new Float32Array(maxPts * 3),
      ids: new Int32Array(maxPts), count: 0
    };
    this.cell = new Int32Array(maxPts);
    this.depth = new Float32Array(maxPts);
    this.front = new Int32Array(maxPts);
    this.near = new Float32Array(this.total);
    this.colorAcc = new Float32Array(this.total * 3);
    this.countAcc = new Int32Array(this.total);
    this.material = new Int32Array(this.total);
    this.color = new Float32Array(this.total * 3);
    this.shadeBuf = new Float32Array(maxPts * 3);
    this.allIds = new Int32Array(this.fixed);
    for (var i = 0; i < this.fixed; i++) this.allIds[i] = i;
  }

  Scene.prototype.view = function (phase) {
    var yaw = (TURN_ANGLE * Math.PI / 180) * Math.sin(phase), tilt = CAMERA_TILT * Math.PI / 180;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(tilt), sx = Math.sin(tilt);
    /* pitch @ yaw, then transposed */
    var m = [
      1, 0, 0,
      0, cx, -sx,
      0, sx, cx
    ];
    var y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
    var r = new Float32Array(9);
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 3; j++) {
        var v = m[i*3]*y[j] + m[i*3+1]*y[3+j] + m[i*3+2]*y[6+j];
        r[j*3+i] = v;   /* transpose */
      }
    }
    return r;
  };

  Scene.prototype.render = function (phase, t) {
    var B = this.bouquet, P = this.petals, cols = this.cols, rows = this.rows, total = this.total;
    var cellW = this.cellW, cellH = this.cellH, focal = this.focal, cx = this.cx, cy = this.cy;
    var invW = 1 / cellW, invH = 1 / cellH;
    var i, o;

    B.state(t, phase, this.st);
    B.positions(t, phase, this.allIds, this.st, this.bo);
    var solid = this.bo.count;
    P.points(t, phase, this.po);
    var looseCount = this.po.count;

    var turn = this.view(phase);
    var near = this.near, cellA = this.cell, depthA = this.depth;
    for (i = 0; i < total; i++) near[i] = Infinity;

    /* project bouquet points */
    var bp = this.bo.pos, dp = this.depth, cl = this.cell;
    for (i = 0; i < solid; i++) {
      var x = bp[i*3], y = bp[i*3+1], z = bp[i*3+2];
      var wx = x*turn[0] + y*turn[3] + z*turn[6];
      var wy = x*turn[1] + y*turn[4] + z*turn[7];
      var wz = x*turn[2] + y*turn[5] + z*turn[8];
      var depth = CAMERA_DISTANCE - wz;
      var scale = focal / depth;
      var sx = cx + scale * wx, sy = cy - scale * (wy - CENTER_HEIGHT);
      var cf = sx * invW, rf = sy * invH;
      var col = cf < 0 ? -1 : (cf | 0), row = rf < 0 ? -1 : (rf | 0);
      if (col < 0 || col >= cols || row < 0 || row >= rows) { cl[i] = -1; continue; }
      var c = row * cols + col;
      cl[i] = c; dp[i] = depth;
      if (depth < near[c]) near[c] = depth;
    }
    /* project petal points */
    var pp = this.po.pos;
    for (i = 0; i < looseCount; i++) {
      var k = solid + i;
      var x2 = pp[i*3], y2 = pp[i*3+1], z2 = pp[i*3+2];
      var wx2 = x2*turn[0] + y2*turn[3] + z2*turn[6];
      var wy2 = x2*turn[1] + y2*turn[4] + z2*turn[7];
      var wz2 = x2*turn[2] + y2*turn[5] + z2*turn[8];
      var d2 = CAMERA_DISTANCE - wz2;
      var sc2 = focal / d2;
      var sx2 = cx + sc2 * wx2, sy2 = cy - sc2 * (wy2 - CENTER_HEIGHT);
      var cf2 = sx2 * invW, rf2 = sy2 * invH;
      var col2 = cf2 < 0 ? -1 : (cf2 | 0), row2 = rf2 < 0 ? -1 : (rf2 | 0);
      if (col2 < 0 || col2 >= cols || row2 < 0 || row2 >= rows) { cl[k] = -1; continue; }
      var c2 = row2 * cols + col2;
      cl[k] = c2; dp[k] = d2;
      if (d2 < near[c2]) near[c2] = d2;
    }

    /* keep only the front-most points in each cell */
    var front = this.front, fc = 0;
    var mat0 = this.material, bm0 = B.material, bn0 = this.bo.ids;
    for (i = 0; i < total; i++) mat0[i] = -1;
    for (i = 0; i < solid + looseCount; i++) {
      var ci = cl[i];
      if (ci < 0) continue;
      if (dp[i] <= near[ci] + 0.045) {
        front[fc++] = i;
        if (dp[i] === near[ci] && mat0[ci] < 0) mat0[ci] = i < solid ? bm0[bn0[i]] : PETAL_M;
      }
    }

    /* shade the survivors */
    var acc = this.colorAcc, cnt = this.countAcc;
    for (i = 0; i < total; i++) { acc[i*3] = 0; acc[i*3+1] = 0; acc[i*3+2] = 0; cnt[i] = 0; }
    var mat = this.material;
    var bn = B.nrm, bno = B.nrmOpen, bc = B.color, bm = B.material, fr = this.bo.fresh, op = this.bo.opened;
    var pn = this.po.nrm, pid = this.po.ids, pcol = P.colors;
    var sunSweep = SUN_DRIFT * Math.sin(phase);
    /* shade a sample of the front points: the cells were already marked by the
       filter pass above, and a cell averages ten points, so every other one
       keeps the colour while halving the per-point lighting work */
    for (var f = 0; f < fc; f++) {
      var p = front[f];
      var cidx0 = cl[p];
      var nx, ny, nz, r, g, b, material, fresh;
      if (p < solid) {
        var o3 = p * 3, bid = this.bo.ids[p], opv = op[p];
        nx = bn[o3] + (bno[o3] - bn[o3]) * opv;
        ny = bn[o3+1] + (bno[o3+1] - bn[o3+1]) * opv;
        nz = bn[o3+2] + (bno[o3+2] - bn[o3+2]) * opv;
        /* rotate normal */
        var rx = nx*turn[0] + ny*turn[3] + nz*turn[6];
        var ry = nx*turn[1] + ny*turn[4] + nz*turn[7];
        var rz = nx*turn[2] + ny*turn[5] + nz*turn[8];
        nx = rx; ny = ry; nz = rz;
        material = bm[bid];
        fresh = fr[p];
        r = bc[o3]; g = bc[o3+1]; b = bc[o3+2];
        var pxw = bp[o3], pyw = bp[o3+1], pzw = bp[o3+2];
      } else {
        var pi = p - solid, pid2 = pid[pi];
        nx = pn[pi*3]; ny = pn[pi*3+1]; nz = pn[pi*3+2];
        var r2 = nx*turn[0] + ny*turn[3] + nz*turn[6];
        var r3 = nx*turn[1] + ny*turn[4] + nz*turn[7];
        var r4 = nx*turn[2] + ny*turn[5] + nz*turn[8];
        nx = r2; ny = r3; nz = r4;
        material = PETAL_M;
        fresh = 0.14 * (1 - smoothstep(0.6, 1.0, t));
        r = pcol[pid2*3]; g = pcol[pid2*3+1]; b = pcol[pid2*3+2];
        var pxw = pp[pi*3], pyw = pp[pi*3+1], pzw = pp[pi*3+2];
      }
      /* world position for the shading's sun sweep */
      var wx3 = pxw*turn[0] + pyw*turn[3] + pzw*turn[6];
      var wy3 = pxw*turn[1] + pyw*turn[4] + pzw*turn[7];
      var wz3 = pxw*turn[2] + pyw*turn[5] + pzw*turn[8];

      var vx = -wx3, vy = -wy3, vz = CAMERA_DISTANCE - wz3;
      var vl = Math.sqrt(vx*vx + vy*vy + vz*vz) || 1;
      vx /= vl; vy /= vl; vz /= vl;
      var facing = nx*vx + ny*vy + nz*vz;
      if (facing < 0) { nx = -nx; ny = -ny; nz = -nz; }
      var ndl = nx*KEY_LIGHT[0] + ny*KEY_LIGHT[1] + nz*KEY_LIGHT[2];
      var diffuse = Math.max((ndl + 0.30) / 1.30, 0);
      var hx2 = KEY_LIGHT[0] + vx, hy2 = KEY_LIGHT[1] + vy, hz2 = KEY_LIGHT[2] + vz;
      var hl = Math.sqrt(hx2*hx2 + hy2*hy2 + hz2*hz2) || 1;
      var mirror = Math.max((nx*hx2 + ny*hy2 + nz*hz2) / hl, 0);
      var shine = SHINE[material];
      var ambient = AMBIENT[material];
      var across = wx3 * 0.80 + wy3 * 0.60 - wz3 * 0.25 + sunSweep;
      var sun = smoothstep(-0.35, 0.35, fastSin(across * 1.55 + 0.9) + 0.45);
      var through = Math.max(-ndl, 0) * ((material === TULIP_M || material === PETAL_M || material === LEAF_M) ? 1 : 0);
      var lightv = (ambient + (1.12 - ambient) * diffuse + TRANSLUCENCY * through) * (1 - SUN_SHADOW * (1 - sun));
      var sr = SHADE_COLOR[0] + (SUN_COLOR[0] - SHADE_COLOR[0]) * sun;
      var sg = SHADE_COLOR[1] + (SUN_COLOR[1] - SHADE_COLOR[1]) * sun;
      var sb = SHADE_COLOR[2] + (SUN_COLOR[2] - SHADE_COLOR[2]) * sun;
      var lr = lightv * sr / 255, lg = lightv * sg / 255, lb = lightv * sb / 255;
      var m2 = mirror * mirror, m4 = m2 * m2;
      var sh = 255 * shine * sun * (m4 * m4 * m4 * m4 * m4);
      var oo = p * 3;
      this.shadeBuf[oo]   = r * lr + sh + GLOW_COLOR[0] * fresh;
      this.shadeBuf[oo+1] = g * lg + sh + GLOW_COLOR[1] * fresh;
      this.shadeBuf[oo+2] = b * lb + sh + GLOW_COLOR[2] * fresh;

      var cidx = cidx0;
      acc[cidx*3] += this.shadeBuf[oo];
      acc[cidx*3+1] += this.shadeBuf[oo+1];
      acc[cidx*3+2] += this.shadeBuf[oo+2];
      cnt[cidx]++;
    }
    for (i = 0; i < total; i++) {
      var n2 = cnt[i] || 1;
      this.color[i*3] = acc[i*3] / n2;
      this.color[i*3+1] = acc[i*3+1] / n2;
      this.color[i*3+2] = acc[i*3+2] / n2;
    }

    /* contact shadow + outline */
    var soft = this.contact(near, mat, rows, cols);
    var fade = 0.55 + 0.45 * smoothstep(0.0, 0.7, t);
    for (i = 0; i < total; i++) {
      var m3 = soft[i] * BRIGHTNESS * fade;
      var rr2 = this.color[i*3] * m3, gg = this.color[i*3+1] * m3, bb = this.color[i*3+2] * m3;
      var mx = Math.max(rr2, gg, bb, 255);
      var norm = 255 / mx;
      this.color[i*3] = clamp(rr2 * norm, 0, 255);
      this.color[i*3+1] = clamp(gg * norm, 0, 255);
      this.color[i*3+2] = clamp(bb * norm, 0, 255);
    }
    this.bloom = this.bo.bloomMean;
    return this.color;
  };

  Scene.prototype.contact = function (near, mat, rows, cols) {
    var total = rows * cols, i, r, c;
    if (!this._soft || this._soft.length !== total) {
      this._soft = new Float32Array(total);
      this._filled = new Float32Array(total);
      this._tmp = new Float32Array(total);
    }
    var filled = this._filled, soft = this._soft, tmp = this._tmp;
    for (i = 0; i < total; i++) {
      var isLoose = mat[i] === PETAL_M;
      filled[i] = (isFinite(near[i]) && !isLoose) ? near[i] : 99;
    }
    /* depth, clamped */
    var depth = tmp;
    for (i = 0; i < total; i++) depth[i] = Math.min(filled[i], CAMERA_DISTANCE + 3);
    var radius = Math.max(2, Math.round((COARSE ? 0.11 : 0.16) / this.viewW * cols));
    var around = this._blur(this._blur(depth, rows, cols, radius, 1), rows, cols,
                            Math.max(1, Math.round(radius * this.cellW / this.cellH)), 0);
    var closest = this._closest(filled, rows, cols);
    for (i = 0; i < total; i++) {
      var s = 1.0 - OCCLUSION * smoothstep(0.02, 0.85, depth[i] - around[i]);
      var outline = 1.0 - OUTLINE * smoothstep(0.06, 0.35, filled[i] - closest[i]);
      soft[i] = (mat[i] === PETAL_M) ? 1.0 : s * outline;
    }
    return soft;
  };

  Scene.prototype._closest = function (filled, rows, cols) {
    var out = this._closestBuf && this._closestBuf.length === rows * cols ? this._closestBuf : (this._closestBuf = new Float32Array(rows * cols));
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var m = 99, v;
        if (r > 0) { v = filled[(r-1)*cols + c]; if (v < m) m = v; }
        if (r < rows - 1) { v = filled[(r+1)*cols + c]; if (v < m) m = v; }
        if (c > 0) { v = filled[r*cols + c - 1]; if (v < m) m = v; }
        if (c < cols - 1) { v = filled[r*cols + c + 1]; if (v < m) m = v; }
        out[r*cols + c] = m;
      }
    }
    return out;
  };

  Scene.prototype._blur = function (field, rows, cols, radius, axis) {
    var span = 2 * radius + 1, r, c, k, sum;
    if (!this._blurBuf || this._blurBuf.length !== rows * cols) this._blurBuf = new Float32Array(rows * cols);
    var out = this._blurBuf;
    if (axis === 1) {
      for (r = 0; r < rows; r++) {
        for (c = 0; c < cols; c++) {
          sum = 0;
          for (k = -radius; k <= radius; k++) sum += field[r*cols + clamp(c + k, 0, cols - 1)];
          out[r*cols + c] = sum / span;
        }
      }
    } else {
      for (c = 0; c < cols; c++) {
        for (r = 0; r < rows; r++) {
          sum = 0;
          for (k = -radius; k <= radius; k++) sum += field[clamp(r + k, 0, rows - 1)*cols + c];
          out[r*cols + c] = sum / span;
        }
      }
    }
    return out;
  };

  /* ============================================================
     Painter: glyph atlas, character choice, light rays, dust, HUD
     ============================================================ */
  function Painter(canvas, width, height, scale, colsTarget) {
    this.scale = scale;
    this.cssW = width; this.cssH = height;
    this.W = Math.round(width * scale);
    this.H = Math.round(height * scale);
    canvas.width = this.W; canvas.height = this.H;
    this.ctx = canvas.getContext("2d");
    this.ctx.direction = "ltr";
    this.ctx.textAlign = "left";
    this.k = this.W / 1080;

    this.cellW = Math.max(4, Math.round(this.W / (colsTarget || 155)));
    var fontSize = Math.max(6, Math.round(this.cellW / 0.6));
    this.cellH = Math.max(5, Math.round(fontSize * LINE_HEIGHT));
    this.font = "700 " + fontSize + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    var mctx = document.createElement("canvas").getContext("2d");
    mctx.font = this.font;
    this.advance = mctx.measureText("0").width;

    this.scene = new Scene(this.W, this.H, this.cellW, this.cellH);
    this.gw = this.scene.cols * this.cellW;
    this.gh = this.scene.rows * this.cellH;

    this.glyphCanvas = document.createElement("canvas");
    this.glyphCanvas.width = this.gw; this.glyphCanvas.height = this.gh;
    this.gctx = this.glyphCanvas.getContext("2d");
    this.glyphImg = this.gctx.createImageData(this.gw, this.gh);

    this._buildAtlas(fontSize);
    this.dust = [];
    var rng = makeRng(11);
    for (var i = 0; i < DUST_COUNT; i++) {
      this.dust.push({ x: rng.random(), y: rng.random(), off: rng.random(), glow: rng.random(), speed: 1 + rng.integers(2) });
    }
    this.charBuf = new Uint8Array(this.scene.total);
    /* per-cell light memory: smoothed luminance and the brightness step it
       currently sits on, so a cell only changes glyph when it really moves */
    this.lightBuf = new Float32Array(this.scene.total);
    this.levelBuf = new Int8Array(this.scene.total);
  }

  Painter.prototype._buildAtlas = function (fontSize) {
    var chars = {}, list = [], i, j, g;
    for (i = 0; i < TOKENS.length; i++) {
      for (j = 0; j < TOKENS[i].length; j++) {
        var str = TOKENS[i][j];
        for (var c = 0; c < str.length; c++) if (!(str[c] in chars)) { chars[str[c]] = list.length; list.push(str[c]); }
      }
    }
    this.chars = list;
    this.charIndex = chars;
    this.blank = chars[" "];
    var cw = Math.ceil(this.cellW), ch = Math.ceil(this.cellH);
    this.masks = [];
    var cv = document.createElement("canvas");
    cv.width = cw; cv.height = ch;
    var cx = cv.getContext("2d");
    for (i = 0; i < list.length; i++) {
      cx.clearRect(0, 0, cw, ch);
      cx.font = this.font;
      cx.fillStyle = "#fff";
      cx.textBaseline = "middle";
      cx.fillText(list[i], 0, ch / 2);
      var d = cx.getImageData(0, 0, cw, ch).data;
      var mask = new Uint8Array(cw * ch);
      for (j = 0; j < cw * ch; j++) {
        var ink = d[j*4+3] / 255;
        mask[j] = Math.round(255 * (CELL_FILL + (1 - CELL_FILL) * ink));
      }
      this.masks.push(mask);
    }
    /* token -> character index table */
    this.tokenChars = [];
    this.tokenLens = [];
    for (i = 0; i < TOKENS.length; i++) {
      for (j = 0; j < 3; j++) {
        var s2 = TOKENS[i][j], arr = new Uint8Array(s2.length);
        for (var k = 0; k < s2.length; k++) arr[k] = chars[s2[k]];
        this.tokenChars.push(arr);
        this.tokenLens.push(s2.length);
      }
    }
    this.atlasW = cw; this.atlasH = ch;
  };

  Painter.prototype._buildRays = function () {
    var RX = 108, RY = 192, i, j;
    this.rayW = RX; this.rayH = RY;
    this.rayAngle = new Float32Array(RX * RY);
    this.rayFade = new Float32Array(RX * RY);
    this.rayHalo = new Float32Array(RX * RY);
    this.rayGrain = new Float32Array(RX * RY);
    var rng = makeRng(12);
    for (i = 0; i < RX; i++) {
      var x = i / (RX - 1);
      for (j = 0; j < RY; j++) {
        var y = (j / (RY - 1)) * (this.H / this.W);
        var dx = x + 0.25, dy = y + 0.20;
        var o = i * RY + j;
        this.rayAngle[o] = Math.atan2(dy, dx);
        this.rayFade[o] = smoothstep(2.0, 0.25, Math.hypot(dx, dy));
        this.rayHalo[o] = Math.exp(-((x - 0.5) * (x - 0.5) / 0.16 + (y - 0.72) * (y - 0.72) / 0.30));
        this.rayGrain[o] = rng.random();
      }
    }
    this.rayCanvas = document.createElement("canvas");
    this.rayCanvas.width = RX; this.rayCanvas.height = RY;
    this.rayCtx = this.rayCanvas.getContext("2d");
    this.rayImg = this.rayCtx.createImageData(RX, RY);
  };

  Painter.prototype.draw = function (seconds) {
    var phase = TAU * (seconds - INTRO_SECONDS) / LOOP_SECONDS;
    var t = INTRO_SECONDS > 0 ? seconds / INTRO_SECONDS : 1;
    var tt = Math.min(t, 1);
    var T0 = performance.now();
    var color = this.scene.render(phase, tt);
    var T1 = performance.now();
    var total = this.scene.total, cols = this.scene.cols, rows = this.scene.rows;
    var mat = this.scene.material, chars = this.charBuf, i;

    /* character per cell: smoothed luminance, then a hysteretic step, so a
       cell that is barely changing keeps the glyph it already had */
    var lights = this.lightBuf, levels = this.levelBuf;
    for (i = 0; i < total; i++) {
      var r = color[i*3], g = color[i*3+1], b = color[i*3+2];
      var raw = r * 0.30 + g * 0.59 + b * 0.11;
      var light = lights[i] ? lights[i] * 0.62 + raw * 0.38 : raw;
      lights[i] = light;
      if (light < 6) { chars[i] = this.blank; levels[i] = 0; continue; }
      var lv = levels[i];
      if (lv === 2) { if (light < 110) lv = 1; }
      else if (lv === 1) { if (light > 126) lv = 2; else if (light < 44) lv = 0; }
      else { if (light > 60) lv = 1; }
      levels[i] = lv;
      var m = mat[i] < 0 ? 0 : mat[i];
      var token = m * 3 + lv;
      var row = (i / cols) | 0, col = i % cols;
      var arr = this.tokenChars[token], len = this.tokenLens[token];
      chars[i] = arr[(col + 5 * row) % len];
    }

    var T2 = performance.now();
    /* glyph layer: mask * cell colour */
    var img = this.glyphImg, data = img.data, cw = this.atlasW, ch = this.atlasH;
    data.fill(0);
    var masks = this.masks, gw = this.gw;
    for (i = 0; i < total; i++) {
      var ci = chars[i];
      if (ci === this.blank) continue;
      var cr = color[i*3], cg = color[i*3+1], cb = color[i*3+2];
      if (cr + cg + cb < 3) continue;
      var row2 = (i / cols) | 0, col2 = i % cols;
      var ox = col2 * this.cellW, oy = row2 * this.cellH;
      var mask = masks[ci];
      for (var y = 0; y < ch; y++) {
        var dst = ((oy + y) * gw + ox) * 4;
        var src = y * cw;
        for (var x = 0; x < cw; x++) {
          data[dst]     = cr;
          data[dst + 1] = cg;
          data[dst + 2] = cb;
          data[dst + 3] = mask[src + x];
          dst += 4;
        }
      }
    }
    this.gctx.putImageData(img, 0, 0);
    var T3 = performance.now();

    var ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(this.glyphCanvas, 0, 0);
    var T4 = performance.now();
    this._drawDust(phase, tt, mat);
    this.prof = [T1-T0, T2-T1, T3-T2, performance.now()-T4];
  };

  Painter.prototype._drawRays = function (phase, t) {
    var img = this.rayImg, d = img.data, n = this.rayW * this.rayH, i;
    var glowAmt = RAY_LIGHT * smoothstep(0.15, 0.95, t);
    var s1 = Math.sin(phase), s2 = Math.sin(phase + 1.0);
    for (i = 0; i < n; i++) {
      var shafts = 0.5 + 0.28 * Math.sin(this.rayAngle[i] * 23 + 0.9 * s1) +
                   0.22 * Math.sin(this.rayAngle[i] * 41 - 1.3 * s2);
      var beams = Math.pow(clamp(shafts, 0, 1), 2) * this.rayFade[i];
      var glow = glowAmt * (0.75 * beams + 0.55 * this.rayHalo[i]);
      var gr = this.rayGrain[i];
      d[i*4]   = clamp(Math.max(glow * RAY_COLOR[0], BACKGROUND[0]) + gr, 0, 255);
      d[i*4+1] = clamp(Math.max(glow * RAY_COLOR[1], BACKGROUND[1]) + gr, 0, 255);
      d[i*4+2] = clamp(Math.max(glow * RAY_COLOR[2], BACKGROUND[2]) + gr, 0, 255);
      d[i*4+3] = 255;
    }
    this.rayCtx.putImageData(img, 0, 0);
    var ctx = this.ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.rayCanvas, 0, 0, this.rayW, this.rayH, 0, 0, this.W, this.H);
  };

  Painter.prototype._drawDust = function (phase, t, mat) {
    var ctx = this.ctx, cols = this.scene.cols, rows = this.scene.rows;
    ctx.direction = "ltr"; ctx.textAlign = "left";
    var glyphs = [".", "+", "*"];
    ctx.font = "700 " + Math.max(8, Math.round(DUST_SIZE * this.k * 0.45)) + "px ui-monospace, Menlo, monospace";
    ctx.textBaseline = "middle";
    for (var i = 0; i < this.dust.length; i++) {
      var p = this.dust[i];
      var at = (p.y - p.speed * (phase / TAU)) % 1.0;
      if (at < 0) at += 1;
      var px = (p.x + 0.02 * Math.sin(phase + TAU * p.off)) * this.W;
      var py = at * this.H;
      var row = Math.floor(py / this.cellH), col = Math.floor(px / this.cellW);
      if (row < 0 || row >= rows || col < 0 || col >= cols) continue;
      if (mat[row * cols + col] >= 0) continue;
      var shine = Math.pow(0.5 + 0.5 * Math.sin(3 * phase + TAU * p.glow), 2) * Math.sin(Math.PI * at);
      ctx.fillStyle = "rgba(255,206,130," + (0.85 * shine * smoothstep(0.3, 1.0, t)).toFixed(3) + ")";
      ctx.fillText(glyphs[Math.floor(p.glow * 3) % 3], px, py);
    }
  };

  /* ============================================================
     Wire it to the page
     ============================================================ */
  var CSS = [
    ".bouquet{position:relative;display:block;margin:clamp(.6rem,2vh,1.3rem) auto 0;width:max-content;max-width:100%;}",
    ".bouquet::before{content:\"\";position:absolute;inset:-8% -12% 22%;pointer-events:none;z-index:0;",
    "background:radial-gradient(46% 40% at 32% 20%,rgba(255,214,140,.14),transparent 66%),",
    "radial-gradient(58% 48% at 64% 62%,rgba(206,30,86,.10),transparent 72%);filter:blur(16px);}",
    ".bouquet-stage{position:relative;z-index:1;display:block;line-height:0;border-radius:2px;overflow:hidden;",
    "contain:paint layout style;transform:translateZ(0);}",
    ".bouquet-stage canvas{display:block;width:100%;height:auto;transform:translateZ(0);",
    "}",
    ".hero.has-bouquet .hero-name{font-size:clamp(4.4rem,14vw,7.6rem);}",
    ".hero.has-bouquet{padding-top:clamp(2rem,5.5vh,3.4rem);padding-bottom:clamp(2.6rem,7vh,4rem);}",
    ".hero.has-bouquet .hero-line{margin-top:clamp(.8rem,2.2vh,1.3rem);}",
    ".hero.has-bouquet .hero-rule{margin-top:clamp(.9rem,2.6vh,1.5rem);}",
    "@media (max-width:619px){.hero.has-bouquet .hero-name{font-size:clamp(3.4rem,17vw,5rem);}",
    ".hero.has-bouquet .hero-real{margin-top:.1rem;}}"
  ].join("");
  var st = document.createElement("style");
  st.id = "bouquet-style";
  st.appendChild(document.createTextNode(CSS));
  document.head.appendChild(st);

  var stage = document.createElement("div");
  stage.className = "bouquet-stage";
  var canvas = document.createElement("canvas");
  stage.appendChild(canvas);
  HOST.appendChild(stage);

  var painter = null, running = false, visible = true, raf = 0, lastDraw = 0, clock = 0;
  /* the loop is paced: it aims for 30fps, stretches itself when a draw runs
     long, and stands down entirely while the page is scrolling or a swipe
     is in flight, so the rest of the page always has the main thread */
  var FPS_MAX = 12, FPS_MIN = 8;
  var interval = 1000 / FPS_MAX, paused = false, scrollTimer = 0;

  function sizeFor() {
    var parentW = HOST.parentElement ? HOST.parentElement.clientWidth : window.innerWidth;
    var vw = window.innerWidth, vh = window.innerHeight;
    var small = vw < 620;
    var w = small ? Math.min(vw * 0.55, 216) : Math.min(parentW * 0.68, 312);
    var h = Math.round(w / 0.90);
    var maxH = small ? vh * 0.32 : vh * 0.44;
    if (h > maxH) { h = Math.round(maxH); w = Math.round(h * 0.90); }
    return { w: Math.round(w), h: Math.round(h) };
  }

  function build() {
    var s = sizeFor();
    var small = window.innerWidth < 620;
    setDetail(small);
    stage.style.width = s.w + "px";
    stage.style.height = s.h + "px";
    /* the character grid is the render resolution: a phone gets a coarser
       one so a frame costs a fraction of the desktop frame */
    var renderScale = small ? Math.min(2.1, 440 / s.w) : Math.min(2.4, 600 / s.w);
    painter = new Painter(canvas, s.w, s.h, renderScale, small ? 110 : 155);
    HOST.style.width = s.w + "px";
    clock = REDUCE ? INTRO_SECONDS + LOOP_SECONDS * 0.35 : 0;
    lastDraw = 0;
    FPS_MAX = small ? 12 : 30;
    FPS_MIN = small ? 8 : 20;
    interval = 1000 / FPS_MAX;
    if (REDUCE) painter.draw(clock);
  }

  function frame(now) {
    if (!running) return;
    raf = window.requestAnimationFrame(frame);
    if (paused || !painter) { lastDraw = 0; return; }
    if (!lastDraw) lastDraw = now;
    if (now - lastDraw < interval) return;      /* skip this vsync */
    var dt = Math.min(200, now - lastDraw) / 1000;
    lastDraw = now;
    clock += dt;
    var t0 = performance.now();
    painter.draw(clock);
    var cost = performance.now() - t0;
    /* keep the draw inside about half the frame, or slow the loop down */
    if (cost > interval * 0.55) interval = Math.min(1000 / FPS_MIN, interval + 3);
    else if (cost < interval * 0.28) interval = Math.max(1000 / FPS_MAX, interval - 1.5);
  }

  function start() {
    if (running || REDUCE) return;
    running = true; lastDraw = 0;
    raf = window.requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
  }
  function sync() {
    if (visible && !document.hidden) start(); else stop();
  }

  /* anything that moves the page wins the frame over the bouquet */
  function hold() {
    paused = true;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { paused = false; lastDraw = 0; }, 160);
  }
  window.addEventListener("scroll", hold, { passive: true });
  window.addEventListener("touchmove", hold, { passive: true });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      sync();
    }, { threshold: 0.01 }).observe(HOST);
  }
  document.addEventListener("visibilitychange", sync);

  var rt = 0;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () { build(); sync(); }, 260);
  });

  var hero = HOST.closest ? HOST.closest(".hero") : null;
  if (hero) hero.classList.add("has-bouquet");

  build();
  sync();

  window.__bouquet = {
    Painter: Painter, build: build,
    pause: function () { paused = true; },
    resume: function () { paused = false; lastDraw = 0; },
    get p() { return painter; }
  };
})();
