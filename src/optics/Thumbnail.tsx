import { useEffect, useRef } from "react";
import { createRenderer, type Renderer } from "./renderer";
import type { Shader } from "./shader";

const WIDTH = 288;
const HEIGHT = 192;

export type Painter = (
  target: HTMLCanvasElement,
  uniforms: Record<string, number>,
) => void;

/** Draws small pictures of an experiment. They share one hidden renderer, since
 *  browsers cap the number of live ones, and take turns, one in each frame, so
 *  that the large picture keeps moving smoothly. */
export function createPainter(shader: Shader, now: () => number): Painter {
  let source: HTMLCanvasElement | null = null;
  let renderer: Renderer | null = null;
  const waiting = new Map<HTMLCanvasElement, Record<string, number>>();
  const drawNext = () => {
    const [[target, uniforms]] = waiting;
    waiting.delete(target);
    if (waiting.size) requestAnimationFrame(drawNext);
    if (!source) {
      source = document.createElement("canvas");
      source.width = WIDTH;
      source.height = HEIGHT;
      source.addEventListener("webglcontextlost", () => (source = null));
      renderer = createRenderer(source, shader);
    }
    if (!renderer) return;
    renderer.draw(uniforms, now());
    target.getContext("2d")?.drawImage(source, 0, 0);
  };
  return (target, uniforms) => {
    if (!waiting.size) requestAnimationFrame(drawNext);
    waiting.set(target, uniforms);
  };
}

/** A still of the experiment as it would look with these uniforms. */
export function Thumbnail({
  paint,
  uniforms,
}: {
  paint: Painter;
  uniforms: Record<string, number>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // The object is a new one each time, though most often with the same values.
  const look = JSON.stringify(uniforms);
  useEffect(() => paint(ref.current!, JSON.parse(look)), [paint, look]);
  return <canvas ref={ref} width={WIDTH} height={HEIGHT} />;
}
