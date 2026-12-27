// Run in the Vite dev console: await import("/scripts/check-optics.mjs")
import { afterglow } from "../src/optics/afterglow.ts";
import { crystal } from "../src/optics/crystal.ts";
import { diffraction } from "../src/optics/diffraction.ts";
import { filament } from "../src/optics/filament.ts";
import { kaleidoscope } from "../src/optics/kaleidoscope.ts";
import { createRenderer } from "../src/optics/renderer.ts";
import { nave } from "../src/optics/nave.ts";
import { ringshine } from "../src/optics/ringshine.ts";
import { strata } from "../src/optics/strata.ts";

function check(shader, tweaks, inspect) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 500;
  const renderer = createRenderer(canvas, shader);
  if (!renderer) throw Error(`Could not render ${shader.name}`);
  const gl = canvas.getContext("webgl");
  function draw(time, overrides) {
    renderer.draw({ ...shader.variation(0), ...tweaks, ...overrides }, time);
    const pixels = new Uint8Array(500 * 500 * 4);
    gl.readPixels(0, 0, 500, 500, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }
  try {
    const start = draw(0);
    const end = draw(shader.loopSeconds);
    // Rounding can send a ray on a glass edge to the other face. In Strata that
    // changes up to 31 values, depending on the tilt, and a seam of 1 ms over 700.
    if (start.filter((v, i) => Math.abs(v - end[i]) > 2).length > 100)
      throw Error(`${shader.name} loop has a seam`);
    const next = draw(shader.loopSeconds / 4);
    if (!start.some((v, i) => Math.abs(v - next[i]) > 30))
      throw Error(`${shader.name} did not animate`);
    inspect?.(start, next, draw);
  } finally {
    renderer.destroy();
  }
}

check(
  afterglow,
  { uOffset: 0, uHeight: 0.24, uSun: 0.1, uEclipse: 0.5, uWaves: 0 },
  (a, b, draw) => {
    // Shrink the eclipse to expose the sky at the original moon centre.
    // Allow a slight difference from the smaller sun's diffuse halo.
    const sky = draw(0, { uSun: 0.01 });
    const centre = 4 * (500 * 350 + 290);
    if (Math.abs(sky[centre] - a[centre]) > 18)
      throw Error("The moon should match the surrounding sky");
    // Clouds cross the moon, but no animated light should leak through
    // its silhouette into the still reflection below.
    let clouds = false;
    for (let y = 320; y < 380; y++) {
      for (let x = 260; x < 320; x++) {
        const i = 4 * (500 * y + x);
        const reflection = 4 * (500 * (399 - y) + x);
        if (Math.abs(a[i] - b[i]) > 5) clouds = true;
        if (a[reflection] !== b[reflection])
          throw Error(`Light leaked through the moon at ${x}, ${y}`);
      }
    }
    if (!clouds) throw Error("Expected clouds to drift in front of the moon");
    // Still water reflects the rays without the moving clouds or stars.
    // Compare the exposed side with the region just beyond the moon.
    function motion(x, y) {
      let peak = 0;
      for (let j = 0; j < 10; j++) {
        const i = 4 * (500 * (y + j) + x);
        peak = Math.max(peak, Math.abs(a[i] - b[i]));
      }
      return peak;
    }
    if (motion(194, 106) < 3 || motion(338, 10) > 1)
      throw Error("Expected moving rays only on the exposed side");
  },
);
check(filament, { uThreads: 2000, uScale: 1.55 });
check(diffraction, {});
check(crystal, {});
check(ringshine, {});
check(strata, {});
check(nave, {});
// Enough detail to notice a quarter of the picture reflected a pixel off.
check(kaleidoscope, { uMirrors: 6 }, (a) => {
  const whole = { ...kaleidoscope, symmetry: undefined };
  check(whole, { uMirrors: 6 }, (b) => {
    if (a.some((v, i) => Math.abs(v - b[i]) > 2))
      throw Error("The reflected picture differs from the one drawn whole");
  });
});
console.log("Optics checks passed");
