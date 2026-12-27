import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ExportDialog } from "../components/ExportDialog";
import {
  backIcon,
  exportIcon,
  linkIcon,
  pauseIcon,
  playIcon,
} from "../hardware/icons";
import { Knob, SmallKnob } from "../hardware/Knob";
import { Glyph, Picker, Window } from "../hardware/Picker";
import {
  Control,
  Divider,
  Key,
  Readout,
  RoundFace,
  SetKey,
  SetPanel,
  Toolbar,
} from "../hardware/Toolbar";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { track } from "../lib/track";
import { exportMp4, exportPng } from "./export";
import {
  createClock,
  drawingSize,
  refreshesPerFrame,
  type Clock,
} from "./playback";
import { createRenderer, type Renderer } from "./renderer";
import { SEED_COUNT, type Control as Setting, type Shader } from "./shader";
import { parseState, SPEED, stateToSearch } from "./state";
import { createPainter, Thumbnail } from "./Thumbnail";
import { wrap, type Range } from "../hardware/turn";

const SEED: Range = {
  min: 0,
  max: SEED_COUNT,
  step: 1,
  endless: true,
  // One mark for each seed, fifty turns for all of them.
  perTurn: 20,
};

/** The one control that follows every played frame. */
function TimeControl({
  clock,
  loopSeconds,
  playing,
  onGrab,
}: {
  clock: Clock;
  loopSeconds: number;
  playing: boolean;
  onGrab: () => void;
}) {
  const time = useSyncExternalStore(clock.subscribe, clock.now);
  const range = useMemo<Range>(
    () => ({
      min: 0,
      max: loopSeconds,
      step: 0.01,
      endless: true,
    }),
    [loopSeconds],
  );
  return (
    <Control label={<Readout label="time" value={time.toFixed(2)} />}>
      <Knob
        label="Time"
        value={time}
        range={range}
        // Constant while playing, so screen readers don't read out every frame.
        valueText={playing ? "playing" : `${time.toFixed(2)} seconds`}
        onGrab={onGrab}
        onChange={clock.set}
      />
    </Control>
  );
}

export function Studio({ shader }: { shader: Shader }) {
  const reducedMotion = useReducedMotion();
  const [initial] = useState(() =>
    parseState(location.search, shader, reducedMotion),
  );
  const [seed, setSeed] = useState(initial.seed);
  const [clock] = useState(() => createClock(initial.time));
  const [playing, setPlaying] = useState(initial.playing);
  const [speed, setSpeed] = useState(initial.speed);
  const [tweaks, setTweaks] = useState(initial.tweaks);

  // The seed sets every control, and tweaks override it.
  const uniforms = useMemo(() => {
    const all = shader.variation(seed);
    for (const { name, uniform } of shader.controls) {
      if (name in tweaks) all[uniform] = tweaks[name];
    }
    return all;
  }, [shader, seed, tweaks]);
  const changeSeed = (next: number) => {
    setSeed(next);
    setTweaks({});
  };

  // Turning the setting on stops a loop that is already playing.
  useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  // Read by the renderer, which draws without waiting for React.
  const uniformsRef = useRef(uniforms);
  const redrawRef = useRef(() => {});

  useEffect(() => {
    const canvas = canvasRef.current!;
    let renderer: Renderer | null = null;
    let still: ReturnType<typeof setTimeout>;
    const draw = () => {
      renderer?.draw(uniformsRef.current, clock.now());
      if (!shader.polished) return;
      // Once nothing has moved for a moment, there is time for finer edges.
      clearTimeout(still);
      still = setTimeout(() => {
        renderer?.draw(uniformsRef.current, clock.now(), true);
      }, 200);
    };
    const start = () => {
      renderer = createRenderer(canvas, shader);
      setFailed(!renderer);
      draw();
    };
    redrawRef.current = draw;
    const unsubscribe = clock.subscribe(draw);
    // Without preventDefault the browser never restores the context.
    const onLost = (e: Event) => e.preventDefault();
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", start);
    const observer = new ResizeObserver(([entry]) => {
      const dpr = window.devicePixelRatio || 1;
      // The exact size where the browser gives it. A rounded one is a pixel off
      // at fractional zoom levels, which blurs the finest lines.
      const exact = entry.devicePixelContentBoxSize?.[0];
      const size = drawingSize(
        exact?.inlineSize ?? canvas.clientWidth * dpr,
        exact?.blockSize ?? canvas.clientHeight * dpr,
        dpr,
      );
      canvas.width = size.width;
      canvas.height = size.height;
      // Resizing cleared it, so draw before the browser shows it.
      draw();
    });
    start();
    try {
      observer.observe(canvas, { box: "device-pixel-content-box" });
    } catch {
      observer.observe(canvas); // Safari
    }
    return () => {
      observer.disconnect();
      clearTimeout(still);
      unsubscribe();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", start);
      renderer?.destroy();
      renderer = null;
    };
  }, [shader, clock]);

  useEffect(() => {
    uniformsRef.current = uniforms;
    redrawRef.current();
  }, [uniforms]);

  useEffect(() => {
    if (!playing) return;
    let refreshed = performance.now();
    let drawn = refreshed;
    let interval = 1000 / 60;
    let waited = 0;
    let id = requestAnimationFrame(function refresh(now) {
      id = requestAnimationFrame(refresh);
      // Averaged, because single refreshes are reported unevenly.
      interval += (Math.min(now - refreshed, 50) - interval) * 0.1;
      refreshed = now;
      if (++waited < refreshesPerFrame(interval)) return;
      waited = 0;
      // Capped, so coming back to a hidden tab continues instead of jumping.
      const seconds = Math.min(Math.max(now - drawn, 0) / 1000, 0.1);
      drawn = now;
      clock.set(wrap(clock.now() + seconds * 2 ** speed, shader.loopSeconds));
    });
    return () => cancelAnimationFrame(id);
  }, [playing, shader, speed, clock]);

  const link = () =>
    stateToSearch({ seed, time: clock.now(), playing, speed, tweaks });
  // The address bar follows the controls, but not every played frame. Delayed
  // because Safari throws after 100 replaceState calls in 30 seconds.
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const save = () => {
      clearTimeout(id);
      id = setTimeout(() => history.replaceState(null, "", link()), 400);
    };
    save();
    const unsubscribe = playing ? undefined : clock.subscribe(save);
    return () => {
      clearTimeout(id);
      unsubscribe?.();
    };
  }, [seed, playing, speed, tweaks, clock]);

  const [copied, setCopied] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(id);
  }, [copied]);
  const copyLink = async () => {
    track("optics-copy-link", { shader: shader.id, seed });
    history.replaceState(null, "", link());
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  };

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pause = () => setPlaying(false);

  const panelId = useId();
  const [openSet, setOpenSet] = useState<string | null>(null);
  const setOf = ({ set, preview, name }: Setting) => set ?? (preview && name);
  const inSet = (name?: string) =>
    shader.controls.filter((control) => setOf(control) === name);
  const loose = inSet();
  const sets = [...new Set(shader.controls.flatMap((c) => setOf(c) ?? []))];
  const [paint] = useState(() => createPainter(shader, clock.now));
  const faceOf = ({ preview, uniform }: Setting, value: number) =>
    typeof preview === "function" ? (
      <Glyph path={preview(value)} />
    ) : (
      <Thumbnail paint={paint} uniforms={{ ...uniforms, [uniform]: value }} />
    );
  const pickerFor = (control: Setting) => {
    const { name, uniform, format, min, max, step, major = step } = control;
    return (
      <Picker
        label={name}
        value={uniforms[uniform]}
        choices={Array.from({ length: (max - min) / major + 1 }, (_, i) => {
          const value = min + i * major;
          return { value, name: format(value), face: faceOf(control, value) };
        })}
        onChange={(next) => setTweaks((t) => ({ ...t, [name]: next }))}
      />
    );
  };
  const controlFor = (control: Setting) => {
    const { name, uniform, format, preview } = control;
    const value = uniforms[uniform];
    return (
      <Control
        key={name}
        label={<Readout label={name} value={format(value)} />}
      >
        {preview ? (
          pickerFor(control)
        ) : (
          <Knob
            label={name}
            value={value}
            range={control}
            valueText={format(value)}
            onChange={(next) => setTweaks((t) => ({ ...t, [name]: next }))}
            // Back to what the seed set.
            onReset={() => setTweaks(({ [name]: _, ...others }) => others)}
          />
        )}
      </Control>
    );
  };

  const seedKnob = (
    <Control
      label={
        <label className="flex items-baseline gap-1.5">
          seed
          <input
            type="text"
            inputMode="numeric"
            value={seed}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              // The last three digits typed, so it can never leave 0-999.
              const digits = e.currentTarget.value.replace(/\D/g, "");
              changeSeed(Number(digits.slice(-3)));
            }}
            className="w-9 border-b border-text/25 bg-transparent text-center font-mono text-text tabular-nums"
          />
        </label>
      }
    >
      <Knob label="Seed" value={seed} range={SEED} onChange={changeSeed} />
    </Control>
  );

  const speedText = `${(2 ** speed).toFixed(2)}×`;

  return (
    <main className="fixed inset-0 overflow-hidden bg-black">
      <h1 className="sr-only">{shader.name}</h1>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={shader.alt}
        className="block h-full w-full"
        onPointerDown={() => setOpenSet(null)}
      />
      {failed && (
        <p
          role="alert"
          className="absolute inset-0 grid place-content-center px-6 text-center text-muted"
        >
          This browser can't run WebGL, so there is nothing to show here.
        </p>
      )}

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col-reverse items-center gap-3 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]"
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !openSet) return;
          // The focus may be on a knob that goes away with the panel.
          e.currentTarget
            .querySelector<HTMLElement>('[aria-expanded="true"]')
            ?.focus();
          setOpenSet(null);
        }}
      >
        <Toolbar
          className="min-[959px]:[--key-space:1rem]"
          keys={
            <>
              <Key
                icon={playing ? pauseIcon : playIcon}
                lit={playing}
                disabled={failed}
                onClick={() => setPlaying(!playing)}
              >
                {playing ? "pause" : "play"}
              </Key>
              <Key icon={linkIcon} lit={copied === "copied"} onClick={copyLink}>
                {copied ?? "copy link"}
              </Key>
              <Key
                icon={exportIcon}
                disabled={failed}
                onClick={() => {
                  // The export is the moment on screen, so it has to hold still.
                  pause();
                  dialogRef.current?.showModal();
                }}
              >
                export
              </Key>
            </>
          }
        >
          <a href="/optics/" aria-label="back to the list" className="round">
            <Control label="back">
              <RoundFace icon={backIcon} />
            </Control>
          </a>
          <Divider />
          {seedKnob}
          {sets.map((name) => {
            const [first, ...others] = inSet(name);
            const alone = !others.length;
            return (
              <SetKey
                key={name}
                label={
                  alone ? (
                    <Readout
                      label={name}
                      value={first.format(uniforms[first.uniform])}
                    />
                  ) : (
                    name
                  )
                }
                panel={panelId}
                open={name === openSet}
                onClick={() => setOpenSet(name === openSet ? null : name)}
              >
                {[first, ...others].map((control) => {
                  const value = uniforms[control.uniform];
                  return control.preview ? (
                    <Window key={control.name}>{faceOf(control, value)}</Window>
                  ) : (
                    <SmallKnob
                      key={control.name}
                      value={value}
                      range={control}
                    />
                  );
                })}
              </SetKey>
            );
          })}
          {sets.length > 0 && <Divider />}
          <TimeControl
            clock={clock}
            loopSeconds={shader.loopSeconds}
            playing={playing}
            onGrab={pause}
          />
          <Control label={<Readout label="speed" value={speedText} />}>
            <Knob
              label="Speed"
              value={speed}
              range={SPEED}
              valueText={speedText}
              onChange={setSpeed}
              onReset={() => setSpeed(0)}
            />
          </Control>
          {loose.map(controlFor)}
        </Toolbar>
        {/* After the bar, so that Tab gets here from its key, but shown above. */}
        {openSet && (
          <SetPanel key={openSet} id={panelId} name={openSet}>
            {/* The key of a picker on its own already has its label. */}
            {inSet(openSet).length === 1
              ? pickerFor(inSet(openSet)[0])
              : inSet(openSet).map(controlFor)}
          </SetPanel>
        )}
      </div>

      <ExportDialog
        ref={dialogRef}
        title={`Export this ${shader.name.toLowerCase()}`}
        note={`Square and Phone frame the picture differently from your screen. The video is one full loop, ${(shader.loopSeconds / 2 ** speed).toFixed(1)} seconds at the current speed.`}
        onExport={(kind, size, onProgress) => {
          track("optics-export", {
            shader: shader.id,
            kind,
            seed,
            size: `${size.width}x${size.height}`,
          });
          const picture = { shader, seed, uniforms, time: clock.now() };
          return kind === "image"
            ? exportPng(picture, size)
            : exportMp4(picture, size, speed, onProgress);
        }}
      />
    </main>
  );
}
