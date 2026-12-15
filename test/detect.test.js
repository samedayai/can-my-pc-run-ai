import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchHardware, cleanRenderer, isHandheld } from "../src/detect.js";

const hw = JSON.parse(readFileSync(new URL("../data/hardware.json", import.meta.url), "utf8"));
const m = (s) => matchHardware(s, hw);

test("cleans ANGLE strings", () => {
  assert.equal(cleanRenderer("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)"), "NVIDIA GeForce RTX 3060");
  assert.equal(cleanRenderer("ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)"), "Apple M2 Pro");
});
test("laptop GPUs match the laptop entry, not the desktop card", () => {
  assert.equal(m("ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Laptop GPU (0x000027E0) Direct3D11 vs_5_0 ps_5_0, D3D11)").id, "rtx-4080-laptop");
  assert.equal(m("ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 (0x00002704) Direct3D11 vs_5_0 ps_5_0, D3D11)").id, "rtx-4080");
  assert.equal(m("ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11)").id, "rtx-4060-laptop");
});
test("cards sold with several memory sizes are flagged", () => {
  const r = m("ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Ti (0x00002803) Direct3D11)");
  assert.match(r.id, /^rtx-4060-ti-/);
  assert.ok(r.variants > 0);
});
test("AMD and Intel Arc", () => {
  assert.equal(m("ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11)").id, "rx-7900-xtx");
  assert.equal(m("ANGLE (Intel, Intel(R) Arc(TM) B580 Graphics (0x0000E20B) Direct3D11)").id, "arc-b580");
});
test("Macs, built-in graphics, unknown and empty", () => {
  assert.deepEqual([m("ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)").id, m("Apple GPU").id], ["m2-pro", null]);
  assert.equal(m("ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11)").type, "cpu");
  assert.equal(m("NVIDIA GeForce GTX 1060 6GB/PCIe/SSE2").type, "unknown");
  assert.equal(m(""), null);
});
test("phones and tablets are not treated as PCs or Macs", () => {
  assert.equal(isHandheld({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148", maxTouchPoints: 5 }), true);
  assert.equal(isHandheld({ userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel 10) Mobile Safari/537.36", maxTouchPoints: 5 }), true);
  assert.equal(isHandheld({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 5 }), true);
  assert.equal(isHandheld({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 0 }), false);
  assert.equal(isHandheld({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", maxTouchPoints: 10 }), false);
});
