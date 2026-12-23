// Run: node tests/eraser.test.js
// The stroke eraser: which whole strokes an eraser drag takes off.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ctx = { window: {}, console };
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve("../../experimental-html-ui/inkstroke.js"), "utf8"), ctx);
const Ink = ctx.window.SkybridgeInk;
const line = (id, a, b, more = {}) => ({ id, width: 3, color: "ink", points: [a, b], ...more });
const ids = (path, list, tap) => [...Ink.rubbed(path, 10, list, tap)].map((s) => s.id);
const run = (name, fn) => { fn(); console.log("ok -", name); };

const a = line("a", [0, 100], [400, 100]);
const b = line("b", [0, 200], [400, 200]);
run("touching a stroke anywhere takes the whole stroke, and only that one", () => {
  assert.deepEqual(ids([[399, 105]], [a, b]), ["a"]);
  assert.deepEqual(ids([[200, 150]], [a, b]), []);
});
run("a fast flick across a line can't skip it", () => assert.deepEqual(ids([[200, 20], [200, 300]], [a, b]), ["a", "b"]));
run("a dot is erased", () => assert.deepEqual(ids([[52, 52]], [line("dot", [50, 50], [50, 50])]), ["dot"]));
run("photos, pinned problems and old eraser strokes stay", () => {
  const list = [{ ...a, id: "p", img: "x" }, { ...a, id: "q", pin: true }, { ...a, id: "e", eraser: true }];
  assert.deepEqual(ids([[200, 100]], list), []);
});
run("typed text is erased from anywhere in its box", () => {
  const text = line("t", [100, 100], [300, 180], { text: "hello" });
  assert.deepEqual(ids([[280, 110]], [text]), ["t"]);
  assert.deepEqual(ids([[350, 110]], [text]), []);
});
run("ink an old area eraser rubbed away can't be hit, the rest can", () => {
  const wipe = line("w", [150, 100], [250, 100], { eraser: true, width: 40 });
  assert.deepEqual(ids([[200, 100]], [a, wipe]), []);
  assert.deepEqual(ids([[50, 100]], [a, wipe]), ["a"]);
  assert.deepEqual(ids([[200, 100]], [wipe, a]), ["a"], "written after the wipe");
});
run("a fill goes only when the eraser lands on it with no line under it", () => {
  const fill = { id: "f", area: true, width: 0, points: [[0, 0], [400, 0], [400, 400], [0, 400]] };
  assert.deepEqual(ids([[200, 300]], [fill, a], true), ["f"]);
  assert.deepEqual(ids([[200, 100]], [fill, a], true), ["a"]);
  assert.deepEqual(ids([[200, 300]], [fill, a], false), []);
});
