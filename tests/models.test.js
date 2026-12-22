// Run: node tests/models.test.js
// A retired model name must not stop the iPad reading pages: a model Google still lists takes over.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function load(working, catalogue, failStatus = 404) {
  const store = new Map([["skybridge.geminiKey", "test-key"]]);
  const asked = [];
  let lists = 0;
  const reply = (status, body) => ({ ok: status === 200, status, headers: { get: () => null }, json: async () => body });
  const fetch = async (url) => {
    const model = /models\/([^:?]+):generateContent/.exec(url)?.[1];
    if (!model) { lists += 1; return reply(200, { models: catalogue.map((name) => ({ name: `models/${name}` })) }); }
    asked.push(model);
    return model === working
      ? reply(200, { candidates: [{ content: { parts: [{ text: '{"text":"ok"}' }] } }] })
      : reply(failStatus, { error: { message: "no" } });
  };
  const ctx = {
    window: {}, fetch, AbortController, setTimeout, clearTimeout, console, Date,
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(require.resolve("../ai.js"), "utf8"), ctx);
  const ai = ctx.window.SkybridgeAI;
  Object.assign(ai.timing, { gapMs: 0, waitMs: 0 });
  return { ai, asked, lists: () => lists };
}

const CATALOGUE = ["gemini-3.8-flash", "gemini-4-flash", "gemini-4-flash-lite", "gemini-9-flash-preview", "gemini-9-flash-tts"];

(async () => {
  let t = load("gemini-4-flash", CATALOGUE);
  const made = await t.ai.ask("hello");
  assert.equal(made.model, "gemini-4-flash");
  assert.equal(t.asked.at(-1), "gemini-4-flash");
  assert.ok(t.ai.MODELS.includes("gemini-4-flash-lite"));
  assert.ok(!t.ai.MODELS.some((name) => /preview|tts/.test(name)));
  assert.equal(t.ai.usage().find((row) => row.model === "gemini-4-flash").label, "Gemini 4 Flash");
  console.log("ok - a listed model takes over when ours are not found");

  t = load("", CATALOGUE, 429);
  await assert.rejects(t.ai.ask("hello"));
  assert.equal(t.lists(), 0);
  console.log("ok - rate limits alone don't read the list");

  t = load("", CATALOGUE);
  await assert.rejects(t.ai.ask("hello"));
  assert.equal(t.lists(), 1);
  console.log("ok - nothing answering reads the list once, then reports it");
})().catch((error) => { console.error(error); process.exit(1); });
