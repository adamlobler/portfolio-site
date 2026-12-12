"use client";

import { useEffect, useRef, useState } from "react";

import {
  createEngine,
  type Engine,
  type EngineStats,
} from "../../lib/hero/engine";
import { useHeroPalette } from "../../lib/hero/palette";
import type { TreatmentOptions } from "../../lib/hero/types";
import { DEFAULT_TREATMENT, treatmentById } from "../../lib/hero/treatments";
import { resolveOptions } from "../../lib/hero/options";
import { isTreatmentId } from "../../lib/hero/ids";
import type { Theme } from "../../tokens/generated/tokens";

/**
 * The canvas, and only the canvas.
 *
 * It is never on the critical path: `HeroBackdrop` loads it with
 * `next/dynamic` after hydration, the headline is server markup that does not
 * wait for it, and the static gradient it fades in over is already painted.
 * If this chunk never arrives — JS off, a network failure, a browser that
 * cannot parse `oklch()` — the hero is the gradient, which is the same tokens.
 *
 * The engine is created once per treatment and kept across theme changes:
 * `setPalette` hands it new colours mid-flight, so switching themes
 * *recolours* the running animation rather than restarting it.
 */
export default function HeroCanvas({
  treatmentId,
  theme,
  options,
  active = true,
  poster,
  className,
  onStats,
}: {
  treatmentId?: string;
  /**
   * Whose tuning to apply. Passed in rather than read off the DOM because the
   * matrix previews a theme per *cell*, and a cell's theme is not the page's.
   * `options` overrides it outright, for a caller driving knobs directly.
   */
  theme?: Theme;
  /** Overrides the per-theme tuning entirely; merged with no defaults. */
  options?: TreatmentOptions;
  /** False parks the loop without tearing the engine down. */
  active?: boolean;
  /** Paint a fixed number of steps once, instead of animating. */
  poster?: { steps: number; dt: number };
  className?: string;
  onStats?: (stats: EngineStats) => void;
}) {
  /**
   * The canvas node in state rather than a ref alone, because it is also the
   * element the palette is read *from*: custom properties inherit, so a canvas
   * inside a `data-cmp-scope` cell resolves that cell's theme, and one on the
   * page resolves the page's. A ref would not re-render when the node arrives,
   * so the first palette read would find nothing.
   */
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const palette = useHeroPalette(canvas);
  const [painted, setPainted] = useState(false);

  // Kept in a ref so a new callback identity cannot tear the engine down.
  const statsRef = useRef(onStats);
  statsRef.current = onStats;

  /**
   * Options are read through a ref and keyed on their *contents*, not their
   * identity: a caller that builds `{...defaults, ...overrides}` inline hands
   * us a new object every render, and depending on that would rebuild the
   * engine on every render instead of when a knob actually moves.
   */

  /**
   * Both read at construction only. `active` is then driven through
   * `setActive` so toggling a row does not rebuild seven engines, and
   * `poster` is structural — a cell is a poster or it is not.
   */
  const activeRef = useRef(active);
  activeRef.current = active;
  const posterRef = useRef(poster);
  posterRef.current = poster;

  /**
   * The treatment the engine is *running*, which lags the requested one by
   * one fade.
   *
   * Picking a theme now swaps the treatment, and a swap is a teardown and a
   * rebuild rather than the mid-flight recolour a theme change used to be. If
   * the new engine were built in the same commit that cleared `is-painted`,
   * both opacity changes would land together and the transition would never
   * run — a flash, not a fade. So the canvas fades out first, and the rebuild
   * waits for it, over the static gradient that is always underneath.
   */
  const [running, setRunning] = useState(treatmentId);

  useEffect(() => {
    if (treatmentId === running) return;
    if (!canvas) {
      setRunning(treatmentId);
      return;
    }
    setPainted(false);
    // The duration is the token's, read off the element, so this cannot drift
    // from `--cmp-hero-duration` the way a hard-coded number would.
    const seconds = parseFloat(
      getComputedStyle(canvas).transitionDuration || "0"
    );
    const timer = window.setTimeout(
      () => setRunning(treatmentId),
      Number.isFinite(seconds) ? seconds * 1000 : 0
    );
    return () => window.clearTimeout(timer);
  }, [treatmentId, running, canvas]);

  const treatment =
    (running ? treatmentById(running) : undefined) ?? DEFAULT_TREATMENT;

  const resolved =
    options ??
    (theme && running && isTreatmentId(running)
      ? resolveOptions(theme, running)
      : undefined);
  const optionsRef = useRef(resolved);
  optionsRef.current = resolved;
  const optionsKey = JSON.stringify(resolved ?? null);

  /**
   * The palette the engine is *built* with, versus the palette it is *given*:
   * the first effect only re-runs when the treatment changes or when a palette
   * becomes available at all, and the second pushes every later change into
   * the running engine.
   */
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const engineRef = useRef<Engine | null>(null);
  const ready = palette !== null;

  useEffect(() => {
    const initial = paletteRef.current;
    if (!canvas || !initial) return;

    const engine = createEngine({
      canvas,
      treatment,
      options: optionsRef.current,
      active: activeRef.current,
      poster: posterRef.current,
      palette: initial,
      onFirstFrame: () => setPainted(true),
      onStats: (stats) => statsRef.current?.(stats),
    });
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
      setPainted(false);
    };
  }, [canvas, treatment, optionsKey, ready]);

  useEffect(() => {
    if (palette) engineRef.current?.setPalette(palette);
  }, [palette]);

  useEffect(() => {
    engineRef.current?.setActive(active);
  }, [active]);

  return (
    <canvas
      ref={setCanvas}
      aria-hidden="true"
      /* Which treatment is on screen, for `/lab` and for answering "why does
         this theme look like that" without instrumenting the engine. */
      data-treatment={treatment.id}
      className={`hero__canvas${painted ? " is-painted" : ""}${
        className ? ` ${className}` : ""
      }`}
    />
  );
}
