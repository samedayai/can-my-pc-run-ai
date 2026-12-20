<p align="center">
  <a href="https://samedayai.co/tools/can-my-pc-run-ai?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai">
    <img src=".github/social-preview.png" alt="Can my PC run AI? Open-source estimator by Same Day AI" width="100%">
  </a>
</p>

<p align="center">
  <a href="https://github.com/samedayai/can-my-pc-run-ai/actions/workflows/ci.yml"><img src="https://github.com/samedayai/can-my-pc-run-ai/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-0b0f1a" alt="MIT licence"></a>
  <a href="https://samedayai.github.io/can-my-pc-run-ai/"><img src="https://img.shields.io/badge/live%20demo-GitHub%20Pages-ff6b2c" alt="Live demo"></a>
  <a href="https://samedayai.co/tools/can-my-pc-run-ai?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai"><img src="https://img.shields.io/badge/full%20tool-samedayai.co-ff6b2c" alt="Full tool on samedayai.co"></a>
  <img src="https://img.shields.io/badge/dependencies-0-1e965a" alt="Zero dependencies">
</p>

# Can my PC run AI?

**Estimate which open-source LLMs your GPU, Mac or laptop can run: VRAM, download size and tokens per second. Now also checks free picture, voice and music tools.**

This is the estimator behind the free checker at **[samedayai.co/tools/can-my-pc-run-ai](https://samedayai.co/tools/can-my-pc-run-ai?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai)**, as a small, documented, dependency-free JavaScript module you can use in Node, in the browser or from the command line.

- **Real download sizes.** Every size is summed from the model's actual GGUF files on Hugging Face, not guessed from the name.
- **Memory for the chat, too.** The KV cache is worked out from each model's own architecture, so long contexts are counted.
- **Speed from memory bandwidth.** Tokens per second are estimated from your card's published bandwidth, with a real-world discount.
- **63 graphics cards, 16 Apple Silicon chips, CPU-only PCs** and any custom card you describe.
- **Pictures, voice and music (new in 1.2).** Will FLUX.2 klein, Kokoro or ACE-Step run on your computer? Every answer says whether we tested it, the maker requires it, or it is our estimate.
- **Pure functions, zero dependencies,** the same maths as the live site, pinned by tests.

> The chat model speeds are **estimates**, not benchmarks. Real speed depends on the app (Ollama, llama.cpp, LM Studio...), drivers, settings and what else your computer is doing. Treat the numbers as "will this roughly work?", not as a promise.

<p align="center">
  <a href="https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-3060-12&ram=32&ramtype=ddr4&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai">
    <img src="docs/screenshot.png" alt="The live checker on samedayai.co showing an RTX 3060 12 GB with 32 GB of RAM: AI Power 6/10, 21 free models run well" width="860">
  </a>
  <br><sub>The full tool on samedayai.co, built on this estimator. Try the lighter <a href="https://samedayai.github.io/can-my-pc-run-ai/">open-source demo</a> too.</sub>
</p>

## Contents

- [Quick start](#quick-start)
- [Popular setups at a glance](#popular-setups-at-a-glance)
- [Pictures, voice and music](#pictures-voice-and-music)
- [API](#api)
- [How the maths works](#how-the-maths-works)
- [Data sources](#data-sources)
- [Models](#models) · [Hardware](#hardware)
- [FAQ](#faq)
- [Contributing](#contributing)

## Quick start

Needs Node.js 18 or newer (CI tests 22 and 24). No install step, no dependencies.

```bash
git clone https://github.com/samedayai/can-my-pc-run-ai.git
cd can-my-pc-run-ai

node bin/cli.js --gpu rtx-3060-12 --ram 32 --ram-type ddr4
node bin/cli.js --mac m2 --memory 16
node bin/cli.js --cpu --ram 16 --use coding
node bin/cli.js --vram 12 --bandwidth 456 --ram 32      # any card: VRAM in GB, bandwidth in GB/s
node bin/cli.js --gpu rtx-4090 --ram 64 --context long --json
node bin/cli.js --gpu rtx-4060 --ram 32 --make pictures  # or voice, or music
node bin/cli.js --list                                   # every GPU and Mac id
```

```text
NVIDIA RTX 3060 (12 GB) + 32 GB RAM  ·  context 8,192 tokens  ·  use: any
AI Power 6/10 (Pro)   21 run well  5 run slower  7 too big

Top pick: Gemma 4 12B UD-Q4_K_XL  ~21–38 tokens/s, 7.4 GB download
  ollama run hf.co/unsloth/gemma-4-12b-it-GGUF:UD-Q4_K_XL

Runs well (10+ tokens/s)
  Gemma 4 12B                       7.4 GB  UD-Q4_K_XL   Fast      ~21–38 tokens/s
  Qwen 3.6 35B-A3B                 22.4 GB  UD-Q4_K_XL   Fast      ~20–37 tokens/s (part in RAM)
  ...
```

<sub>Output from the data at the time of writing; numbers move as models are added and files change.</sub>

**In your own code** (Node or a bundler):

```js
import { readFileSync } from "node:fs";
import { estimate, describeRow } from "./src/estimator.js";

const data = {
  models: JSON.parse(readFileSync("data/models.json", "utf8")),
  hardware: JSON.parse(readFileSync("data/hardware.json", "utf8")),
};

const result = estimate({ hardware: "rtx-4060", ram: 16, ramType: "ddr5", context: 8192, use: "coding" }, data);

console.log(result.power);                         // { raw, score, tier }  e.g. score 5, tier "Pro"
console.log(result.groups.well.map(describeRow));  // models that run at 10+ tokens/s
```

**In the browser** (no build step), straight from a CDN:

```html
<script type="module">
  import { estimate } from "https://cdn.jsdelivr.net/gh/samedayai/can-my-pc-run-ai@v1.2.0/src/estimator.js";
  const base = "https://cdn.jsdelivr.net/gh/samedayai/can-my-pc-run-ai@main/data/";
  const [models, hardware] = await Promise.all(["models.json", "hardware.json"].map((f) => fetch(base + f).then((r) => r.json())));
  const { groups } = estimate({ hardware: { type: "mac", id: "m4-pro", memory: 48 } }, { models, hardware });
  console.log(groups.well.map((r) => r.model.name));
</script>
```

The [demo page](demo/index.html) is a complete example in about 100 lines. It is live at **[samedayai.github.io/can-my-pc-run-ai](https://samedayai.github.io/can-my-pc-run-ai/)**; the full tool, with share cards, comparisons and guides, is at [samedayai.co](https://samedayai.co/tools/can-my-pc-run-ai?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai).

## Popular setups at a glance

<!-- POPULAR:START -->
| Setup | AI Power | Run well | Run slower | Top pick (speed) | |
|---|:-:|:-:|:-:|---|---|
| NVIDIA RTX 3060 12 GB + 32 GB DDR4 | **6/10** Pro | 21 | 6 | Gemma 4 12B (~21–38 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-3060-12&ram=32&ramtype=ddr4&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| NVIDIA RTX 4060 8 GB + 16 GB DDR5 | **5/10** Pro | 18 | 6 | Gemma 4 12B (~12–23 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-4060&ram=16&ramtype=ddr5&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| NVIDIA RTX 4060 Ti 16 GB + 32 GB DDR5 | **6/10** Pro | 23 | 5 | Devstral Small 2 24B (~7–13 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-4060-ti-16&ram=32&ramtype=ddr5&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| NVIDIA RTX 3090 24 GB + 32 GB DDR4 | **8/10** Beast | 28 | 0 | Gemma 4 31B (~21–39 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-3090&ram=32&ramtype=ddr4&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| NVIDIA RTX 4090 24 GB + 32 GB DDR5 | **8/10** Beast | 28 | 0 | Gemma 4 31B (~22–42 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-4090&ram=32&ramtype=ddr5&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| NVIDIA RTX 5090 32 GB + 64 GB DDR5 | **10/10** Data Centre | 32 | 0 | Ornith 1.5 122B (~10–19 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rtx-5090&ram=64&ramtype=ddr5&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| AMD Radeon RX 7900 XTX 24 GB + 32 GB DDR5 | **8/10** Beast | 28 | 0 | Gemma 4 31B (~21–40 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=gpu&gpu=rx-7900-xtx&ram=32&ramtype=ddr5&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| Mac with M2, 16 GB | **2/10** Starter | 12 | 1 | Qwen 3.5 9B (~8–15 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=mac&mac=m2&mem=16&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| Mac with M4 Pro, 48 GB | **7/10** Pro | 27 | 0 | Gemma 4 31B (~7–13 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=mac&mac=m4-pro&mem=48&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| Mac with M4 Max, 128 GB | **10/10** Data Centre | 33 | 0 | Ornith 1.5 122B (~24–45 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=mac&mac=m4-max&mem=128&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |
| No graphics card, 16 GB DDR4 | **1/10** Starter | 4 | 9 | Gemma 4 E2B (~8–15 tok/s) | [open](https://samedayai.co/tools/can-my-pc-run-ai?type=cpu&ram=16&ramtype=ddr4&use=any&ctx=8192&utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) |

<sub>Normal chat length (8K tokens), any use. 35 models, data from 2026-12-21. Generated by `scripts/gen-readme.mjs`.</sub>
<!-- POPULAR:END -->

## Pictures, voice and music

```js
import { rigFor } from "./src/estimator.js";
import { checkCategory, makeRig } from "./src/make.js";

// hardware, catalog and benchmarks are the parsed files in data/
const rig = makeRig(rigFor("rtx-4060", { ram: 32 }, hardware), "rtx-4060");
for (const { tool, verdict, basis, why } of checkCategory("pictures", rig, catalog, benchmarks)) {
  console.log(tool.name, verdict, basis, why);
}
```

How it decides:

- **"yes" only comes from a real test** on the same graphics card, with at least as much RAM as we tested with.
- Otherwise the rules in [`data/ai_catalog.json`](data/ai_catalog.json) answer **likely**, **maybe** or **no**, with a reason and what it is based on: the maker's requirement, user reports or our estimate.
- When there isn't enough information, the answer is **unknown**. It never guesses.

What we measured ourselves ([`data/benchmarks.json`](data/benchmarks.json) has every run):

<!-- TESTS:START -->
| Tool | Setup | What it made | Time | Graphics memory | RAM |
|---|---|---|--:|--:|--:|
| FLUX.2 klein 4B | Whole card free | One picture | 3.4 to 3.6 s | 9.8 GB | 10.1 GB |
| ACE-Step 1.5 | Whole card free | A 42-second song | 4.0 s | 9.4 GB | 12.0 GB |
| FLUX.2 klein 4B | Told to leave 4 GB of the card free | One picture | 2.8 s | 8.4 GB | 10.1 GB |
| ACE-Step 1.5 | Told to leave 4 GB of the card free | A 42-second song | 5.0 to 5.1 s | 8.1 GB | 12.0 GB |
| FLUX.2 klein 4B | Told to leave 6 GB of the card free | One picture | 3.0 s | 6.5 GB | 10.1 GB |
| ACE-Step 1.5 | Told to leave 6 GB of the card free | A 42-second song | 5.2 to 5.3 s | 6.1 GB | 12.0 GB |
| FLUX.2 klein 4B | Told to leave 8 GB of the card free | One picture | 3.2 to 3.6 s | 4.7 GB | 10.2 GB |
| ACE-Step 1.5 | Told to leave 8 GB of the card free | A 42-second song | 36 s | 4.1 GB | 12.1 GB |
| FLUX.2 klein 4B | Graphics card switched off | One picture | 393 s | – | 14.4 GB |
| ACE-Step 1.5 | Graphics card switched off | A 42-second song | 353 s | – | 23.5 GB |
| Kokoro | Graphics card switched off | About 10 seconds of speech | 10 s | – | – |

<sub>All on one laptop: RTX 4080 Laptop (12 GB), 32 GB RAM, Windows 11. Times leave out the first run after opening the app, which is slower. "Told to leave N GB free" limits our card's memory; it is not a test of a smaller card, which would also be slower. In the picture and music tests with the graphics card switched off, other programs were using the processor for part of the time, so treat those times as rough.</sub>
<!-- TESTS:END -->

## API

Everything is exported from [`src/estimator.js`](src/estimator.js). All functions are pure.

### `estimate(input, data)`

| `input` field | Type | Default | Meaning |
|---|---|---|---|
| `hardware` | `string \| object` | (required) | A GPU id such as `"rtx-3060-12"`, `"cpu"`, or an object (below) |
| `ram` | `number` | `16` | System RAM in GB (ignored for Macs) |
| `ramType` | `"ddr4" \| "ddr5" \| "unsure"` | `"unsure"` | Used for the speed of anything that spills into system RAM |
| `context` | `number \| "normal" \| "long" \| "very-long"` | `8192` | Context length in tokens (`long` = 32,768, `very-long` = 131,072) |
| `use` | `"any" \| "chat" \| "coding" \| "vision" \| "reasoning" \| "agents"` | `"any"` | Only list models tagged for this use |

`hardware` objects:

```js
{ type: "gpu", id: "rtx-4070-super" }            // a card from data/hardware.json
{ type: "gpu", vram: 16, bandwidth: 640 }        // any card (GB, GB/s)
{ type: "mac", id: "m3-max", memory: 64 }        // Apple Silicon chip + unified memory in GB
{ type: "mac", bandwidth: 400, memory: 64 }      // any Apple Silicon setup
{ type: "cpu" }                                  // no graphics card
```

`data` is `{ models, hardware }`: the parsed `data/models.json` and `data/hardware.json`.

Returns:

```ts
{
  rig:     { type, name, vram, bw, ram, ramBw },          // the setup as the maths sees it
  context: number, use: string,
  rows:    Row[],                                          // one per model (best level that runs well, else Q4)
  groups:  { well: Row[], slow: Row[], no: Row[] },        // 10+ tok/s, slower, too big (smartest first)
  picks:   { smartest, fastGood, stretch, light },         // the live tool's suggestion cards (Row or null)
  power:   { raw, score, tier },                           // AI Power 1-10 (see below)
}

Row = { model, level: "best"|"balanced"|"small", quant, sizeGb, kvGb, totalGb,
        fit: "full"|"split"|"no", tps?, spillGb?, short? }
```

### Other exports

| Export | What it does |
|---|---|
| `describeRow(row)` | A JSON-friendly row: name, repo, quant, `downloadGb`, `tokensPerSec`, `tokensPerSecRange`, `speed`, `ollama` command |
| `assess(model, level, rig, ctx)` | Fit and speed for one model file on one rig |
| `rigFor(hardware, { ram, ramType }, hw)` | Builds the rig object from a hardware description |
| `checkerRows(models, rig, ctx, use)` | The per-model level choice used by `estimate` |
| `groupRows(rows)`, `picks(rows)` | Grouping and suggestion logic |
| `aiPower(models, rig)` | The AI Power rating |
| `kvCacheGb(model, ctx)` | KV cache size in GB |
| `speedWords(tps)`, `formatTps(tps)` | `["Smooth", "about reading speed", "good"]`, `"7–13"` |
| `ASSUMPTIONS`, `CONTEXTS`, `LEVELS`, `TIERS` | The constants below |

### Detect the user's hardware (browser)

`src/detect.js` (new in 1.1.0) guesses the graphics card or Mac chip from the browser's WebGL renderer string, the same as the **Detect my PC** button on [samedayai.co](https://samedayai.co/tools/can-my-pc-run-ai).

```js
import { detectHardware, matchHardware } from "can-my-pc-run-ai/detect";
const d = detectHardware(hardware);   // { type: "gpu", id: "rtx-4080-laptop", name: "NVIDIA GeForce RTX 4080 Laptop GPU", variants: 0 }
matchHardware("ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)", hardware);   // { type: "mac", id: "m2-pro", ... }
```

- Laptop GPUs match the laptop entry (an RTX 4080 Laptop has 12 GB, not the desktop card's 16 GB).
- `variants > 0` means the card is sold with different memory sizes (e.g. RTX 4060 Ti 8/16 GB): ask the user.
- `type: "cpu"` means only built-in graphics were reported. A laptop may also have a separate NVIDIA/AMD card the browser isn't using.
- Phones and tablets return `null` (`isHandheld()`): an iPhone reports "Apple GPU", which would otherwise look like a Mac.
- Browsers never reveal VRAM or system RAM, and Safari hides the chip name. Always let the user confirm.

## How the maths works

Running an LLM locally comes down to two questions: **does it fit in memory**, and **how fast can the memory feed it**.

### 1. Memory needed

```
memory needed ≈ weights (the GGUF file) + KV cache (your chat) + overhead
```

- **Weights** are the size of the GGUF file(s) for a quality level, read from Hugging Face. Each model has up to three levels: **best** (Q8_0 or the nearest), **balanced** (a 4-bit file such as UD-Q4_K_XL or Q4_K_M) and **small** (a 3-bit file).
- **KV cache** is the memory for the conversation itself. When the architecture is known it is `2 × layers × KV heads × head dim × context × 2 bytes` (keys and values, 16-bit). Hybrid models only count their full-attention layers. Without architecture data a per-1k-token rule of thumb by model size is used.
- **Overhead**: 0.8 GB for the graphics driver and app buffers, and the plan never fills more than 94% of a card. On a PC, 5 GB of system RAM is kept free for the operating system and your apps.
- **Macs** share memory between CPU and GPU; macOS lets the GPU use about two thirds of it (three quarters above 36 GB).
- Some new models ship a large **lookup table** (n-gram / Engram memory) that can sit in system RAM instead of on the card. Where a model has one, only the rest counts against VRAM.

If the model doesn't fit on the card, apps like llama.cpp and Ollama can keep the rest in system RAM. The estimator allows that ("part in RAM") as long as the spill fits in 90% of your free RAM; otherwise the model is "too big".

### 2. Speed

Writing each token means reading the model's **active** weights from memory once, so generation speed is mostly memory bandwidth:

```
tokens/sec ≈ (memory bandwidth × efficiency) / bytes read per token
```

- **Bytes per token** = active parameters × bytes per parameter of that file. For mixture-of-experts models (for example 35B-A3B) only the active ~3B are read per token, which is why they run far faster than their size suggests.
- **Efficiency** is the share of the published bandwidth real apps reach: 0.6 for dense models, 0.3 for mixture-of-experts on a GPU (routing costs more), 0.7 / 0.4 on Apple Silicon, and 0.48 of system RAM speed for CPU-only. System RAM is taken as 50 GB/s (DDR4) or 80 GB/s (DDR5).
- **Split models**: the time per token is the GPU part at GPU speed plus the spilled part at system RAM speed (0.8 efficiency), so even a small spill slows things down a lot.
- People see a **±30% range** (`formatTps`), because real results vary that much between apps and settings.

The efficiency factors were calibrated against public user reports and benchmarks, not lab measurements. Prompt processing (reading a long document before the first word) is not modelled; it is usually compute-bound and much faster than generation on a GPU, slower on CPUs.

### 3. Picking a quality level

For each model the estimator uses **best** if it runs at 10+ tokens/s, otherwise **balanced** or **small** if they reach 4+ tokens/s. If nothing is usable it shows the balanced file so you can see how far off you are.

- **Runs well**: 10+ tokens/s (about reading speed or faster).
- **Runs, but slower**: fits, but under 10 tokens/s.
- **Too big**: doesn't fit even with system RAM helping.

### 4. AI Power rating

A single 1-10 score so setups can be compared. Every model in the list earns points by its estimated speed (25+ tok/s = 1, 10+ = 0.8, 4+ = 0.45, 1.5+ = 0.15, otherwise 0), weighted by `log2(1 + size in billions of parameters)` so bigger models count for more. The total is divided by the best possible total; 85% of the best counts as 10/10. Tiers: 1-2 Starter, 3-4 Explorer, 5-7 Pro, 8-9 Beast, 10 Data Centre. It is always worked out for "any use" at normal chat length, and it can move a little when models are added.

### Known limits

- No allowance for multi-GPU setups, partial offload tuning, flash attention, KV cache quantisation or speculative decoding (all can change real numbers).
- Laptops and PCs with only integrated graphics should use the "no graphics card" option; integrated GPUs are not modelled separately.
- Laptop GPUs vary a lot with power limits; the data uses typical published bandwidth.
- A few models have unusual designs (for example looped layers) and carry a `note` in `models.json` explaining how real speed may differ.

## Data sources

| File | What | Where it comes from |
|---|---|---|
| [`data/models.json`](data/models.json) | 33 popular open models, their GGUF file sizes per quality level, parameters and architecture | GGUF file lists on Hugging Face (sizes summed across split files; vision add-ons and draft models excluded) and each base model's `config.json` for layers / KV heads / head dim. Refreshed from Hugging Face; `updated` gives the date. |
| [`data/hardware.json`](data/hardware.json) | VRAM and memory bandwidth for graphics cards; memory bandwidth for Apple Silicon chips | The makers' published spec sheets (NVIDIA, AMD, Intel, Apple). Also published separately with CSV and a schema in [gpu-ai-specs](https://github.com/samedayai/gpu-ai-specs). |

The data is refreshed when the live tool's data changes. Spotted a wrong number? Please [open a data correction](https://github.com/samedayai/can-my-pc-run-ai/issues/new?template=data_correction.yml) with a link to the source.

## Models

<!-- MODELS:START -->
| Model | Maker | Good for | Size | Q4 download | Q8 download | Files |
|---|---|---|---|--:|--:|---|
| Qwen 3.5 0.8B | Alibaba Qwen | chat | 0.8B | 0.6 GB | 0.8 GB | [HF](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) |
| Qwen 3.5 2B | Alibaba Qwen | chat | 1.9B | 1.3 GB | 2.0 GB | [HF](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) |
| Qwen3 1.7B | Alibaba Qwen | chat | 2B | 1.1 GB | 1.8 GB | [HF](https://huggingface.co/unsloth/Qwen3-1.7B-GGUF) |
| Phi-4 mini | Microsoft | chat | 3.8B | 2.5 GB | 4.1 GB | [HF](https://huggingface.co/unsloth/Phi-4-mini-instruct-GGUF) |
| Qwen3 4B Instruct 2507 | Alibaba Qwen | chat | 4B | 2.5 GB | 4.3 GB | [HF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) |
| Nanbeige 4.3 3B | Nanbeige | chat, coding, agents | 4.2B | 2.8 GB | 4.4 GB | [HF](https://huggingface.co/Nanbeige/Nanbeige4.3-3B-GGUF) |
| Qwen 3.5 4B | Alibaba Qwen | chat | 4.2B | 2.9 GB | 4.5 GB | [HF](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) |
| Gemma 4 E2B | Google | chat, vision | 4.8B (2B active) | 3.2 GB | 5.2 GB | [HF](https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF) |
| Gemma 4 E4B | Google | chat, vision | 7.8B | 5.1 GB | 8.3 GB | [HF](https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF) |
| Nemotron 3.5 Bolt E4B | NVIDIA | chat | 8B | 5.1 GB | 8.2 GB | [HF](https://huggingface.co/unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF) |
| Ornith 1.0 9B | DeepReinforce | chat, reasoning | 9B | 6.0 GB | 9.5 GB | [HF](https://huggingface.co/unsloth/Ornith-1.0-9B-GGUF) |
| Qwen 3.5 9B | Alibaba Qwen | chat | 9B | 6.0 GB | 9.5 GB | [HF](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) |
| Gemma 4 12B | Google | chat, vision | 12B | 7.4 GB | 13.1 GB | [HF](https://huggingface.co/unsloth/gemma-4-12b-it-GGUF) |
| gpt-oss 20B | OpenAI | chat, reasoning | 21B (3.6B active) | 11.9 GB | 12.1 GB | [HF](https://huggingface.co/unsloth/gpt-oss-20b-GGUF) |
| Devstral Small 2 24B | Mistral AI | coding | 24B | 14.5 GB | 25.1 GB | [HF](https://huggingface.co/unsloth/Devstral-Small-2-24B-Instruct-2512-GGUF) |
| Mistral Small 3.2 24B | Mistral AI | chat, vision | 24B | 14.6 GB | 25.1 GB | [HF](https://huggingface.co/unsloth/Mistral-Small-3.2-24B-Instruct-2506-GGUF) |
| LFM 2.5 24B-A2B | Liquid AI | chat | 24B (2B active) | 14.9 GB | 25.5 GB | [HF](https://huggingface.co/unsloth/LFM2.5-24B-A2B-GGUF) |
| Gemma 4 26B-A4B | Google | chat, vision | 26B (4B active) | 17.0 GB | 27.3 GB | [HF](https://huggingface.co/unsloth/gemma-4-26B-A4B-it-GGUF) |
| Inkling 2 Mini | Thinking Machines | chat, vision | 26B (5.4B active) | 17.6 GB | 22.9 GB | [HF](https://huggingface.co/unsloth/Inkling-2-Mini-GGUF) |
| Qwen 3.8 27B | Alibaba Qwen | chat, reasoning | 27B | 17.7 GB | 29.1 GB | [HF](https://huggingface.co/unsloth/Qwen3.8-27B-GGUF) |
| Qwen3.5 27B | Alibaba Qwen | chat | 28B | 17.6 GB | 28.6 GB | [HF](https://huggingface.co/unsloth/Qwen3.5-27B-GGUF) |
| Muse Glimmer 1.5 30B | Meta | chat, coding, vision | 28B | 15.7 GB | 29.6 GB | [HF](https://huggingface.co/unsloth/Muse-Glimmer-1.5-30B-GGUF) |
| Qwen3 Coder 30B-A3B | Alibaba Qwen | coding | 31B (3B active) | 17.7 GB | 32.5 GB | [HF](https://huggingface.co/unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF) |
| Gemma 4 31B | Google | chat, vision | 31B | 18.8 GB | 33.1 GB | [HF](https://huggingface.co/unsloth/gemma-4-31B-it-GGUF) |
| Nemotron 3.5 Lightning 30B-A3B | NVIDIA | chat, reasoning | 33B (3B active) | 25.5 GB | 35.0 GB | [HF](https://huggingface.co/unsloth/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF) |
| Qwen 3.6 35B-A3B | Alibaba Qwen | chat, coding | 35B (3B active) | 22.4 GB | 36.9 GB | [HF](https://huggingface.co/unsloth/Qwen3.6-35B-A3B-GGUF) |
| Qwen4 35B-A3B | Alibaba Qwen | chat, coding, vision | 58B (3B active) | 36.2 GB | 62.0 GB | [HF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) |
| Qwen3 Next 80B-A3B | Alibaba Qwen | chat | 80B (3B active) | 46.1 GB | 84.8 GB | [HF](https://huggingface.co/unsloth/Qwen3-Next-80B-A3B-Instruct-GGUF) |
| Mistral 5 Nano 95B-A7B Preview | Mistral AI | chat, vision | 95B (6.7B active) | 53.4 GB | – | [HF](https://huggingface.co/unsloth/NemoChonk-Nano-95B-A7B-Preview-GGUF) |
| gpt-oss 120B | OpenAI | chat, reasoning | 117B (5.1B active) | 63.0 GB | 63.4 GB | [HF](https://huggingface.co/unsloth/gpt-oss-120b-GGUF) |
| Qwen 3.5 122B-A10B | Alibaba Qwen | chat, reasoning | 122B (10B active) | 77.0 GB | 129.9 GB | [HF](https://huggingface.co/unsloth/Qwen3.5-122B-A10B-GGUF) |
| Ornith 1.5 122B | Ornith AI | coding, reasoning | 125B (10B active) | 79.7 GB | 132.6 GB | [HF](https://huggingface.co/unsloth/Ornith-1.5-122B-GGUF) |
| Qwen3.8 Flash Next | Alibaba Qwen | chat, vision | 180B (6B active) | 111.3 GB | 199.3 GB | [HF](https://huggingface.co/unsloth/Qwen3.8-Flash-Next-GGUF) |
| GLM 5.3 Flash | Z.ai | chat, coding | 321B (18B active) | 199.7 GB | 341.0 GB | [HF](https://huggingface.co/unsloth/GLM-5.3-Flash-GGUF) |
| DeepSeek V4.1 Flash | DeepSeek | chat, coding, vision | 763B (16B active) | 506.9 GB | 514.5 GB | [HF](https://huggingface.co/unsloth/DeepSeek-V4.1-Flash-1214-GGUF) |

<sub>Download = the GGUF file(s) for that quality level, summed from the Hugging Face file list (vision add-ons and draft models left out). "Q4" is the balanced file (for example UD-Q4_K_XL or Q4_K_M), "Q8" the best (Q8_0 or the nearest). Updated 2026-12-21.</sub>
<!-- MODELS:END -->

## Hardware

<!-- HARDWARE:START -->
<details>
<summary><b>63 graphics cards and 16 Apple Silicon chips</b> (click to open)</summary>

| Graphics card | Group | VRAM | Memory bandwidth |
|---|---|--:|--:|
| NVIDIA RTX 5090 | NVIDIA desktop | 32 GB | 1792 GB/s |
| NVIDIA RTX 5080 | NVIDIA desktop | 16 GB | 960 GB/s |
| NVIDIA RTX 5070 Ti | NVIDIA desktop | 16 GB | 896 GB/s |
| NVIDIA RTX 5070 | NVIDIA desktop | 12 GB | 672 GB/s |
| NVIDIA RTX 5060 Ti 16 GB | NVIDIA desktop | 16 GB | 448 GB/s |
| NVIDIA RTX 5060 Ti 8 GB | NVIDIA desktop | 8 GB | 448 GB/s |
| NVIDIA RTX 5060 | NVIDIA desktop | 8 GB | 448 GB/s |
| NVIDIA RTX 4090 | NVIDIA desktop | 24 GB | 1008 GB/s |
| NVIDIA RTX 4080 Super | NVIDIA desktop | 16 GB | 736 GB/s |
| NVIDIA RTX 4080 | NVIDIA desktop | 16 GB | 717 GB/s |
| NVIDIA RTX 4070 Ti Super | NVIDIA desktop | 16 GB | 672 GB/s |
| NVIDIA RTX 4070 Ti | NVIDIA desktop | 12 GB | 504 GB/s |
| NVIDIA RTX 4070 Super | NVIDIA desktop | 12 GB | 504 GB/s |
| NVIDIA RTX 4070 | NVIDIA desktop | 12 GB | 504 GB/s |
| NVIDIA RTX 4060 Ti 16 GB | NVIDIA desktop | 16 GB | 288 GB/s |
| NVIDIA RTX 4060 Ti 8 GB | NVIDIA desktop | 8 GB | 288 GB/s |
| NVIDIA RTX 4060 | NVIDIA desktop | 8 GB | 272 GB/s |
| NVIDIA RTX 3090 Ti | NVIDIA desktop | 24 GB | 1008 GB/s |
| NVIDIA RTX 3090 | NVIDIA desktop | 24 GB | 936 GB/s |
| NVIDIA RTX 3080 12 GB | NVIDIA desktop | 12 GB | 912 GB/s |
| NVIDIA RTX 3080 10 GB | NVIDIA desktop | 10 GB | 760 GB/s |
| NVIDIA RTX 3070 Ti | NVIDIA desktop | 8 GB | 608 GB/s |
| NVIDIA RTX 3070 | NVIDIA desktop | 8 GB | 448 GB/s |
| NVIDIA RTX 3060 Ti | NVIDIA desktop | 8 GB | 448 GB/s |
| NVIDIA RTX 3060 12 GB | NVIDIA desktop | 12 GB | 360 GB/s |
| NVIDIA RTX 3060 8 GB | NVIDIA desktop | 8 GB | 240 GB/s |
| NVIDIA RTX 3050 8 GB | NVIDIA desktop | 8 GB | 224 GB/s |
| NVIDIA RTX 2080 Ti | NVIDIA desktop | 11 GB | 616 GB/s |
| NVIDIA RTX 2070 / 2070 Super | NVIDIA desktop | 8 GB | 448 GB/s |
| NVIDIA RTX 2060 12 GB | NVIDIA desktop | 12 GB | 360 GB/s |
| NVIDIA RTX 2060 6 GB | NVIDIA desktop | 6 GB | 336 GB/s |
| NVIDIA GTX 1660 / 1660 Super | NVIDIA desktop | 6 GB | 336 GB/s |
| NVIDIA GTX 1650 | NVIDIA desktop | 4 GB | 128 GB/s |
| NVIDIA RTX 5090 Laptop | NVIDIA laptop | 24 GB | 896 GB/s |
| NVIDIA RTX 5080 Laptop | NVIDIA laptop | 16 GB | 896 GB/s |
| NVIDIA RTX 5070 Ti Laptop | NVIDIA laptop | 12 GB | 672 GB/s |
| NVIDIA RTX 5070 Laptop | NVIDIA laptop | 8 GB | 384 GB/s |
| NVIDIA RTX 5060 Laptop | NVIDIA laptop | 8 GB | 448 GB/s |
| NVIDIA RTX 4090 Laptop | NVIDIA laptop | 16 GB | 576 GB/s |
| NVIDIA RTX 4080 Laptop | NVIDIA laptop | 12 GB | 432 GB/s |
| NVIDIA RTX 4070 Laptop | NVIDIA laptop | 8 GB | 256 GB/s |
| NVIDIA RTX 4060 Laptop | NVIDIA laptop | 8 GB | 256 GB/s |
| NVIDIA RTX 4050 Laptop | NVIDIA laptop | 6 GB | 192 GB/s |
| NVIDIA RTX 3060 Laptop | NVIDIA laptop | 6 GB | 336 GB/s |
| NVIDIA RTX 3050 Laptop | NVIDIA laptop | 4 GB | 192 GB/s |
| AMD Radeon RX 9070 XT | AMD | 16 GB | 640 GB/s |
| AMD Radeon RX 9070 | AMD | 16 GB | 640 GB/s |
| AMD Radeon RX 9060 XT 16 GB | AMD | 16 GB | 320 GB/s |
| AMD Radeon RX 9060 XT 8 GB | AMD | 8 GB | 320 GB/s |
| AMD Radeon RX 7900 XTX | AMD | 24 GB | 960 GB/s |
| AMD Radeon RX 7900 XT | AMD | 20 GB | 800 GB/s |
| AMD Radeon RX 7900 GRE | AMD | 16 GB | 576 GB/s |
| AMD Radeon RX 7800 XT | AMD | 16 GB | 624 GB/s |
| AMD Radeon RX 7700 XT | AMD | 12 GB | 432 GB/s |
| AMD Radeon RX 7600 XT | AMD | 16 GB | 288 GB/s |
| AMD Radeon RX 7600 | AMD | 8 GB | 288 GB/s |
| AMD Radeon RX 6800 / 6800 XT / 6900 XT | AMD | 16 GB | 512 GB/s |
| AMD Radeon RX 6700 XT | AMD | 12 GB | 384 GB/s |
| AMD Radeon RX 6600 / 6600 XT | AMD | 8 GB | 224 GB/s |
| Intel Arc B580 | Intel | 12 GB | 456 GB/s |
| Intel Arc B570 | Intel | 10 GB | 380 GB/s |
| Intel Arc A770 16 GB | Intel | 16 GB | 560 GB/s |
| Intel Arc A750 | Intel | 8 GB | 512 GB/s |

| Apple Silicon chip | Memory bandwidth |
|---|--:|
| Apple M1 | 68 GB/s |
| Apple M1 Pro | 200 GB/s |
| Apple M1 Max | 400 GB/s |
| Apple M1 Ultra | 800 GB/s |
| Apple M2 | 100 GB/s |
| Apple M2 Pro | 200 GB/s |
| Apple M2 Max | 400 GB/s |
| Apple M2 Ultra | 800 GB/s |
| Apple M3 | 100 GB/s |
| Apple M3 Pro | 150 GB/s |
| Apple M3 Max | 400 GB/s |
| Apple M3 Ultra | 819 GB/s |
| Apple M4 | 120 GB/s |
| Apple M4 Pro | 273 GB/s |
| Apple M4 Max | 546 GB/s |
| Apple M5 | 153 GB/s |

</details>

The same data, as JSON and CSV with sources, lives in [samedayai/gpu-ai-specs](https://github.com/samedayai/gpu-ai-specs).
<!-- HARDWARE:END -->

## FAQ

**Is this a benchmark?**
No. It is a model of how LLM inference behaves, fed with real file sizes and published specs. It is good at "fits / doesn't fit" and at relative speed between setups; absolute speed can be off by 30% or more either way.

**Why does a 35B model run faster than a 12B one on my card?**
Mixture-of-experts models (names with A3B, A4B...) only use a few billion parameters per token. If most of the model fits in VRAM, each token reads far less data than a dense 12B model does.

**My GPU isn't listed.**
Use `{ type: "gpu", vram, bandwidth }` with numbers from the maker's spec page (CLI: `--vram 16 --bandwidth 448`), and please open a data correction so we can add it.

**Does it work for AMD and Intel cards?**
Yes, the maths is the same. In practice software support differs (CUDA is the most mature; AMD works well with llama.cpp/Ollama on ROCm or Vulkan; Intel Arc via SYCL or Vulkan), which can cost some speed.

**What about image, video or speech models?**
Not yet. This estimator covers text LLMs in GGUF format.

**Why tokens per second and not words?**
A token is about three quarters of an English word. The live site says "words" for a general audience; the code uses tokens.

**Can I use this commercially?**
Yes, MIT licence. A link back to [samedayai.co](https://samedayai.co/?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) is appreciated, not required.

## Contributing

Bug reports, data corrections (with a source link) and new hardware are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
npm test                     # node --test, no dependencies
node scripts/gen-readme.mjs  # regenerate the tables above after changing data/
```

Questions and ideas go in [Discussions](https://github.com/samedayai/can-my-pc-run-ai/discussions).

## Related

- [gpu-ai-specs](https://github.com/samedayai/gpu-ai-specs): the hardware data as JSON + CSV with a schema
- [ai-api-pricing](https://github.com/samedayai/ai-api-pricing): when local isn't enough, what the APIs cost
- [awesome-local-ai](https://github.com/samedayai/awesome-local-ai): apps and tools to actually run these models
- [AI by graphics card](https://samedayai.co/gpu?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) and [how much VRAM every model needs](https://samedayai.co/can-i-run?utm_source=github&utm_medium=readme&utm_campaign=can-my-pc-run-ai) on samedayai.co

## Licence

[MIT](LICENSE) © Same Day AI. Model names and trademarks belong to their owners. Model files are not included; links point to Hugging Face.
