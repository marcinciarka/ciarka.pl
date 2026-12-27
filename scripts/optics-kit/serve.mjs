// The dev server the other scripts talk to. Apart from npm run dev, so that both
// can run at once.
import { createServer } from "vite";
import { ROOT } from "./h.mjs";

const server = await createServer({
  root: ROOT,
  configFile: ROOT + "vite.config.ts",
  cacheDir: ROOT + "node_modules/.vite-optics-kit",
  server: { port: 5287, strictPort: true, hmr: false },
});
await server.listen();
console.log("up");
