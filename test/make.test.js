import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rigFor } from "../src/estimator.js";
import { BASIS, VERDICTS, checkCategory, decide, makeRig, warmSeconds } from "../src/make.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const hw = read("../data/hardware.json"), catalog = read("../data/ai_catalog.json"), bench = read("../data/benchmarks.json");
const RAM = [8, 16, 32, 64];
const rig = (h, ram = 32) => makeRig(rigFor(h, { ram }, hw), h.id ?? h);

test("every answer has a reason, a known verdict and a known basis", () => {
  const rigs = [...hw.gpus.flatMap((g) => RAM.map((r) => rig(g.id, r))), ...hw.macs.flatMap((m) => RAM.map((r) => rig({ type: "mac", id: m.id, memory: r }))), ...RAM.map((r) => rig("cpu", r))];
  for (const t of catalog.tools) for (const r of rigs) {
    const d = decide(t, r, bench.records);
    assert.ok(d.why && d.verdict in VERDICTS && d.basis in BASIS, `${t.id} on ${r.id} ${r.ram}`);
  }
});

test("yes only comes from a real test on the same card with enough RAM", () => {
  for (const t of catalog.tools) for (const g of hw.gpus) for (const r of RAM) {
    const d = decide(t, rig(g.id, r), bench.records);
    assert.equal(d.verdict === "yes", Boolean(d.record));
    if (d.record) assert.ok(d.record.hardware.id === g.id && r >= d.record.hardware.ram_gb && !d.record.limited);
  }
});

test("more RAM never makes an answer worse", () => {
  const rank = { yes: 0, likely: 1, maybe: 2, unknown: 3, no: 4 };
  for (const t of catalog.tools) for (const g of hw.gpus) {
    const v = RAM.map((r) => rank[decide(t, rig(g.id, r), bench.records).verdict]);
    assert.ok(v.every((x, i) => !i || x <= v[i - 1]), `${t.id} on ${g.id}: ${v}`);
  }
});

test("without a matching rule the answer is unknown, not a guess", () => {
  assert.equal(decide({ id: "x", rules: [] }, rig("rtx-4090")).verdict, "unknown");
});

test("categories, unknown categories and measured times", () => {
  for (const c of ["pictures", "voice", "music"]) assert.ok(checkCategory(c, rig("rtx-4060"), catalog, bench).length);
  assert.throws(() => checkCategory("video", rig("rtx-4060"), catalog, bench), /Unknown category/);
  for (const b of bench.records.filter((x) => x.ok)) { const s = warmSeconds(b); assert.ok(s && s[0] > 0 && s[0] <= s[1], b.id); }
});
