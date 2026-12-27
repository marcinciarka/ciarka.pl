import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/instrument-sans/latin-400.css";
import "@fontsource/instrument-sans/latin-500.css";
import "../fontsMono";
import "../index.css";
import "./page.css";
import { shaders } from "./shaders";
import { Studio } from "./Studio";

// Each shader has its own HTML page, which names it on the root element.
const root = document.getElementById("root")!;
const shader = shaders.find((s) => s.id === root.dataset.shader)!;

createRoot(root).render(
  <StrictMode>
    <Studio shader={shader} />
  </StrictMode>,
);
