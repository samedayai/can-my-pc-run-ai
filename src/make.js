// "Can it make pictures, read text aloud or make songs?" The same decision the live site uses.
// Pure functions, no dependencies. Rules and sources: data/ai_catalog.json. Our own test records: data/benchmarks.json.
// The answer "yes" only ever comes from a test on the same graphics card with at least the RAM we tested with.
// Everything else is "likely", "maybe", "no" or "unknown", and says what it is based on.

export const VERDICTS = Object.freeze({ yes: "Works", likely: "Should work", maybe: "Might work", no: "Not a good fit", unknown: "Not enough information" });
export const BASIS = Object.freeze({ tested: "Tested by us", maker: "Maker's requirement", community: "Reported by users", estimate: "Our estimate", unknown: "Not enough information" });

/** Turn a rig from rigFor() (src/estimator.js) into the small shape the rules use. */
export function makeRig(rig, id = "") {
  const key = String(id || rig.id || "");
  const vendor = rig.type === "mac" ? "apple" : rig.type === "cpu" ? "" : /^(rtx|gtx)-/.test(key) ? "nvidia" : /^rx-/.test(key) ? "amd" : /^arc-/.test(key) ? "intel" : "";
  return { type: rig.type, id: rig.type === "cpu" ? "none" : key, vendor, vram: rig.vram || 0, ram: rig.ram || 0 };
}

/** Does a rule's condition match this rig? An empty condition always matches. */
export function fits(c, rig) {
  if (!c) return true;
  if (c.type && !c.type.includes(rig.type)) return false;
  if (c.vendor && !c.vendor.includes(rig.vendor)) return false;
  if (c.id && !c.id.includes(rig.id)) return false;
  if (c.not_id && c.not_id.includes(rig.id)) return false;
  if (c.vram_min != null && !(rig.vram >= c.vram_min)) return false;
  if (c.vram_under != null && !(rig.vram < c.vram_under)) return false;
  if (c.ram_min != null && !(rig.ram >= c.ram_min)) return false;
  if (c.ram_under != null && !(rig.ram < c.ram_under)) return false;
  return true;
}

/** {verdict, basis, why, record} for one tool on one rig. First matching rule wins; no match is "unknown", never a guess. */
export function decide(tool, rig, records = []) {
  const record = records.find((b) => b.tool === tool.id && b.ok && !b.limited && b.evidence === "tested"
    && b.hardware.type === rig.type && b.hardware.id === rig.id && rig.ram >= b.hardware.ram_gb) || null;
  if (record) return { verdict: "yes", basis: "tested", why: tool.tested_why, record };
  const r = tool.rules.find((x) => fits(x.if, rig));
  if (r) return { verdict: r.verdict, basis: r.basis, why: r.why, record: null };
  return { verdict: "unknown", basis: "unknown", why: "We don't have enough information about this tool on your setup yet, so we won't guess.", record: null };
}

/** Every tool in a category ("pictures", "voice", "music") with its answer for this rig. */
export function checkCategory(category, rig, catalog, benchmarks) {
  const live = catalog.categories.filter((c) => c.engine === "rules" && c.status === "live").map((c) => c.id);
  if (!live.includes(category)) throw new Error(`Unknown category "${category}". Use one of: ${live.join(", ")}`);
  return catalog.tools.filter((t) => t.category === category).map((tool) => ({ tool, ...decide(tool, rig, benchmarks.records) }));
}

/** Seconds for the runs after the first one, as [fastest, slowest], or null. */
export function warmSeconds(record) {
  const s = record.runs.filter((r) => !r.first && r.status === "success" && r.seconds != null).map((r) => r.seconds);
  return s.length ? [Math.min(...s), Math.max(...s)] : null;
}
