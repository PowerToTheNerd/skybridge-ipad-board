// Run: node tests/papers.test.js
// Every drawn paper needs a colour the ink can be matched against, ink that reads on it, and a plain stand-in for the
// PC. Its lines must sit on the board: moving the page by one repeat gives the same picture at any zoom.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync(require.resolve("../papers.js"), "utf8"), context);
const { PAPERS, get, paint } = context.window.SkybridgePapers;

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
for (const [key, paper] of Object.entries(PAPERS)) {
  assert.match(paper.paper, /^#[0-9a-f]{6}$/, key);
  assert.ok(contrast(paper.paper, paper.ink) > 5.5, `${key}: ink reads on it`);
  assert.ok(["night", "black", "slate", "chalk", "white", "cream"].includes(paper.near[0]), key);
  assert.ok(["none", "dots", "square", "lined"].includes(paper.near[1]), key);
}
assert.equal(get("night"), null);
assert.equal(get("toString"), null);
assert.equal(paint({}, "custom", {}), false);

// A stand-in canvas that writes down what is drawn.
function draws(key, view) {
  const log = [];
  const round = (list) => list.map((v) => (typeof v === "number" ? Math.round(v) : v)).join(",");
  const c = new Proxy({}, { get: (_, name) => (...args) => log.push(`${String(name)}(${round(args)})`), set: () => true });
  assert.equal(paint(c, key, { width: 800, height: 600, line: 1, size: 24, ...view }), true);
  return log.join(" ");
}
const repeat = { blueprint: [90, 90], engineer: [90, 90], isometric: [0, 24], study: [0, 24 * 1.2 * 26], music: [0, 132], story: [366, 300], notebook: [0, 30] };
for (const [key, [dx, dy]] of Object.entries(repeat)) {
  for (const k of [0.25, 1, 4]) {
    if (key === "isometric" && k < 1) continue; // thinned out, so it repeats further apart
    assert.ok(draws(key, { k, x: 10.13, y: 20.27 }) === draws(key, { k, x: 10.13 + dx, y: 20.27 + dy }), `${key} at ${k}`);
  }
}
// Far from the start, and far out, the work stays small.
for (const key of Object.keys(PAPERS).filter((name) => PAPERS[name].kind === "work")) {
  assert.ok(draws(key, { k: 0.25, x: 90000, y: -70000, width: 2388, height: 1668, line: 2, size: 12 }).length < 900000, key);
}
console.log("papers: ok");
