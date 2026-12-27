// Renders the opening picture of one experiment to public/optics/<id>.jpg
import { open, page, ROOT } from "./h.mjs";
const [, , id] = process.argv;
const b = await open();
const p = await page(b);
const { writeFileSync } = await import("node:fs");
const d = await p.evaluate(
  (id) => sheet(id, [{ w: 2400, h: 1260 }], 1, false, 0.5, false),
  id,
);
writeFileSync(
  `${ROOT}public/optics/${id}.jpg`,
  Buffer.from(d.split(",")[1], "base64"),
);
await b.close();
