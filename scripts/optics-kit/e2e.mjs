// Drives the real page of one experiment: node e2e.mjs <id> [no-video]
import { open, S, URL_BASE } from "./h.mjs";
import { statSync } from "node:fs";
const id = process.argv[2],
  F = S + "out/e2e-";
const b = await open();
const ctx = await b.newContext({
  acceptDownloads: true,
  viewport: { width: 1800, height: 1000 },
});
await ctx.addInitScript(() => {
  window.__s = 0;
  const o = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (t) {
    __s++;
    return o.call(this, t);
  };
  // Read back in the same task as the draw, before the browser clears it.
  window.picture = () => window.__last;
  window.__f = 0;
  const d = WebGLRenderingContext.prototype.drawArrays;
  WebGLRenderingContext.prototype.drawArrays = function (...a) {
    __f++;
    const r = d.apply(this, a);
    // Only the large canvas on the page, and only while pickers are tested.
    if (window.__keep && this.canvas.isConnected) {
      const px = new Uint8Array(4 * 200 * 200);
      const { width, height } = this.canvas;
      const at = [width / 2 - 100, height / 2 - 100].map(Math.round);
      if (!this.getParameter(this.FRAMEBUFFER_BINDING))
        this.readPixels(...at, 200, 200, this.RGBA, this.UNSIGNED_BYTE, px);
      window.__last = px.join();
    }
    return r;
  };
});
const watch = (p, n) => {
  p.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !/umami|ERR_/.test(m.text()))
      console.log(n, "[page]", m.text().slice(0, 300));
  });
  p.on("pageerror", (e) => console.log(n, "[err]", e.message));
};
const p = await ctx.newPage();
watch(p, "desktop");
const wait = (ms) => p.waitForTimeout(ms);
await p.goto(`${URL_BASE}/optics/${id}/`);
await p.waitForSelector(".knob");
await wait(500);
let f0 = await p.evaluate(() => __f);
await wait(1000);
console.log("draws in 1 s while playing:", (await p.evaluate(() => __f)) - f0);
await p.goto(`${URL_BASE}/optics/${id}/?play=0`);
await p.waitForSelector(".knob");
await wait(500);
f0 = await p.evaluate(() => __f);
await wait(1000);
console.log("draws in 1 s while paused:", (await p.evaluate(() => __f)) - f0);
await p.screenshot({ path: F + id + "-page.png" });
// Knobs may be kept in panels, of which one is open at a time.
const labels = () =>
  p
    .locator(".knob")
    .evaluateAll((k) => k.map((e) => e.getAttribute("aria-label")));
const names = await labels();
const keyOf = {};
for (const key of await p.locator(".set").all()) {
  await key.click();
  for (const n of await labels()) {
    if (names.includes(n)) continue;
    names.push(n);
    keyOf[n] = key;
  }
}
const reach = async (n) => {
  if (keyOf[n] && !(await p.locator(`.knob[aria-label="${n}"]`).count()))
    await keyOf[n].click();
};
console.log("knobs:", names.join(", "));
for (const n of names.filter(
  (n) =>
    !["Seed", "Time", "Speed", "Size", "seed", "time", "speed"].includes(n),
)) {
  await reach(n);
  const k = p.locator(`.knob[aria-label="${n}"]`);
  const text = () => k.getAttribute("aria-valuetext");
  const before = await text();
  const bb = await k.boundingBox();
  const x = bb.x + bb.width / 2,
    y = bb.y + bb.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.evaluate(() => (__s = 0));
  const f = await p.evaluate(() => __f);
  for (let i = 1; i <= 20; i++) {
    await p.mouse.move(x, y - 2 * i);
    await wait(40);
  }
  await p.mouse.up();
  await wait(60);
  const mid = await text();
  const s = await p.evaluate(() => __s),
    d = (await p.evaluate(() => __f)) - f;
  await k.focus();
  await p.keyboard.press("Home");
  const lo = await text();
  await p.keyboard.press("End");
  const hi = await text();
  await k.dblclick();
  await wait(60);
  console.log(
    n.padEnd(12),
    `${before} -> 40px up ${mid}, ${s} clicks, ${d} draws; ends ${lo} … ${hi}; double-click back to ${await text()}`,
    await p
      .locator(`.knob[aria-label="${n}"] line, .knob[aria-label="${n}"] path`)
      .count(),
    "svg parts",
  );
}
// Pickers: every key has to change the picture, and look different from the rest.
await p.evaluate(() => (window.__keep = true));
for (const key of await p.locator(".set").all()) {
  if ((await key.getAttribute("aria-expanded")) === "false") await key.click();
  await wait(300); // the previews arrive one by one
  for (const group of await p.getByRole("radiogroup").all()) {
    const windows = await group
      .locator("canvas, path")
      .evaluateAll((w) =>
        w.map((e) => e.getAttribute("d") ?? e.toDataURL().slice(-4000)),
      );
    const seen = new Set();
    const labels = [];
    for (const choice of await group.locator(".choice").all()) {
      await choice.click();
      await wait(350);
      seen.add(await p.evaluate(() => picture()));
      labels.push(await choice.innerText());
    }
    await p.keyboard.press("ArrowLeft");
    console.log(
      `picker ${await group.getAttribute("aria-label")}: ${labels.join(", ")};`,
      `${new Set(windows).size} previews, ${seen.size} pictures;`,
      `arrow left picks ${await group.locator(".choice:has(:checked)").innerText()}`,
    );
  }
}
await p.evaluate(() => (window.__keep = false));
// link round trip: change two knobs, reload, compare pictures
const some = names.find((n) => !/seed|time|speed|size/i.test(n));
await reach(some);
await p.locator(`.knob[aria-label="${some}"]`).focus();
for (let i = 0; i < 9; i++) await p.keyboard.press("ArrowUp");
await wait(700);
const url = p.url();
const q = await ctx.newPage();
watch(q, "link");
await q.goto(url);
await q.waitForSelector(".knob");
await q.waitForTimeout(500);
// Only the picture: the toolbar over it differs, one page has a knob focused.
const style =
  "main > :not(canvas), main > :not(canvas) * { visibility: hidden !important }";
const [A, B] = [
  await p.locator("main > canvas").screenshot({ style }),
  await q.locator("main > canvas").screenshot({ style }),
];
console.log(
  "link:",
  new URL(url).search,
  "same picture:",
  Buffer.compare(A, B) === 0,
);
// exports
await q.getByRole("button", { name: "export" }).click();
const grab = async (size, kind, ms) => {
  await q.locator(`input[value="${size}"]`).check();
  const t = Date.now();
  const [d] = await Promise.all([
    q.waitForEvent("download", { timeout: ms }),
    q.getByRole("button", { name: kind }).click(),
  ]);
  const f = F + id + "-" + size + (kind === "image" ? ".png" : ".mp4");
  await d.saveAs(f);
  console.log(
    d.suggestedFilename(),
    statSync(f).size,
    "bytes",
    Date.now() - t,
    "ms",
  );
};
await grab("3840x2160", "image", 60000);
if (!process.argv.includes("no-video"))
  await grab("1920x1080", "video", 280000).catch((e) =>
    console.log("video", String(e).slice(0, 200)),
  );
const m = await b.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
});
watch(m, "phone");
await m.goto(`${URL_BASE}/optics/${id}/?play=0`);
await m.waitForSelector(".knob");
await m.waitForTimeout(600);
await m.screenshot({ path: F + id + "-phone.png" });
await b.close();
