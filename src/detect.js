// Guess the user's graphics card or Mac chip from the browser (the "Detect my PC" button on samedayai.co).
// Browsers expose the GPU name through WebGL (e.g. "ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Laptop GPU (0x000027E0) Direct3D11 ...)").
// They never expose VRAM or system RAM, and some (Safari, privacy modes) hide the name, so always let the user confirm.

/** Read the raw GPU renderer string in a browser. Returns "" when unavailable (or outside a browser). */
export function rendererString() {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || "");
  } catch {
    return "";
  }
}

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Laptop GPU (0x000027E0) Direct3D11 ...)" -> "NVIDIA GeForce RTX 4080 Laptop GPU" */
export function cleanRenderer(s) {
  s = String(s || "");
  const m = s.match(/^ANGLE \([^,]*,\s*([^,]+)/);
  if (m) s = m[1];
  return s.replace(/ANGLE Metal Renderer:\s*/i, "").replace(/\s*\(0x[0-9a-f]+\)/i, "").replace(/\s+(Direct3D|vs_|OpenGL|Vulkan).*$/i, "")
    .replace(/\((R|TM)\)/g, "").replace(/\s+/g, " ").trim();
}

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");

/**
 * Match a renderer string to hardware.json.
 * Returns { type: "gpu", id, name, variants } | { type: "mac", id|null, name } | { type: "cpu", name } (built-in graphics only)
 *       | { type: "unknown", name } | null (nothing reported).
 * Laptop GPUs ("... Laptop GPU", "Max-Q") match the laptop entries, which have less VRAM than the desktop card of the same name.
 * `variants` > 0 means the card is sold with different memory sizes (e.g. RTX 4060 Ti 8/16 GB): ask the user which.
 */
export function matchHardware(renderer, hw) {
  const name = cleanRenderer(renderer);
  if (!name) return null;
  const low = name.toLowerCase();
  if (/apple/.test(low)) {
    let mac = null;
    for (const m of hw.macs) {
      const k = m.name.toLowerCase();
      if (new RegExp(reEsc(k) + "(?![\\w])").test(low) && (!mac || k.length > mac.k.length)) mac = { k, id: m.id };
    }
    return { type: "mac", id: mac ? mac.id : null, name };
  }
  const laptop = /laptop|mobile|max-q/.test(low);
  let best = null;
  for (const g of hw.gpus) {
    const isLap = / Laptop$/.test(g.name);
    const key = g.name.replace(/^(NVIDIA|AMD Radeon|Intel Arc)\s*/i, "").replace(/\s*\d+ GB$/, "").replace(/ Laptop$/, "").toLowerCase().split(" / ")[0];
    if (!new RegExp("\\b" + reEsc(key) + "(?![\\w])").test(low)) continue;
    const score = key.length * 10 + (isLap === laptop ? 5 : 0);
    if (!best || score > best.score) best = { score, g };
  }
  if (best) {
    const base = (n) => n.replace(/\s*\d+ GB$/, "");
    const variants = hw.gpus.filter((x) => x !== best.g && base(x.name) === base(best.g.name)).length;
    return { type: "gpu", id: best.g.id, name, variants };
  }
  if (/intel|uhd|iris|radeon\(?tm\)? graphics|^amd radeon graphics|vega \d+ graphics/.test(low)) return { type: "cpu", name };
  return { type: "unknown", name };
}

/**
 * True on phones and tablets, where there is no PC to detect (an iPhone reports "Apple GPU", which would look like a Mac).
 * An iPad says "Macintosh" but has a touch screen; no Mac does.
 */
export function isHandheld(nav = globalThis.navigator) {
  const ua = (nav && nav.userAgent) || "";
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
}

/** Browser convenience: read the renderer and match it. Returns null on phones and tablets. */
export function detectHardware(hw) {
  return isHandheld() ? null : matchHardware(rendererString(), hw);
}
