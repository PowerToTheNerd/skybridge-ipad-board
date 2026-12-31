/* Papers with more on them than one colour and a plain grid.
 *
 * Work papers (blueprint, isometric, staves...) are drawn as lines on the board's own coordinates, so they move and
 * zoom with the writing and stay sharp at any zoom. Scenes (night sky, leaves...) fill the page and stay still behind
 * the writing. The screen, the exported picture and the swatches all use paint(), so they always agree.
 */
(() => {
  "use strict";

  const LIGHT = { ink: "#2a2d2b", marks: ["#2b6f55", "#94690f", "#b23a30"], grain: 0.4 };
  const DARK = { ink: "#e3ece6", marks: ["#a9d9c2", "#d8d89a", "#e38f8f"], grain: 0.32 };

  // paper: the colour ink is matched against. grid: its line colour. near: the closest of the plain papers and
  // patterns, for places that only know those (the PC's My board, older Lumen versions).
  const PAPERS = {
    notebook: { label: "Notebook", kind: "work", paper: "#fffaf0", grid: "rgba(65, 125, 182, 0.32)", near: ["white", "lined"] },
    blueprint: { label: "Blueprint", kind: "work", dark: true, paper: "#123e72", grid: "rgba(152, 218, 255, 0.32)", ink: "#f5fcff", near: ["slate", "square"] },
    engineer: { label: "Engineering", kind: "work", paper: "#e3ebd4", grid: "rgba(70, 130, 80, 0.36)", near: ["white", "square"] },
    isometric: { label: "Isometric", kind: "work", dark: true, paper: "#1b2230", grid: "rgba(170, 200, 245, 0.42)", near: ["slate", "dots"] },
    study: { label: "Study notes", kind: "work", paper: "#f6f1e6", grid: "rgba(70, 115, 170, 0.24)", near: ["cream", "lined"] },
    polar: { label: "Polar", kind: "work", dark: true, paper: "#15181c", grid: "rgba(255, 255, 255, 0.22)", near: ["black", "none"] },
    music: { label: "Music", kind: "work", paper: "#efe7d5", grid: "rgba(60, 50, 35, 0.42)", near: ["cream", "none"] },
    story: { label: "Storyboard", kind: "work", paper: "#e9e5dc", grid: "rgba(50, 50, 55, 0.4)", near: ["white", "none"] },
    nightsky: { label: "Night sky", kind: "scene", dark: true, paper: "#2a2960", near: ["slate", "none"] },
    aurora: { label: "Aurora", kind: "scene", dark: true, paper: "#0a1a25", near: ["black", "none"] },
    contour: { label: "Contour map", kind: "scene", dark: true, paper: "#142c24", near: ["chalk", "none"] },
    sea: { label: "Deep sea", kind: "scene", dark: true, paper: "#166276", near: ["slate", "none"] },
    watercolor: { label: "Watercolour", kind: "scene", paper: "#f7f2e8", near: ["white", "none"] },
    leaves: { label: "Leaves", kind: "scene", paper: "#f3eee1", near: ["white", "none"] },
    kraft: { label: "Kraft", kind: "scene", paper: "#c9a77c", ink: "#2b2118", near: ["cream", "none"] },
    hills: { label: "Misty hills", kind: "scene", paper: "#f0dcd2", near: ["cream", "none"] },
  };
  for (const paper of Object.values(PAPERS)) {
    const base = paper.dark ? DARK : LIGHT;
    paper.ink ||= base.ink;
    paper.marks = base.marks;
    paper.grain = base.grain;
    paper.grid ||= paper.dark ? "rgba(255, 255, 255, 0.2)" : "rgba(60, 55, 45, 0.26)";
  }
  const get = (key) => (Object.hasOwn(PAPERS, key) ? PAPERS[key] : null);

  // ---- Work papers: lines on the board ----------------------------------------------------------------------
  // v: { width, height (pixels of the picture), k (pixels per board unit), x, y (board point at its top left),
  //      size (the spacing setting, 24 is normal), line (pixels of a one-point line) }
  const first = (from, step, at = 0) => Math.ceil((from - at) / step) * step + at;
  // Small squares fade out before they turn to mush when the board is zoomed far out.
  const faded = (gap, line) => Math.max(0, Math.min(1, (gap / line - 3.5) / 5));

  function across(c, v, step, at, colour, thick = 1, skip = null) {
    c.fillStyle = colour;
    const w = Math.max(1, Math.round(v.line * thick));
    for (let y = first(v.y - step, step, at); (y - v.y) * v.k < v.height + w; y += step) {
      if (skip?.(y)) continue;
      c.fillRect(0, Math.round((y - v.y) * v.k - w / 2), v.width, w);
    }
  }
  function down(c, v, step, at, colour, thick = 1) {
    c.fillStyle = colour;
    const w = Math.max(1, Math.round(v.line * thick));
    for (let x = first(v.x - step, step, at); (x - v.x) * v.k < v.width + w; x += step) {
      c.fillRect(Math.round((x - v.x) * v.k - w / 2), 0, w, v.height);
    }
  }
  function upright(c, v, x, colour, thick) {
    const w = Math.max(1, Math.round(v.line * thick));
    c.fillStyle = colour;
    c.fillRect(Math.round((x - v.x) * v.k - w / 2), 0, w, v.height);
  }
  function graph(c, v, step, minor, major) {
    const fade = faded(step * v.k, v.line);
    if (fade) {
      c.globalAlpha = fade;
      down(c, v, step, 0, minor, 0.8);
      across(c, v, step, 0, minor, 0.8);
      c.globalAlpha = 1;
    }
    down(c, v, step * 5, 0, major, 1);
    across(c, v, step * 5, 0, major, 1);
  }

  const WORK = {
    notebook(c, v) {
      const line = v.size * 1.25;
      across(c, v, line, 0, PAPERS.notebook.grid);
      upright(c, v, 120, "rgba(206, 84, 84, 0.5)", 1.3);
    },
    blueprint: (c, v) => graph(c, v, v.size * 0.75, "rgba(152, 218, 255, 0.17)", "rgba(170, 224, 255, 0.4)"),
    engineer: (c, v) => graph(c, v, v.size * 0.75, "rgba(70, 130, 80, 0.17)", "rgba(70, 130, 80, 0.42)"),
    isometric(c, v) {
      // Every other column sits half a step lower, which makes the corners of equal triangles.
      const s = v.size, h = s * Math.sqrt(3) / 2;
      let each = 1; // far out, every other dot, so the page doesn't turn grey
      while (s * each * v.k / v.line < 11) each *= 2;
      const r = Math.max(0.6, 1.4 * v.line * Math.min(2, Math.max(1, Math.sqrt(v.k / v.line))));
      c.fillStyle = PAPERS.isometric.grid;
      c.beginPath();
      for (let i = Math.floor(v.x / h) - 1; (i * h - v.x) * v.k < v.width + r; i += 1) {
        if (i % each) continue;
        const px = (i * h - v.x) * v.k;
        for (let y = first(v.y - s, s * each, (i / each) & 1 ? s * each / 2 : 0); (y - v.y) * v.k < v.height + r; y += s * each) {
          const py = (y - v.y) * v.k;
          c.moveTo(px + r, py);
          c.arc(px, py, r, 0, Math.PI * 2);
        }
      }
      c.fill();
    },
    study(c, v) {
      // Each sheet: a title strip, questions on the left, notes on the right and a summary at the foot.
      const line = v.size * 1.2, sheet = line * 26, rule = "rgba(190, 70, 60, 0.5)";
      const row = (y) => Math.round((((y % sheet) + sheet) % sheet) / line) % 26;
      across(c, v, line, 0, PAPERS.study.grid, 1, (y) => row(y) < 4 || row(y) > 20);
      const w = Math.max(1, Math.round(v.line * 1.3));
      const at = (y) => Math.round((y - v.y) * v.k - w / 2);
      for (let top = Math.floor(v.y / sheet) * sheet; (top - v.y) * v.k < v.height; top += sheet) {
        c.fillStyle = rule;
        c.fillRect(0, at(top + line * 3), v.width, w);
        c.fillRect(0, at(top + line * 21), v.width, w);
        const x = Math.round((line * 10 - v.x) * v.k - w / 2);
        c.fillRect(x, at(top + line * 3), w, at(top + line * 21) - at(top + line * 3));
        c.fillStyle = "rgba(60, 55, 45, 0.16)"; // where the next sheet starts
        c.fillRect(0, at(top), v.width, w);
      }
    },
    polar(c, v) {
      const step = v.size * 1.5, cx = (576 - v.x) * v.k, cy = (384 - v.y) * v.k;
      const dx = Math.max(0, -cx, cx - v.width), dy = Math.max(0, -cy, cy - v.height);
      const near = Math.hypot(dx, dy), far = Math.hypot(Math.max(cx, v.width - cx), Math.max(cy, v.height - cy));
      const gap = step * v.k, fade = faded(gap, v.line);
      c.lineWidth = Math.max(1, v.line);
      for (let i = Math.max(1, Math.floor(near / gap)); i * gap <= far; i += 1) {
        const strong = i % 4 === 0;
        if (!strong && !fade) continue;
        c.globalAlpha = strong ? 1 : fade;
        c.strokeStyle = strong ? "rgba(255, 255, 255, 0.25)" : "rgba(255, 255, 255, 0.11)";
        c.beginPath();
        c.arc(cx, cy, i * gap, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = 1;
      for (let a = 0; a < 24; a += 1) {
        const t = a * Math.PI / 12, axis = a % 6 === 0, from = axis ? 0 : gap;
        c.strokeStyle = axis ? "rgba(255, 255, 255, 0.34)" : a % 2 ? "rgba(255, 255, 255, 0.09)" : "rgba(255, 255, 255, 0.14)";
        c.beginPath();
        c.moveTo(cx + from * Math.cos(t), cy + from * Math.sin(t));
        c.lineTo(cx + far * Math.cos(t), cy + far * Math.sin(t));
        c.stroke();
      }
    },
    music(c, v) {
      const gap = v.size * 0.5, every = v.size * 5.5;
      c.globalAlpha = Math.max(0.3, faded(gap * v.k, v.line)); // far out a stave is a light band, not a dark one
      for (let i = 0; i < 5; i += 1) across(c, v, every, v.size * 3 + i * gap, PAPERS.music.grid, 1);
      c.globalAlpha = 1;
    },
    story(c, v) {
      const f = v.size / 24, w = 330, h = 196, sx = 366, sy = 300;
      c.lineWidth = Math.max(1, v.line * 1.3);
      const bx = (n) => (n * f - v.x) * v.k, by = (n) => (n * f - v.y) * v.k, u = f * v.k;
      for (let j = Math.floor(v.y / (sy * f)) - 1; by(j * sy + 60) < v.height; j += 1) {
        for (let i = Math.floor(v.x / (sx * f)) - 1; bx(i * sx + 90) < v.width; i += 1) {
          const x = bx(i * sx + 90), y = by(j * sy + 60);
          if (x + w * u < 0 || y + 260 * u < 0) continue;
          c.beginPath();
          c.roundRect(x, y, w * u, h * u, 10 * u);
          c.fillStyle = "rgba(255, 255, 255, 0.55)";
          c.fill();
          c.strokeStyle = PAPERS.story.grid;
          c.stroke();
          c.fillStyle = "rgba(50, 50, 55, 0.2)";
          for (const n of [230, 258]) c.fillRect(x + 3 * u, Math.round(y + n * u), (w - 6) * u, Math.max(1, Math.round(v.line)));
        }
      }
    },
  };

  // ---- Scenes: a still picture that fills the page ----------------------------------------------------------
  const random = (seed) => () => (((seed = (seed * 16807) % 2147483647) - 1) / 2147483646);
  function noise(seed) {
    const r = random(seed), grid = Array.from({ length: 4096 }, r);
    const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const at = (x, y) => grid[(x & 63) + (y & 63) * 64];
    return (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), w = ease(y - j);
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
    };
  }
  const canvasOf = (width, height) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
  const linear = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, b]) => g.addColorStop(a, b)); return g; };
  const radial = (c, x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([a, b]) => g.addColorStop(a, b)); return g; };
  const flood = (c, w, h, style) => { c.fillStyle = style; c.fillRect(0, 0, w, h); };
  const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };

  // A soft field worked out point by point on a small canvas and smoothed up to size: at(x, y) -> [r, g, b, alpha 0-255].
  // The dither keeps slow fades from showing steps.
  function field(c, w, h, step, at) {
    const small = canvasOf(w / step, h / step), s = small.getContext("2d"), image = s.createImageData(small.width, small.height), r = random(5);
    for (let j = 0, n = 0; j < small.height; j += 1) {
      for (let i = 0; i < small.width; i += 1, n += 4) {
        const [red, green, blue, alpha] = at((i + 0.5) * w / small.width, (j + 0.5) * h / small.height);
        image.data[n] = red; image.data[n + 1] = green; image.data[n + 2] = blue;
        image.data[n + 3] = alpha + r();
      }
    }
    s.putImageData(image, 0, 0);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(small, 0, 0, w, h);
  }
  // Fine tooth at the screen's own resolution.
  function tooth(c, width, height, amount) {
    const tile = canvasOf(256, 256), t = tile.getContext("2d"), image = t.createImageData(256, 256), r = random(3);
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = image.data[i + 1] = image.data[i + 2] = r() < 0.5 ? 0 : 255;
      image.data[i + 3] = r() * amount;
    }
    t.putImageData(image, 0, 0);
    c.save();
    c.resetTransform();
    c.fillStyle = c.createPattern(tile, "repeat");
    c.fillRect(0, 0, width, height);
    c.restore();
  }

  // Each scene draws on w x h units, the short side being 480. px is how many pixels one unit gets.
  const SCENES = {
    nightsky(c, w, h) {
      flood(c, w, h, linear(c, 0, 0, 0, h, [[0, "#0b1030"], [0.55, "#141a45"], [1, "#2b2558"]]));
      const cloud = noise(9);
      field(c, w, h, 4, (x, y) => {
        const d = (x * 0.5 - y * 1.05 * (480 / h) * (w / 687) + 12) / 125;
        const v = Math.exp(-d * d) * (cloud(x / 64, y / 64) * 0.6 + cloud(x / 28 + 9, y / 28) * 0.4);
        return [180, 170, 255, v * 78];
      });
      const r = random(77);
      for (let i = 0; i < w * h / 1000; i += 1) {
        const x = r() * w, y = r() * h, z = r();
        c.fillStyle = `rgba(${z > 0.8 ? "255, 226, 190" : "222, 232, 255"}, ${0.16 + r() * 0.46})`;
        disc(c, x, y, 0.3 + z * z * 0.8);
        c.fill();
      }
      const groups = [
        [[[478, 46], [520, 66], [558, 52], [598, 80], [588, 126], [636, 138], [598, 80]], w - 687, 0],
        [[[40, 372], [78, 396], [66, 440], [116, 452], [138, 412], [78, 396]], 20, h - 480],
      ];
      for (const [stars, dx, dy] of groups) {
        c.strokeStyle = "rgba(190, 205, 255, 0.28)";
        c.lineWidth = 0.8;
        c.beginPath();
        stars.forEach(([x, y], i) => (i ? c.lineTo(x + dx, y + dy) : c.moveTo(x + dx, y + dy)));
        c.stroke();
        for (const [x, y] of stars.slice(0, -1)) {
          c.fillStyle = radial(c, x + dx, y + dy, 6, [[0, "rgba(255, 255, 255, 0.95)"], [0.2, "rgba(220, 230, 255, 0.55)"], [1, "rgba(200, 215, 255, 0)"]]);
          disc(c, x + dx, y + dy, 6);
          c.fill();
        }
      }
      return 7;
    },
    aurora(c, w, h) {
      flood(c, w, h, linear(c, 0, 0, 0, h, [[0, "#061724"], [0.6, "#0a1a25"], [1, "#0a141c"]]));
      const n = noise(5);
      // A curtain hangs from a waving foot: bright at the foot, fading upwards in uneven rays.
      const curtain = (foot, low, high, strength, seed) => field(c, w, h, 1.5, (x, y) => {
        const up = foot(x) - y;
        const ray = 0.4 + 0.6 * n(x / 13, seed) * (0.6 + 0.8 * n(x / 44, seed + 7));
        const tall = 130 + 100 * n(x / 60, seed + 3);
        if (up < -26 || up > tall) return [0, 0, 0, 0];
        const t = up / tall;
        const glow = up < 0 ? (1 + up / 26) ** 2 : (1 - t) ** 1.7;
        const mix = Math.min(1, Math.max(0, t * 1.8));
        return [low[0] + (high[0] - low[0]) * mix, low[1] + (high[1] - low[1]) * mix, low[2] + (high[2] - low[2]) * mix, 165 * glow * ray * strength];
      });
      c.save();
      c.globalCompositeOperation = "screen";
      curtain((x) => 128 + 26 * Math.sin(x / 120 + 0.4) + 9 * Math.sin(x / 47), [120, 100, 235], [190, 90, 220], 0.6, 3);
      curtain((x) => 162 + 30 * Math.sin(x / 150 + 2.1) + 8 * Math.sin(x / 52 + 1), [64, 232, 168], [90, 120, 235], 0.95, 11);
      c.restore();
      const r = random(31);
      for (let i = 0; i < w * h / 3000; i += 1) {
        c.fillStyle = `rgba(230, 245, 255, ${0.12 + r() * 0.35})`;
        disc(c, r() * w, r() * h, 0.35 + r() * 0.5);
        c.fill();
      }
      return 7;
    },
    contour(c, w, h) {
      flood(c, w, h, linear(c, 0, 0, 0, h, [[0, "#173229"], [1, "#10261f"]]));
      const n = noise(21), s = 3, cols = Math.ceil(w / s) + 1, rows = Math.ceil(h / s) + 1;
      // Turned, uneven layers, so the hills don't line up with the page.
      const land = (x, y) => {
        const a = x * 0.86 + y * 0.51, b = y * 0.86 - x * 0.51;
        return n(a / 135 + 13, b / 135 + 23) * 0.74 + n(b / 62 + 39, a / 62 + 29) * 0.26;
      };
      const g = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) g[j * cols + i] = land(i * s, j * s);
      c.lineCap = "round";
      for (let l = 0; l < 24; l += 1) {
        const v = 0.1 + l * 0.035;
        const strong = l % 5 === 0;
        c.strokeStyle = strong ? "rgba(160, 225, 190, 0.34)" : "rgba(160, 225, 190, 0.16)";
        c.lineWidth = strong ? 1.1 : 0.75;
        c.beginPath();
        for (let j = 0; j < rows - 1; j += 1) {
          for (let i = 0; i < cols - 1; i += 1) {
            const o = j * cols + i, a = g[o], b = g[o + 1], d = g[o + cols + 1], e = g[o + cols];
            const code = (a < v) + (b < v) + (d < v) + (e < v);
            if (code === 0 || code === 4) continue;
            const x = i * s, y = j * s, p = [];
            if ((a < v) !== (b < v)) p.push(x + s * (v - a) / (b - a), y);
            if ((b < v) !== (d < v)) p.push(x + s, y + s * (v - b) / (d - b));
            if ((e < v) !== (d < v)) p.push(x + s * (v - e) / (d - e), y + s);
            if ((a < v) !== (e < v)) p.push(x, y + s * (v - a) / (e - a));
            for (let q = 0; q + 3 < p.length; q += 4) { c.moveTo(p[q], p[q + 1]); c.lineTo(p[q + 2], p[q + 3]); }
          }
        }
        c.stroke();
      }
      return 6;
    },
    sea(c, w, h) {
      flood(c, w, h, linear(c, 0, 0, 0, h, [[0, "#1d7f8c"], [0.32, "#125a70"], [0.7, "#0b3650"], [1, "#08243a"]]));
      // Light through the surface: shafts spread out and fade with depth.
      const n = noise(15), ox = w * 0.36, oy = -260;
      c.save();
      c.globalCompositeOperation = "screen";
      field(c, w, h, 3, (x, y) => {
        const a = (x - ox) / (y - oy) * 9;
        const shaft = Math.max(0, n(a + 20, 1.5) * 0.65 + n(a * 2.3 + 40, 4.5) * 0.35 - 0.38) * 1.7;
        return [180, 250, 240, 92 * shaft * Math.max(0, 1 - y / (h * 0.82)) ** 1.3];
      });
      c.restore();
      const bubbles = [[w - 95, h - 76, 10], [w - 75, h - 112, 5.5], [w - 101, h - 142, 3.6], [w - 71, h - 150, 2.4], [60, h - 50, 7], [76, h - 82, 4], [56, h - 106, 2.8]];
      for (const [x, y, z] of bubbles) {
        c.fillStyle = radial(c, x, y, z, [[0, "rgba(200, 250, 255, 0.02)"], [0.7, "rgba(200, 250, 255, 0.06)"], [1, "rgba(200, 250, 255, 0.2)"]]);
        c.strokeStyle = "rgba(200, 250, 255, 0.34)";
        c.lineWidth = 0.8;
        disc(c, x, y, z);
        c.fill();
        c.stroke();
        c.strokeStyle = "rgba(255, 255, 255, 0.6)";
        c.lineCap = "round";
        c.beginPath();
        c.arc(x, y, z * 0.62, 3.5, 4.6);
        c.stroke();
      }
      return 6;
    },
    watercolor(c, w, h) {
      flood(c, w, h, "#f7f2e8");
      // Many thin washes with ragged edges: where they pile up the colour deepens, as it does with paint.
      const blob = (cx, cy, size, colour, seed) => {
        const n = noise(seed);
        for (let k = 0; k < 34; k += 1) {
          const s = 0.6 + 0.5 * k / 34;
          c.beginPath();
          for (let a = 0; a < 300; a += 1) {
            const t = a / 300 * Math.PI * 2, u = Math.cos(t), o = Math.sin(t);
            const d = size * s * (0.72 + 0.6 * n(9 + u * 1.5 + k * 0.05, 9 + o * 1.5) + 0.1 * n(30 + u * 7, 30 + o * 7 + k * 0.2) + 0.035 * n(40 + u * 20, 12 + o * 20 + k * 0.4));
            c.lineTo(cx + u * d * 1.25, cy + o * d);
          }
          c.closePath();
          c.fillStyle = `rgba(${colour}, 0.021)`;
          c.fill();
          if (k % 8 === 7) {
            c.strokeStyle = `rgba(${colour}, 0.08)`;
            c.lineWidth = 0.9;
            c.stroke();
          }
        }
      };
      blob(w + 3, 20, 170, "64, 140, 190", 4);
      blob(w - 167, -30, 130, "110, 120, 205", 8);
      blob(w + 33, 190, 95, "225, 120, 130", 12);
      blob(30, h, 120, "240, 150, 90", 17);
      blob(200, h + 40, 95, "225, 110, 130", 23);
      const r = random(6);
      for (let i = 0; i < 26; i += 1) {
        c.fillStyle = `rgba(80, 130, 190, ${0.08 + r() * 0.14})`;
        const x = w - 287 + r() * 270, y = 110 + r() * 90, z = 0.7 + r() * 2.2;
        c.beginPath();
        c.ellipse(x, y, z, z * (0.75 + r() * 0.25), r() * 3, 0, Math.PI * 2);
        c.fill();
      }
      return 12;
    },
    leaves(c, w, h) {
      flood(c, w, h, "#f3eee1");
      const leaf = (x, y, turn, l, b, colour, vein) => {
        c.save();
        c.translate(x, y);
        c.rotate(turn);
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(l * 0.3, -b, l * 0.75, -b * 0.8, l, 0);
        c.bezierCurveTo(l * 0.75, b * 0.8, l * 0.3, b, 0, 0);
        c.fill();
        c.clip(); // veins end at the leaf's edge
        c.strokeStyle = vein;
        c.lineWidth = 0.7;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(l * 0.96, 0);
        for (let i = 0; i < 6; i += 1) {
          const q = l * (0.1 + i * 0.14), e = b * 0.62 * Math.sin(Math.PI * Math.min(0.97, 0.22 + i * 0.13));
          for (const side of [-1, 1]) { c.moveTo(q, 0); c.quadraticCurveTo(q + l * 0.08, side * e * 0.45, q + l * 0.17, side * e); }
        }
        c.stroke();
        c.restore();
      };
      const sprig = (x, y, turn, length, bend, count, l, b, colour, vein) => {
        const joints = [];
        let t = turn;
        c.strokeStyle = vein;
        c.lineWidth = 1.3;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x, y);
        for (let i = 0; i <= 60; i += 1) {
          x += Math.cos(t) * length / 60;
          y += Math.sin(t) * length / 60;
          t += bend / 60;
          c.lineTo(x, y);
          if (i % Math.floor(60 / count) === 4) joints.push([x, y, t, 1 - i / 95]);
        }
        c.stroke();
        for (const [px, py, a, s] of joints) for (const side of [-0.85, 0.85]) leaf(px, py, a + side, l * s, b * s, colour, vein);
        leaf(x, y, t, l * 0.6, b * 0.6, colour, vein);
      };
      const green = ["rgba(94, 138, 106, 0.42)", "rgba(58, 98, 74, 0.42)"], rust = ["rgba(200, 140, 96, 0.42)", "rgba(150, 92, 58, 0.42)"];
      sprig(w + 19, -4, 2.45, 270, 0.55, 7, 56, 13, ...green);
      sprig(w - 101, -14, 2.1, 120, 0.7, 5, 34, 11, ...rust);
      sprig(-8, h + 12, -0.5, 220, -0.5, 7, 50, 14, ...green);
      sprig(166, h + 18, -0.9, 110, 0.5, 5, 30, 9, ...rust);
      return 11;
    },
    kraft(c, w, h) {
      flood(c, w, h, "#c9a77c");
      const n = noise(40), r = random(41);
      field(c, w, h, 5, (x, y) => {
        const v = n(x / 60, y / 60) * 0.65 + n(x / 24 + 20, y / 24 + 20) * 0.35 - 0.5;
        return v > 0 ? [255, 235, 200, v * 62] : [90, 55, 20, -v * 58];
      });
      c.lineCap = "round";
      for (let i = 0; i < w * h / 330; i += 1) {
        const x = r() * w, y = r() * h, a = r() * 6.3, l = 3 + r() * 11;
        c.strokeStyle = r() < 0.5 ? `rgba(95, 60, 25, ${0.07 + r() * 0.17})` : `rgba(255, 240, 210, ${0.09 + r() * 0.2})`;
        c.lineWidth = 0.35 + r() * 0.5;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 4 - 2, y + Math.sin(a) * l * 0.5 + r() * 4 - 2, x + Math.cos(a) * l, y + Math.sin(a) * l);
        c.stroke();
      }
      return 16;
    },
    hills(c, w, h) {
      flood(c, w, h, linear(c, 0, 0, 0, h, [[0, "#f5e6d8"], [0.45, "#f3dccf"], [1, "#e6cfd0"]]));
      const sx = w - 167, sy = h - 192;
      c.fillStyle = radial(c, sx, sy, 130, [[0, "rgba(255, 246, 225, 0.75)"], [1, "rgba(255, 238, 215, 0)"]]);
      disc(c, sx, sy, 130);
      c.fill();
      c.fillStyle = "rgba(255, 249, 234, 0.92)";
      disc(c, sx, sy, 30);
      c.fill();
      const ridges = [[150, 40, "196, 168, 188", 0.42, 3], [114, 46, "160, 140, 172", 0.45, 7], [76, 42, "120, 116, 152", 0.48, 11], [40, 32, "84, 92, 128", 0.5, 19]];
      for (const [up, tall, colour, alpha, seed] of ridges) {
        const n = noise(seed), base = h - up;
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w + 1; x += 1) c.lineTo(x, base - tall * (n(x / 95 + 4, 1.5) * 1.5 - 0.6) - 6 * n(x / 18 + 4, 5.5));
        c.lineTo(w + 1, h);
        c.fillStyle = linear(c, 0, base - tall, 0, base + 110, [[0, `rgba(${colour}, ${alpha})`], [1, `rgba(${colour}, ${alpha * 0.4})`]]);
        c.fill();
      }
      return 9;
    },
  };

  // The last scene drawn at each size is kept: the page asks again only when it changes shape.
  let kept = null;
  function scene(key, width, height) {
    if (kept?.key === key && kept.canvas.width === width && kept.canvas.height === height) return kept.canvas;
    const canvas = canvasOf(width, height), c = canvas.getContext("2d");
    const k = Math.min(width, height) / 480;
    c.scale(k, k);
    const amount = SCENES[key](c, width / k, height / k);
    tooth(c, width, height, amount);
    return canvas;
  }

  // Draws a whole paper, colour included, over a picture of v.width x v.height pixels.
  function paint(c, key, v) {
    const paper = get(key);
    if (!paper) return false;
    c.save();
    if (paper.kind === "scene") {
      const canvas = scene(key, Math.round(v.width), Math.round(v.height));
      if (v.keep) kept = { key, canvas };
      c.drawImage(canvas, 0, 0);
    } else {
      c.fillStyle = paper.paper;
      c.fillRect(0, 0, v.width, v.height);
      WORK[key](c, { size: 24, line: 1, x: 0, y: 0, ...v });
    }
    c.restore();
    return true;
  }
  const forget = () => { kept = null; };

  window.SkybridgePapers = { PAPERS, get, paint, forget };
})();
