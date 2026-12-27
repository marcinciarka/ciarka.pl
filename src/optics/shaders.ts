import { diffraction } from "./diffraction";
import { kaleidoscope } from "./kaleidoscope";
import { afterglow } from "./afterglow";
import { filament } from "./filament";
import { crystal } from "./crystal";
import { ringshine } from "./ringshine";
import { strata } from "./strata";
import { nave } from "./nave";
import type { Shader } from "./shader";

// To add one: its file here, optics/<id>/index.html, public/optics/<id>.jpg
// (1200 x 630, also the link preview), an entry in optics/index.html (its rows
// are laid out for eight pictures), the page in vite.config.ts and SITE_PATHS.
// shaders.test.ts checks most of it.
export const shaders: Shader[] = [
  diffraction,
  kaleidoscope,
  afterglow,
  filament,
  crystal,
  ringshine,
  strata,
  nave,
];
