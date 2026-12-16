#!/usr/bin/env node
// Command line front end for src/estimator.js. No dependencies.
//   node bin/cli.js --gpu rtx-3060-12 --ram 32
//   node bin/cli.js --mac m2 --memory 16
//   node bin/cli.js --cpu --ram 16 --use coding --context long
//   node bin/cli.js --gpu rtx-4060 --ram 32 --make pictures
//   node bin/cli.js --list
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { estimate, describeRow, formatTps, speedWords, rigFor, ASSUMPTIONS } from "../src/estimator.js";
import { checkCategory, makeRig, warmSeconds, VERDICTS, BASIS } from "../src/make.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const data = { models: read("../data/models.json"), hardware: read("../data/hardware.json") };

const HELP = `can-my-pc-run-ai: which open-source LLMs can this computer run? (estimates)

Usage
  node bin/cli.js --gpu <id> [--ram 32] [--ram-type ddr4|ddr5]
  node bin/cli.js --mac <chip> --memory <GB>
  node bin/cli.js --cpu [--ram 16] [--ram-type ddr5]
  node bin/cli.js --vram 12 --bandwidth 360 [--ram 32]     any graphics card

Options
  --context <n>     tokens, or normal (8192) | long (32768) | very-long (131072)   [normal]
  --use <use>       any | chat | coding | vision | reasoning | agents                [any]
  --make <what>     pictures | voice | music: check those tools instead of chat models
  --all             also list the models that are too big
  --json            machine-readable output
  --list            list GPU and Mac ids
  -h, --help

Full tool with more detail: https://samedayai.co/tools/can-my-pc-run-ai`;

let args;
try {
  ({ values: args } = parseArgs({
    options: {
      gpu: { type: "string" }, mac: { type: "string" }, memory: { type: "string" }, cpu: { type: "boolean" },
      vram: { type: "string" }, bandwidth: { type: "string" },
      ram: { type: "string" }, "ram-type": { type: "string" }, context: { type: "string" }, use: { type: "string" },
      all: { type: "boolean" }, make: { type: "string" }, json: { type: "boolean" }, list: { type: "boolean" }, help: { type: "boolean", short: "h" },
    },
  }));
} catch (e) {
  console.error(e.message + "\n\n" + HELP);
  process.exit(2);
}

if (args.help) { console.log(HELP); process.exit(0); }

if (args.list) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log("Graphics cards (--gpu <id>)");
  for (const g of data.hardware.gpus) console.log("  " + pad(g.id, 22) + pad(g.vram + " GB", 8) + pad(g.bw + " GB/s", 11) + g.name);
  console.log("\nApple Silicon (--mac <id> --memory <GB>)");
  for (const m of data.hardware.macs) console.log("  " + pad(m.id, 22) + pad(m.bw + " GB/s", 19) + m.name);
  process.exit(0);
}

let hardware;
if (args.gpu) hardware = { type: "gpu", id: args.gpu };
else if (args.mac) hardware = { type: "mac", id: args.mac, memory: Number(args.memory || 16) };
else if (args.cpu) hardware = { type: "cpu" };
else if (args.vram) hardware = { type: "gpu", vram: Number(args.vram), bandwidth: Number(args.bandwidth) };
else { console.log(HELP); process.exit(args.json ? 2 : 0); }

if (args.make) {
  try {
    // only memory matters here, so a custom card doesn't need a bandwidth
    if (hardware.type === "gpu" && !hardware.id && !args.bandwidth) hardware.bandwidth = 1;
    const full = rigFor(hardware, { ram: Number(args.ram || 16), ramType: args["ram-type"] || "unsure" }, data.hardware);
    const answers = checkCategory(args.make, makeRig(full, hardware.id), read("../data/ai_catalog.json"), read("../data/benchmarks.json"));
    if (args.json) {
      console.log(JSON.stringify(answers.map(({ tool, verdict, basis, why, record }) => ({
        tool: tool.name, verdict, basis, why, secondsMeasured: record ? warmSeconds(record) : null, downloadGb: tool.download_gb, licence: tool.licence, source: tool.repository, checked: tool.checked,
      })), null, 2));
    } else {
      console.log(`\n${full.name}${full.type === "mac" ? "" : ` + ${full.ram} GB RAM`}  ·  ${args.make}`);
      for (const { tool, verdict, basis, why, record } of answers) {
        console.log(`\n${tool.name} (${tool.licence_short}): ${VERDICTS[verdict]}  [${BASIS[basis]}]\n  ${why}`);
        const s = record && warmSeconds(record);
        if (s) console.log(`  Measured: ${record.makes.toLowerCase()} in ${s[0] === s[1] ? s[0] : s.join(" to ")} seconds (${record.settings_h})`);
        console.log(`  ${tool.repository}`);
      }
    }
    process.exit(0);
  } catch (e) {
    console.error("Error: " + e.message);
    process.exit(1);
  }
}

const ctxArg = args.context || "normal";
const context = /^\d+$/.test(ctxArg) ? Number(ctxArg) : ctxArg;

let out;
try {
  out = estimate({ hardware, ram: Number(args.ram || 16), ramType: args["ram-type"] || "unsure", context, use: args.use || "any" }, data);
} catch (e) {
  console.error("Error: " + e.message);
  process.exit(1);
}

if (args.json) {
  const { rig, power, groups, picks } = out;
  console.log(JSON.stringify({
    setup: { name: rig.name, type: rig.type, vramGb: rig.vram, bandwidthGBs: rig.bw, ramGb: rig.ram, context: out.context, use: out.use },
    aiPower: power,
    topPick: picks.smartest ? describeRow(picks.smartest) : null,
    runsWell: groups.well.map(describeRow),
    runsSlower: groups.slow.map(describeRow),
    tooBig: groups.no.map(describeRow),
    note: "Estimates only. Real speed depends on your app, drivers and settings.",
    modelsUpdated: data.models.updated,
  }, null, 2));
  process.exit(0);
}

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const bold = c(1), dim = c(2), green = c(32), yellow = c(33), red = c(31), orange = c("38;5;208");
const { rig, power, groups, picks } = out;

const setupLine = rig.type === "gpu" ? `${rig.name.replace(/\s*\d+ GB$/, "")} (${rig.vram} GB) + ${rig.ram} GB RAM`
  : rig.type === "mac" ? rig.name : `No graphics card, ${rig.ram} GB RAM`;
console.log("");
console.log(bold(setupLine) + dim(`  ·  context ${out.context.toLocaleString("en-US")} tokens  ·  use: ${out.use}`));
console.log(`${orange("AI Power " + power.score + "/10")} ${dim("(" + power.tier + ")")}   ${green(groups.well.length + " run well")}  ${yellow(groups.slow.length + " run slower")}  ${red(groups.no.length + " too big")}`);
if (picks.smartest) {
  const p = picks.smartest;
  console.log(`\n${bold("Top pick:")} ${p.model.name} ${dim(p.quant)}  ~${formatTps(p.tps)} tokens/s, ${p.sizeGb.toFixed(1)} GB download`);
  console.log(dim(`  ollama run hf.co/${p.model.repo}:${p.quant}`));
}

const table = (title, rows, colour) => {
  if (!rows.length) return;
  console.log("\n" + colour(bold(title)));
  const w = Math.max(...rows.map((r) => r.model.name.length), 10);
  for (const r of rows) {
    const where = r.fit === "split" ? dim(" (part in RAM)") : "";
    const res = r.fit === "no" ? `needs ~${Math.ceil(r.short)} GB more memory` : `${speedWords(r.tps)[0].padEnd(9)} ~${formatTps(r.tps)} tokens/s${where}`;
    console.log(`  ${r.model.name.padEnd(w)}  ${(r.sizeGb.toFixed(1) + " GB").padStart(8)}  ${r.quant.padEnd(11)}  ${res}`);
  }
};
table(`Runs well (${ASSUMPTIONS.WELL_TPS}+ tokens/s)`, groups.well, green);
table("Runs, but slower", groups.slow, yellow);
if (args.all) table("Too big", groups.no, red);
else if (groups.no.length) console.log(dim(`\n${groups.no.length} more are too big for this setup (--all to list them).`));
console.log(dim(`\nEstimates only (models updated ${data.models.updated}). Full tool: https://samedayai.co/tools/can-my-pc-run-ai`));
