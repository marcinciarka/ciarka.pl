// Shared by the scripts here: a headless Chrome with a real GPU, and the
// functions that render, tile and time a shader inside it.
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const URL_BASE = "http://localhost:5287";
/** Sketches and pictures. Git ignores the whole scratch folder. */
export const S = join(ROOT, "scratch/optics-kit/");
mkdirSync(join(S, "sketch"), { recursive: true });

// The site doesn't depend on Playwright, so borrow the newest copy npx has.
function playwright() {
  const cache = join(homedir(), ".npm/_npx");
  let copies = [];
  try {
    copies = readdirSync(cache)
      .map((d) => join(cache, d, "node_modules/playwright-core/package.json"))
      .filter((f) => statSync(f, { throwIfNoEntry: false }))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  } catch {
    // No cache at all, reported below.
  }
  if (!copies.length)
    throw Error("No Playwright found. Run: npx -y playwright --version");
  return createRequire(copies[0])("./index.js");
}

export function open() {
  return playwright().chromium.launch({
    channel: "chrome",
    args: [
      "--use-angle=metal",
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--enable-webgl-developer-extensions",
      "--enable-privileged-webgl-extension",
    ],
  });
}
const lib = `
window.load = async (id, base) => {
  const m = await import(id.startsWith("sketch-") ? "/scratch/optics-kit/sketch/" + id.slice(7) + ".ts" : "/src/optics/" + id + ".ts");
  const { createRenderer } = await import("/src/optics/renderer.ts");
  const shaders = Object.values(m).filter((s) => s && s.fragment);
  return { shader: shaders[0], createRenderer };
};
window.sheet = async (id, cells, cols, base, scale=1, labels=true) => {
  const { shader, createRenderer } = await load(id, base);
  const c = document.createElement("canvas");
  c.width = cells[0].w; c.height = cells[0].h;
  const r = createRenderer(c, shader);
  if (!r) throw Error("no renderer");
  const W = cells[0].w*scale, H = cells[0].h*scale;
  const out = document.createElement("canvas");
  out.width = W*cols; out.height = H*Math.ceil(cells.length/cols);
  const g = out.getContext("2d");
  g.imageSmoothingQuality="high";
  cells.forEach((k,i) => {
    c.width = k.w; c.height = k.h;
    const u = { ...shader.variation(k.seed ?? 0) };
    for (const [n,v] of Object.entries(k.tweaks ?? {})) {
      const ctl = shader.controls.find(q => q.name === n);
      u[ctl ? ctl.uniform : n] = v;
    }
    r.draw(u, k.time ?? shader.startTime);
    const x=(i%cols)*W, y=Math.floor(i/cols)*H;
    if (k.crop) g.drawImage(c, ...k.crop, x,y,W,H); else g.drawImage(c, x, y, W, H);
    if (labels) { g.font="13px monospace"; g.fillStyle="#fff"; g.strokeStyle="#000"; g.lineWidth=3;
    const t = k.label ?? ("s"+(k.seed??0)+(k.time!==undefined?" t"+k.time.toFixed(1):"")+" "+Object.entries(k.tweaks??{}).map(e=>e.join("=")).join(" "));
    g.strokeText(t,x+6,y+15); g.fillText(t,x+6,y+15); }
  });
  return out.toDataURL("image/jpeg", 0.92);
};
window.bench = async (id, base, w, h, variants, n=24) => {
  const { shader, createRenderer } = await load(id, base);
  const c = document.createElement("canvas"); c.width=w; c.height=h;
  const r = createRenderer(c, shader); const gl = c.getContext("webgl");
  const px = new Uint8Array(4);
  const run = (u, n) => { const t0=performance.now(); for (let i=0;i<n;i++) { r.draw(u, i/n*shader.loopSeconds); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); } return (performance.now()-t0)/n; };
  const res = {};
  run(shader.variation(0), 10);
  for (const [name,{seed,tweaks}] of Object.entries(variants)) {
    const u = { ...shader.variation(seed ?? 0) };
    for (const [k,v] of Object.entries(tweaks??{})) { const ctl=shader.controls.find(q=>q.name===k); u[ctl?ctl.uniform:k]=v; }
    const ts=[]; run(u,4); for (let k=0;k<5;k++) ts.push(run(u,n)); ts.sort((a,b)=>a-b);
    res[name]=+ts[2].toFixed(2);
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return res;
};
`;
export async function page(b) {
  const p = await b.newPage();
  p.on("console", (m) => {
    if (["error", "warning"].includes(m.type()))
      console.log("[page]", m.text().slice(0, 1500));
  });
  p.on("pageerror", (e) => console.log("[err]", e.message));
  await p.route("**/harness.html", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><body></body>",
    }),
  );
  await p.goto(URL_BASE + "/harness.html");
  await p.evaluate(lib);
  return p;
}
export async function sheet(p, file, id, cells, cols, base = false, scale = 1) {
  const d = await p.evaluate(
    (a) => sheet(...a),
    [id, cells, cols, base, scale],
  );
  writeFileSync(file, Buffer.from(d.split(",")[1], "base64"));
}
