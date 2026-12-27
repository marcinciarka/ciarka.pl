// Runs scripts/check-optics.mjs in a browser
import { open, page } from "./h.mjs";
const b = await open();
const p = await page(b);
p.on("console", (m) => console.log("log:", m.text()));
try {
  await p.evaluate(() => import("/scripts/check-optics.mjs"));
} catch (e) {
  console.log("FAIL", e.message.slice(0, 400));
  process.exitCode = 1;
}
await b.close();
