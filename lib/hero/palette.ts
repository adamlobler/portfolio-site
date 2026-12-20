"use client";

/**
 * Reading the token layer at runtime.
 *
 * Canvas cannot use a custom property, so the one place on the site where CSS
 * is not enough is this: the hero has to resolve `--cmp-hero-*` itself and
 * re-resolve it whenever an axis moves. It does *not* get its own observer —
 * `lib/theme/store` already watches `<html>`'s `data-*` attributes, and the
 * DOM is the store, so subscribing to that hook is subscribing to the theme.
 *
 * Everything still goes through the token pipeline: these are component
 * tokens, declared in `tokens/component/hero.json`, pointing at semantics like
 * any recipe in `styles/recipes.css`. The canvas is just a consumer that reads
 * them with `getComputedStyle` instead of with `var()`.
 */

import { useEffect, useState } from "react";

import { useAxes } from "../theme/store";
import { contrastRatio, inkCeiling, type Rgb } from "./contrast";
import type { HeroPalette } from "./types";

/** The CSS custom properties the canvas is allowed to know about. */
const VARS = [
  "--cmp-hero-bg",
  "--cmp-hero-bg-accent",
  "--cmp-hero-fg",
  "--cmp-hero-ink-primary",
  "--cmp-hero-ink-secondary",
  "--cmp-hero-ink-tertiary",
  "--cmp-hero-glow",
  "--cmp-hero-grid",
  "--cmp-hero-wash",
  "--cmp-hero-wash-accent",
  "--cmp-hero-stroke-width",
] as const;

/**
 * A token's colour as RGB, composited over the colour it actually sits on.
 *
 * Tokens are `oklch()` and several of them carry alpha, so parsing the string
 * here would mean shipping a colour library; the browser already has a parser
 * and a compositor, and this uses both — fill the backdrop, fill the token
 * over it, read the pixel. The backdrop argument is the whole point: `glass`
 * builds its surfaces out of translucent white and translucent black, so a
 * token measured over nothing (or over a default white) reads as the opposite
 * of what the page shows. That is the bug this signature exists to prevent.
 */
export function readRgb(color: string, under: Rgb): Rgb {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return under;
  ctx.fillStyle = `rgb(${under[0]} ${under[1]} ${under[2]})`;
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

const isDarkColor = (rgb: Rgb): boolean =>
  (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 < 0.5;

/**
 * What the surface stack bottoms out on. The same assumption
 * `tokens/lib/contrast.mjs` flattens against when it scores these pairs at
 * build time, so the ceiling computed here and the gate that checks it are
 * measuring the same colours.
 */
const ROOT: Record<string, Rgb> = {
  light: [255, 255, 255],
  dark: [0, 0, 0],
};

/**
 * The hero headline is `content.primary` on `surface.sunken`, a pair the token
 * build already scores as body text — so the canvas is held to the same bar
 * rather than to the 3:1 that its size would allow. It is the one piece of
 * text on the site whose backdrop *moves*, which is exactly when the stricter
 * threshold earns its keep.
 */
const MIN_RATIO = 4.5;

/** The floor for a theme's own two-colour wash: WCAG's large-text ratio, the
 *  same one the build scores `surface.hero` against. */
const WASH_RATIO = 3;

export function readPalette(element: Element): HeroPalette {
  const style = getComputedStyle(element);
  const read = (name: (typeof VARS)[number]) =>
    style.getPropertyValue(name).trim();

  const bg = read("--cmp-hero-bg");

  /**
   * The gradient's two stops, flattened down the stack they really sit on:
   * `bg-accent` is `surface.base`, `bg` is `surface.sunken` over it, and both
   * end on the page's root. Doing this in order is what makes the numbers
   * below true for `glass`, where every one of those is translucent.
   */
  /**
   * `closest`, not `getAttribute`: this is handed whatever element the canvas
   * is scoped to, and only `<html>` is guaranteed to carry the attribute
   * itself. A matrix cell or a canvas asked directly answered `null` and fell
   * back to light, which flattened every dark palette against white and made
   * `isDark` lie — quietly, since the colours themselves still read fine.
   */
  const root =
    ROOT[
      element.closest("[data-appearance]")?.getAttribute("data-appearance") ??
        ""
    ] ?? ROOT.light;
  const base = readRgb(read("--cmp-hero-bg-accent"), root);
  const sunken = readRgb(bg, base);
  const fgRgb = readRgb(read("--cmp-hero-fg"), base);

  const wash = [
    readRgb(read("--cmp-hero-wash"), sunken),
    readRgb(read("--cmp-hero-wash-accent"), sunken),
  ] as const;

  return {
    wash,
    washSafe: wash.every((rgb) => contrastRatio(rgb, fgRgb) >= WASH_RATIO),
    bg,
    ink: [
      read("--cmp-hero-ink-primary"),
      read("--cmp-hero-ink-secondary"),
      read("--cmp-hero-ink-tertiary"),
    ],
    glow: read("--cmp-hero-glow"),
    grid: read("--cmp-hero-grid"),
    strokeWidth: Math.max(1, parseFloat(read("--cmp-hero-stroke-width")) || 1),
    isDark: isDarkColor(sunken),
    /**
     * Both stops, because the canvas covers all of the gradient and the
     * headline sits over the middle of it: the ceiling has to hold at
     * whichever stop gives the text less room, not at an average of them.
     */
    maxInkAlpha: Math.min(
      inkCeiling(sunken, fgRgb, MIN_RATIO),
      inkCeiling(base, fgRgb, MIN_RATIO)
    ),
  };
}

/**
 * Whether this browser can paint the colours the tokens are written in.
 *
 * The primitives are `oklch()`, which every browser that ships
 * `color-mix()`-era CSS can also parse as a canvas fill — but assigning an
 * unparseable value to `fillStyle` is a *silent no-op*, which would paint the
 * whole hero in whatever colour happened to be set last. So it is checked once
 * and, on a browser that cannot, the canvas never mounts and the static
 * gradient (which is plain CSS, and fine) is what the visitor keeps.
 */
export function canPaint(palette: HeroPalette): boolean {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return false;
  const SENTINEL = "#010203";
  return [palette.bg, ...palette.ink, palette.glow, palette.grid].every(
    (color) => {
      ctx.fillStyle = SENTINEL;
      ctx.fillStyle = color;
      return ctx.fillStyle !== SENTINEL;
    }
  );
}

/**
 * The palette for the axis selection *at `element`*, re-read when any axis
 * moves.
 *
 * Scoped rather than global because `/lab`'s matrix paints six themes on one
 * page: each cell carries its own `data-theme` and `data-cmp-scope`, and the
 * component block is emitted under that attribute too (see `tokens/build.mjs`),
 * so a cell resolves `--cmp-hero-*` in its own context. Passing
 * `document.documentElement` — what the homepage's canvas effectively does
 * through its own wrapper — is still the ordinary case and still correct.
 *
 * It keeps subscribing to `useAxes`, which watches `<html>`: a cell pins the
 * theme but inherits appearance, contrast and density from the page, so the
 * root is still what tells it when to re-read.
 */
export function useHeroPalette(element: Element | null): HeroPalette | null {
  const axes = useAxes();
  const [palette, setPalette] = useState<HeroPalette | null>(null);

  useEffect(() => {
    if (!element) return;
    const next = readPalette(element);
    setPalette(canPaint(next) ? next : null);
  }, [axes, element]);

  return palette;
}
