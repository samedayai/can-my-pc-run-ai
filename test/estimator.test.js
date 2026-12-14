import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  estimate, assess, rigFor, kvCacheGb, speedWords, formatTps, describeRow, aiPower, CONTEXTS, ASSUMPTIONS,
} from "../src/estimator.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));

// Frozen data + results produced by the live samedayai.co checker's own code (test/fixtures/README.md).
const snap = { models: read("./fixtures/models.snapshot.json"), hardware: read("./fixtures/hardware.snapshot.json") };
const expected = read("./fixtures/expected.json");
// The current data shipped in data/ (updated as Hugging Face file sizes change).
const live = { models: read("../data/models.json"), hardware: read("../data/hardware.json") };

const close = (a, b, what) => {
  if (a === null || b === null || a === undefined || b === undefined) return assert.equal(a ?? null, b ?? null, what);
  assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: got ${a}, expected ${b}`);
};

test("matches the live checker's maths on every fixture case", () => {
  assert.ok(expected.cases.length >= 20);
  for (const c of expected.cases) {
    const label = JSON.stringify(c.input);
    const out = estimate(c.input, snap);
    for (const k of ["vram", "bw", "ram", "ramBw"]) close(out.rig[k], c.rig[k], `${label} rig.${k}`);
    assert.equal(out.rows.length, c.rows.length, `${label} row count`);
    out.rows.forEach((r, i) => {
      const e = c.rows[i], w = `${label} ${e.repo}`;
      assert.equal(r.model.repo, e.repo, w);
      assert.equal(r.level, e.level, `${w} level`);
      assert.equal(r.quant, e.quant, `${w} quant`);
      assert.equal(r.fit, e.fit, `${w} fit`);
      close(r.sizeGb, e.sizeGb, `${w} sizeGb`);
      close(r.kvGb, e.kvGb, `${w} kvGb`);
      close(r.tps, e.tps, `${w} tps`);
      close(r.short, e.short, `${w} short`);
      close(r.spillGb, e.spillGb, `${w} spillGb`);
    });
    for (const g of ["well", "slow", "no"]) assert.deepEqual(out.groups[g].map((r) => r.model.repo), c.groups[g], `${label} group ${g}`);
    assert.equal(out.picks.smartest ? out.picks.smartest.model.repo : null, c.smartest, `${label} smartest pick`);
    close(out.power.raw, c.power.raw, `${label} power.raw`);
    assert.equal(out.power.score, c.power.score, `${label} power.score`);
    assert.equal(out.power.tier, c.power.tier, `${label} power.tier`);
  }
});

test("known values: RTX 3060 12 GB + 32 GB DDR4 at normal chat length (snapshot data)", () => {
  const out = estimate({ hardware: "rtx-3060-12", ram: 32, ramType: "ddr4" }, snap);
  assert.equal(out.power.score, 6);
  assert.equal(out.power.tier, "Pro");
  assert.deepEqual([out.groups.well.length, out.groups.slow.length, out.groups.no.length], [21, 5, 7]);
  assert.equal(out.picks.smartest.model.name, "Gemma 4 12B");
  // Qwen 3.6 35B-A3B (mixture of experts): 22.36 GB Q4 file, about 12.5 GB of it spills into system RAM
  const q = out.rows.find((r) => r.model.repo === "unsloth/Qwen3.6-35B-A3B-GGUF");
  assert.equal(q.fit, "split");
  assert.equal(q.quant, "UD-Q4_K_XL");
  close(q.spillGb, 12.53536, "spill");
  assert.equal(Math.round(q.tps), 29);
});

test("known values: Mac M2 16 GB and a PC with no graphics card", () => {
  const mac = estimate({ hardware: { type: "mac", id: "m2", memory: 16 } }, snap);
  assert.deepEqual([mac.power.score, mac.groups.well.length], [2, 12]);
  const cpu = estimate({ hardware: "cpu", ram: 16 }, snap);
  assert.deepEqual([cpu.power.score, cpu.groups.well.length, cpu.groups.slow.length], [1, 4, 9]);
});

test("bigger context needs more memory and never speeds a model up", () => {
  const m = snap.models.models.find((x) => x.layers && x.kv_heads && x.head_dim);
  assert.ok(kvCacheGb(m, CONTEXTS.long) > kvCacheGb(m, CONTEXTS.normal));
  const rig = rigFor("rtx-4060", { ram: 16, ramType: "ddr5" }, snap.hardware);
  const a = assess(m, "balanced", rig, CONTEXTS.normal), b = assess(m, "balanced", rig, CONTEXTS["very-long"]);
  assert.ok(b.totalGb > a.totalGb);
});

test("custom hardware works without an id", () => {
  const byId = estimate({ hardware: "rtx-3060-12", ram: 32, ramType: "ddr4" }, snap);
  const custom = estimate({ hardware: { type: "gpu", vram: 12, bandwidth: 360 }, ram: 32, ramType: "ddr4" }, snap);
  assert.deepEqual(custom.rows.map((r) => [r.level, r.fit, r.tps]), byId.rows.map((r) => [r.level, r.fit, r.tps]));
});

test("Mac unified memory: about two thirds usable, three quarters above 36 GB", () => {
  assert.equal(rigFor({ type: "mac", id: "m2", memory: 16 }, {}, snap.hardware).vram, 16 * 0.67);
  assert.equal(rigFor({ type: "mac", id: "m4-max", memory: 64 }, {}, snap.hardware).vram, 64 * 0.75);
});

test("helpers and errors", () => {
  assert.deepEqual(speedWords(30).slice(0, 1), ["Fast"]);
  assert.deepEqual(speedWords(12).slice(0, 1), ["Smooth"]);
  assert.deepEqual(speedWords(1).slice(0, 1), ["Very slow"]);
  assert.equal(formatTps(10), "7–13");
  assert.equal(formatTps(1), "1");
  assert.throws(() => rigFor("not-a-gpu", {}, snap.hardware), /Unknown GPU id/);
  assert.throws(() => estimate({ hardware: "cpu", context: "huge" }, snap), /Unknown context/);
  assert.throws(() => estimate({ hardware: "cpu" }), /needs the parsed/);
  assert.equal(ASSUMPTIONS.OS_RAM, 5);
});

test("describeRow gives JSON-safe output", () => {
  const out = estimate({ hardware: "rtx-4090", ram: 32, ramType: "ddr5" }, snap);
  const d = describeRow(out.rows[0]);
  assert.equal(typeof d.name, "string");
  assert.ok(d.ollama.startsWith("ollama run hf.co/"));
  JSON.stringify(out.rows.map(describeRow));
});

test("current data: every GPU, Mac and the no-GPU setup give finite results", () => {
  const setups = [
    ...live.hardware.gpus.map((g) => ({ hardware: g.id, ram: 32, ramType: "ddr5" })),
    ...live.hardware.macs.map((m) => ({ hardware: { type: "mac", id: m.id, memory: 16 } })),
    { hardware: "cpu", ram: 16 },
  ];
  for (const s of setups) {
    const out = estimate(s, live);
    assert.ok(out.power.score >= 1 && out.power.score <= 10);
    for (const r of out.rows) {
      assert.ok(["full", "split", "no"].includes(r.fit));
      assert.ok(Number.isFinite(r.sizeGb) && r.sizeGb > 0);
      if (r.fit !== "no") assert.ok(Number.isFinite(r.tps) && r.tps > 0);
    }
  }
});

test("current data: models.json and hardware.json are well formed", () => {
  const ids = new Set();
  for (const g of live.hardware.gpus) {
    assert.ok(!ids.has(g.id), `duplicate id ${g.id}`); ids.add(g.id);
    assert.ok(g.vram > 0 && g.bw > 0 && g.name && g.group, g.id);
  }
  for (const m of live.hardware.macs) assert.ok(m.id && m.name && m.bw > 0, m.id);
  const repos = new Set();
  for (const m of live.models.models) {
    assert.ok(!repos.has(m.repo), `duplicate ${m.repo}`); repos.add(m.repo);
    assert.ok(m.name && m.repo && Array.isArray(m.uses) && m.params_b > 0, m.repo);
    assert.ok(m.files.balanced || m.files.small || m.files.best, `${m.repo} has no files`);
    for (const f of Object.values(m.files)) assert.ok(f.gb > 0 && typeof f.quant === "string", m.repo);
  }
});
