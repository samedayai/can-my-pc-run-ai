/**
 * can-my-pc-run-ai: estimate which open-source LLMs a GPU, Mac or PC can run.
 *
 * Pure functions, no DOM, no network. Works in Node 18+ and in any modern browser.
 * The maths is the same as the live checker at https://samedayai.co/tools/can-my-pc-run-ai
 * (the test suite checks this against numbers produced by the site's own code).
 *
 * Every number here is an ESTIMATE. Real speed depends on the app you use (Ollama, llama.cpp,
 * LM Studio...), drivers, context length and what else is running.
 *
 * @license MIT
 */

/** Assumptions, kept in one place. Change them with care: the tests pin them to the live tool. */
export const ASSUMPTIONS = Object.freeze({
  /** GB of system RAM kept free for the operating system and your other apps. */
  OS_RAM: 5,
  /** GB of graphics memory used by the driver and app buffers. */
  GPU_OVERHEAD: 0.8,
  /** Plan to fill at most this share of a graphics card's memory. */
  GPU_SAFE: 0.94,
  /** Share of the published memory bandwidth real apps reach: dense models, mixture-of-experts models, normal RAM. */
  EFF_DENSE: 0.6,
  EFF_MOE: 0.3,
  EFF_RAM: 0.8,
  /** System RAM bandwidth in GB/s by type ("unsure" uses the DDR4 figure). */
  RAM_BW: Object.freeze({ ddr4: 50, ddr5: 80, unsure: 50 }),
  /** "Normal chats" context length in tokens. */
  NORMAL_CTX: 8192,
  /** Tokens per second that count as "runs well" (about reading speed). */
  WELL_TPS: 10,
  /** Share of the best possible AI Power total that counts as 10/10. */
  POWER_FULL: 0.85,
});

/** Context presets used by the live tool. */
export const CONTEXTS = Object.freeze({ normal: 8192, long: 32768, "very-long": 131072 });

/** Quality levels per model, best first. Each maps to one GGUF file (for example Q8_0, UD-Q4_K_XL, UD-Q3_K_XL). */
export const LEVELS = Object.freeze(["best", "balanced", "small"]);

/** AI Power tiers: [minimum score, tier]. */
export const TIERS = Object.freeze([[10, "Data Centre"], [8, "Beast"], [5, "Pro"], [3, "Explorer"], [1, "Starter"]]);

const A = ASSUMPTIONS;

/**
 * KV cache size in GB for a context length.
 * Uses the model's own architecture (layers x KV heads x head dim, 16-bit cache) when known,
 * otherwise a per-1k-token rule of thumb by model size.
 */
export function kvCacheGb(model, ctx) {
  if (model.layers && model.kv_heads && model.head_dim) {
    const layers = model.full_attn_layers || model.layers;
    return 2 * layers * model.kv_heads * model.head_dim * ctx * 2 / 1e9;
  }
  const p = (model.params_b || 8) - (model.ngram_b || 0);
  const per1k = p <= 5 ? 0.06 : p <= 15 ? 0.12 : p <= 40 ? 0.16 : 0.25;
  return per1k * (model.kv_scale || 1) * ctx / 1000;
}

/** True for mixture-of-experts models (fewer than half the weights active per token). */
export function isMoe(model) {
  return Boolean(model.active_b && model.params_b && model.active_b < model.params_b * 0.5);
}

/** Size in billions of parameters, not counting lookup tables that can live in normal RAM. */
export function sizeB(model) {
  return (model.params_b || 1) - (model.ngram_b || 0);
}

/** A rough "smarts" score used to rank picks: geometric mean of total and active parameters. */
export function quality(model) {
  const p = sizeB(model);
  return Math.sqrt(p * Math.min(p, model.active_b || p));
}

/**
 * Turn a hardware description into a "rig" the maths understands.
 *
 * @param {string|object} hardware  a GPU id ("rtx-3060-12"), "cpu", or an object:
 *   { type: "gpu", id }                        a card from hardware.json
 *   { type: "gpu", vram, bandwidth }           any card: VRAM in GB, bandwidth in GB/s
 *   { type: "mac", id, memory }                an Apple Silicon chip from hardware.json + unified memory in GB
 *   { type: "mac", bandwidth, memory }         any Apple Silicon setup
 *   { type: "cpu" }                            no graphics card (runs on the processor and system RAM)
 * @param {object} opts  { ram = 16, ramType = "unsure" } system RAM in GB and "ddr4" | "ddr5" | "unsure"
 * @param {object} hw    the parsed hardware.json ({ gpus, macs })
 */
export function rigFor(hardware, { ram = 16, ramType = "unsure" } = {}, hw = { gpus: [], macs: [] }) {
  const h = typeof hardware === "string" ? (hardware === "cpu" ? { type: "cpu" } : { type: "gpu", id: hardware }) : { ...hardware };
  const ramBw = A.RAM_BW[ramType] || 50;
  const rig = { type: h.type, ram: ram || 16, ramBw };
  if (h.type === "gpu") {
    if (h.id != null) {
      const g = hw.gpus.find((x) => x.id === h.id);
      if (!g) throw new Error(`Unknown GPU id "${h.id}". Run "node bin/cli.js --list" to see the ids.`);
      rig.vram = g.vram; rig.bw = g.bw; rig.name = g.name;
    } else {
      rig.vram = num(h.vram, "vram"); rig.bw = num(h.bandwidth, "bandwidth"); rig.name = h.name || "Custom graphics card";
    }
  } else if (h.type === "mac") {
    const mem = num(h.memory, "memory");
    let bw = h.bandwidth, name = h.name;
    if (h.id != null) {
      const mac = hw.macs.find((x) => x.id === h.id);
      if (!mac) throw new Error(`Unknown Mac chip id "${h.id}". Run "node bin/cli.js --list" to see the ids.`);
      bw = mac.bw; name = mac.name;
    }
    rig.ram = mem;
    // macOS lets the GPU use about two thirds of unified memory (three quarters on bigger Macs)
    rig.vram = mem * (mem > 36 ? 0.75 : 0.67);
    rig.bw = num(bw, "bandwidth");
    rig.name = `${name || "Mac"} (${mem} GB)`;
  } else if (h.type === "cpu") {
    rig.vram = 0; rig.bw = rig.ramBw; rig.name = "No graphics card";
  } else {
    throw new Error(`Unknown hardware type "${h.type}" (use "gpu", "mac" or "cpu").`);
  }
  return rig;
}

function num(v, name) {
  const n = Number(v);
  if (!(n > 0)) throw new Error(`"${name}" must be a positive number`);
  return n;
}

/**
 * Assess one model file (quality level) on one rig.
 * Returns null when the model has no file for that level.
 * fit: "full" (fits in GPU / unified memory / RAM), "split" (part of it in system RAM), "no" (too big).
 */
export function assess(model, level, rig, ctx) {
  const f = model.files[level];
  if (!f) return null;
  const table = model.ram_table_frac ? f.gb * model.ram_table_frac : (model.ram_table_gb || 0);
  const weights = f.gb - table;
  const kv = kvCacheGb(model, ctx);
  const needGpu = weights + kv + (rig.vram ? A.GPU_OVERHEAD : 0);
  const usableRam = Math.max(0, rig.ram - A.OS_RAM);
  const bytesPerParam = weights / Math.max(0.1, (model.params_b || 1) - (model.ngram_b || 0));
  const activeGb = (model.active_b || model.params_b || 1) * bytesPerParam;
  const eff = isMoe(model) ? A.EFF_MOE : A.EFF_DENSE;
  const res = { model, level, quant: f.quant, sizeGb: f.gb, kvGb: kv, totalGb: f.gb + kv };
  if (rig.type === "mac" || rig.type === "cpu") {
    const pool = rig.type === "mac" ? rig.vram : usableRam;
    if (weights + kv + table + 0.5 > pool) { res.fit = "no"; res.short = weights + kv + table + 0.5 - pool; return res; }
    res.fit = "full";
    res.tps = (rig.bw * (rig.type === "mac" ? eff + 0.1 : A.EFF_RAM * 0.6)) / activeGb;
    return res;
  }
  const vram = rig.vram * A.GPU_SAFE;
  if (needGpu <= vram && table <= usableRam) { res.fit = "full"; res.tps = rig.bw * eff / activeGb; return res; }
  const onGpu = Math.max(0, vram - kv - A.GPU_OVERHEAD);
  const spill = weights - onGpu;
  if (spill + table > usableRam * 0.9 || onGpu <= 0) { res.fit = "no"; res.short = spill + table - usableRam; return res; }
  const frac = spill / weights;
  const t = activeGb * (1 - frac) / (rig.bw * eff) + activeGb * frac / (rig.ramBw * A.EFF_RAM);
  res.fit = "split"; res.tps = 1 / t; res.spillGb = spill;
  return res;
}

/** Plain-English speed label for tokens per second: [label, note, class]. */
export function speedWords(tps) {
  if (tps >= 25) return ["Fast", "faster than you can read", "good"];
  if (tps >= 10) return ["Smooth", "about reading speed", "good"];
  if (tps >= 4) return ["Usable", "a bit slower than reading", "ok"];
  if (tps >= 1.5) return ["Slow", "fine for short questions", "slow"];
  return ["Very slow", "not really usable", "slow"];
}

/** The range shown to people: +-30% around the estimate, e.g. "7–13". */
export function formatTps(t) {
  const lo = Math.max(1, Math.round(t * 0.7)), hi = Math.round(t * 1.3);
  return lo === hi ? `${lo}` : `${lo}–${hi}`;
}

function byQuality(list) {
  return list.slice().sort((a, b) => quality(b.model) - quality(a.model));
}

/**
 * One row per model: the best quality level that runs at a usable speed
 * (best >= 10 tokens/s, otherwise balanced or small >= 4 tokens/s), else the balanced file (or small) for the table.
 */
export function checkerRows(models, rig, ctx = A.NORMAL_CTX, use = "any") {
  const rows = [];
  for (const m of models) {
    if (use !== "any" && !(m.uses || []).includes(use)) continue;
    let pick = null;
    for (const lv of LEVELS) {
      const r = assess(m, lv, rig, ctx);
      if (r && r.fit !== "no" && r.tps >= (lv === "best" ? 10 : 4)) { pick = r; break; }
    }
    const shown = pick || assess(m, "balanced", rig, ctx) || assess(m, "small", rig, ctx);
    if (shown) rows.push(shown);
  }
  return rows;
}

/** Split rows into "runs well" (>= 10 tok/s), "runs, but slower" and "too big", each sorted smartest first. */
export function groupRows(rows) {
  return {
    well: byQuality(rows.filter((r) => r.fit !== "no" && r.tps >= A.WELL_TPS)),
    slow: byQuality(rows.filter((r) => r.fit !== "no" && r.tps < A.WELL_TPS)),
    no: byQuality(rows.filter((r) => r.fit === "no")),
  };
}

/** The live tool's picks: smartest that runs smoothly, best for quick replies, stretch pick and lightest to try. */
export function picks(rows) {
  const ok = rows.filter((r) => r.fit !== "no" && r.tps >= 4);
  if (!ok.length) return { ok, smartest: null, fastGood: null, stretch: null, light: null };
  const smooth = ok.filter((r) => r.tps >= 10);
  const smartest = byQuality(smooth.length ? smooth : ok)[0];
  const fastGood = byQuality(ok.filter((r) => r.tps >= 25 && r !== smartest))[0] || null;
  const stretch = byQuality(ok.filter((r) => r.tps < 10 && quality(r.model) > quality(smartest.model) * 1.15))[0] || null;
  const light = ok.filter((r) => r !== smartest && r !== fastGood && r !== stretch).sort((a, b) => a.sizeGb - b.sizeGb)[0] || null;
  return { ok, smartest, fastGood, stretch, light };
}

function credit(r) {
  if (r.fit === "no") return 0;
  const t = r.tps;
  return t >= 25 ? 1 : t >= 10 ? 0.8 : t >= 4 ? 0.45 : t >= 1.5 ? 0.15 : 0;
}

/**
 * AI Power rating (1-10) for a rig, always at "any" use and normal chat length so setups compare fairly.
 * Each model earns points by speed (fast 1, smooth 0.8, usable 0.45, slow 0.15), weighted by log2(1 + size in B).
 * 85% of the best possible total counts as 10/10.
 */
export function aiPower(models, rig) {
  const wsum = models.reduce((a, m) => a + Math.log2(1 + sizeB(m)), 0) || 1;
  const rows = checkerRows(models, rig, A.NORMAL_CTX, "any");
  let got = 0;
  for (const r of rows) got += credit(r) * Math.log2(1 + sizeB(r.model));
  const raw = got / wsum;
  const score = Math.max(1, Math.min(10, Math.floor(raw / A.POWER_FULL * 10 + 0.5)));
  const tier = TIERS.find((t) => score >= t[0])[1];
  return { raw, score, tier };
}

/** A friendly, JSON-safe view of one row. */
export function describeRow(r) {
  const out = {
    name: r.model.name,
    maker: r.model.maker || null,
    repo: r.model.repo,
    uses: r.model.uses || [],
    level: r.level,
    quant: r.quant,
    downloadGb: r.sizeGb,
    kvCacheGb: round(r.kvGb, 2),
    fit: r.fit,
  };
  if (r.fit === "no") {
    out.needsMoreMemoryGb = Math.ceil(r.short);
  } else {
    const sw = speedWords(r.tps);
    out.tokensPerSec = round(r.tps, 1);
    out.tokensPerSecRange = formatTps(r.tps);
    out.speed = sw[0];
    out.speedNote = sw[1];
    if (r.fit === "split") out.spillToRamGb = round(r.spillGb, 1);
    out.ollama = `ollama run hf.co/${r.model.repo}:${r.quant}`;
  }
  return out;
}

function round(x, d) { const k = 10 ** d; return Math.round(x * k) / k; }

/**
 * Main entry point.
 *
 * @param {object} input
 * @param {string|object} input.hardware  see rigFor()
 * @param {number} [input.ram=16]          system RAM in GB (ignored for Macs: unified memory is input.hardware.memory)
 * @param {"ddr4"|"ddr5"|"unsure"} [input.ramType="unsure"]
 * @param {number|"normal"|"long"|"very-long"} [input.context=8192]  context length in tokens
 * @param {"any"|"chat"|"coding"|"vision"|"reasoning"|"agents"} [input.use="any"]
 * @param {object} data  { models: parsed models.json, hardware: parsed hardware.json }
 * @returns {{ rig, context, use, rows, groups, picks, power }}  rows are raw results (with .model); use describeRow() for JSON
 */
export function estimate(input, data) {
  if (!data || !data.models || !data.hardware) throw new Error("estimate(input, { models, hardware }) needs the parsed models.json and hardware.json");
  const models = Array.isArray(data.models) ? data.models : data.models.models;
  const { hardware, ram = 16, ramType = "unsure", use = "any" } = input || {};
  const context = typeof input.context === "string" ? CONTEXTS[input.context] : (input.context || A.NORMAL_CTX);
  if (!context) throw new Error(`Unknown context "${input.context}" (use a number of tokens or normal / long / very-long)`);
  const rig = rigFor(hardware, { ram, ramType }, data.hardware);
  const rows = checkerRows(models, rig, context, use);
  return { rig, context, use, rows, groups: groupRows(rows), picks: picks(rows), power: aiPower(models, rig) };
}
