/**
 * The contract between the hero's canvas engine and the three treatments.
 *
 * Nothing here is React, and nothing here names a colour: a treatment is a
 * pure function of time and a palette it is handed, and the palette is read
 * out of the CSS cascade (see `palette.ts`). That is the whole trick behind
 * "the hero repaints when you change the theme" — the treatments never learn
 * which theme is on, they just get different strings.
 */

import type { Rgb } from "./contrast";

/** The `--cmp-hero-*` colours a treatment may paint with. */
export type HeroPalette = {
  /** The backdrop. The canvas itself stays transparent, so this is for
   *  treatments that need to know what they are sitting on. */
  bg: string;
  /** Three marks, in the order a treatment should reach for them. */
  ink: readonly [string, string, string];
  glow: string;
  grid: string;
  /**
   * Top and floor of a two-colour wash, for a treatment that paints one.
   * Resolved to channels rather than handed on as strings, so a treatment can
   * fade a colour to *itself* at zero alpha: a canvas gradient to
   * `transparent` passes through black on the way.
   */
  wash: readonly [Rgb, Rgb];
  /**
   * Whether the headline clears its contrast floor on both wash colours. A
   * frame made only of those and the backdrop is a mix of colours that all
   * pass, so it needs no ceiling.
   */
  washSafe: boolean;
  /** `--cmp-hero-stroke-width`, resolved to CSS px. */
  strokeWidth: number;
  /**
   * Whether `bg` is a dark surface, measured rather than assumed — the
   * appearance axis is not the answer, because `brutalist` light and `glass`
   * dark are nothing like each other. A treatment that composites (rather
   * than just draws) needs this to pick a blend mode that adds light on a
   * dark backdrop and removes it on a light one.
   */
  isDark: boolean;
  /**
   * The highest alpha the engine will let the finished frame composite at, so
   * the headline in front of it keeps its contrast whatever the treatment
   * painted. Derived from the hero's own tokens in `contrast.ts`; applied by
   * the engine, so a treatment neither sets it nor has to respect it.
   */
  maxInkAlpha: number;
};

/**
 * Where the pointer is, in the canvas's own CSS pixels.
 *
 * Eased by the engine rather than sampled raw: a `pointermove` stream is
 * jumpy and arrives at its own rate, and a treatment that reads it directly
 * would stutter on a slow frame and teleport after a pause.
 *
 * `strength` is the knob a treatment should actually reach for. It is 0 when
 * there is no pointer — never moved, left the window, a touch device, a
 * poster — and rises to 1 while one is present, so the same code covers "no
 * mouse" and "mouse just left" without a treatment testing for either. At
 * `strength` 0 the coordinates are the canvas centre, so a treatment that
 * forgets to scale by it degrades to something centred rather than something
 * stuck in a corner.
 */
export type HeroPointer = {
  x: number;
  y: number;
  strength: number;
};

export type HeroFrame = {
  ctx: CanvasRenderingContext2D;
  /** Eased pointer position; see `HeroPointer`. */
  pointer: HeroPointer;
  /** CSS pixels — the context is pre-scaled by the device pixel ratio. */
  width: number;
  height: number;
  /** Seconds since the treatment started drawing. */
  time: number;
  /** Seconds since the previous frame, clamped so a backgrounded tab does not
   *  teleport everything on the first frame back. */
  dt: number;
  palette: HeroPalette;
};

export type HeroRenderer = {
  /** Called on mount and on every resize, in CSS pixels. */
  resize?(width: number, height: number): void;
  draw(frame: HeroFrame): void;
};

import type { TreatmentId } from "./ids";

/**
 * A treatment's knobs.
 *
 * Numbers and booleans only, deliberately. These are read out of a per-theme
 * map and shown in `/lab`, so every one of them has to be inspectable and
 * interpolatable without a treatment-specific editor — the moment a knob is a
 * function or a colour, the map stops being something you can read and tune.
 * Colour never belongs here anyway: it comes from the palette.
 */
export type TreatmentOptions = Record<string, number | boolean>;

export type Treatment<O extends TreatmentOptions = TreatmentOptions> = {
  id: TreatmentId;
  label: string;
  /** One line, shown in `/lab` next to the canvas. */
  blurb: string;
  /**
   * The complete, defaulted option set.
   *
   * Stated as a field rather than as `??` fallbacks inside `create`, so
   * `create` is always handed a whole object and can never disagree with a
   * per-theme override about what a missing knob means. That disagreement is
   * exactly what a `create(opts?: Partial<O>)` signature invites.
   */
  defaults: O;
  /**
   * Set when every pixel the treatment paints is a source-over mix of the two
   * wash colours, which is what lets the engine skip the alpha ceiling when
   * `washSafe` says those colours are legible on their own.
   */
  washOnly?: boolean;
  create(options: O): HeroRenderer;
};
