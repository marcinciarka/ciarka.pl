import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/instrument-sans/latin-400.css";
import "@fontsource/instrument-sans/latin-500.css";
import "./index.css";
import App from "./App.tsx";
import { skyViewRequested } from "./lib/skyStore";

// `?view=studio` opens straight into the aurora studio (SkyControls reads the
// attribute as its initial state). Set before the first render so the page
// never flashes in and then fades out. Reduced motion has no live sky to
// show, so it gets the normal page.
if (skyViewRequested(location.search)) {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.dataset.theatre = "";
  } else {
    // Refused: drop `view` so a copied link does not carry it on.
    const url = new URL(location.href);
    url.searchParams.delete("view");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Defer JetBrains Mono until the main thread is idle so ~40 KiB of mono faces
// stay off the critical path. System mono stands in until then (font-display:
// swap on the @fontsource faces).
const loadMono = () => {
  void import("./fontsMono");
};
if (typeof window.requestIdleCallback === "function") {
  window.requestIdleCallback(loadMono, { timeout: 4000 });
} else {
  window.setTimeout(loadMono, 2000);
}
