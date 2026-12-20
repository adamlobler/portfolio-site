/**
 * Which density each theme was designed at.
 *
 * The axes stay independent — this is a *starting point*, not a coupling. The
 * panel applies both values when a theme is picked, and the density control
 * right below it still owns the axis afterwards, so any theme can be had at
 * any density.
 *
 * It lives here rather than in `tokens/lib/axes.mjs` because it is an
 * editorial pairing, not a structural fact: the token build has no business
 * knowing that brutalist reads better tight. The `Record<Theme, Density>` is
 * what keeps it honest — a new theme added to the manifest is a type error
 * until someone decides what density it wants.
 */

import type { Density, Theme } from "../../tokens/generated/tokens";
import type { TreatmentId } from "../hero/ids";
import { AXIS_DEFAULTS } from "./axes";

export const THEME_DENSITY: Record<Theme, Density> = {
  violet: "comfortable",
  slate: "comfortable",
  brutalist: "spacious",
  terminal: "compact",
  solar: "spacious",
  glass: "comfortable",
  meridian: "comfortable",
  linen: "spacious",
};

/**
 * Which hero animation each theme reaches for.
 *
 * The same kind of editorial pairing as `THEME_DENSITY` above, applied the
 * same way: picking a theme writes it, and `/lab` owns the choice again the
 * moment it is used. A theme is a whole visual argument — `brutalist` is hard
 * edges and no easing, `glass` is refraction — and soft blobs behind every one
 * was the one place that argument stopped being made.
 *
 * It imports `TreatmentId` from `lib/hero/ids` and nothing else, so this file
 * stays in the eagerly-loaded half: naming a treatment must not drag the
 * registry, and with it all the treatments, into the homepage's first chunk.
 *
 * Provisional. These are first guesses to be judged in `/lab`'s matrix, not
 * conclusions.
 */
export const THEME_TREATMENT: Record<Theme, TreatmentId> = {
  violet: "aurora",
  slate: "lattice",
  brutalist: "slab",
  terminal: "scanline",
  solar: "rays",
  glass: "caustics",
  meridian: "curtain",
  linen: "daylight",
};

/**
 * What a visitor sees before any of this has an opinion.
 *
 * Derived rather than restated: two constants that can disagree about the
 * first thing a visitor sees is one constant too many, and this one used to
 * live in `lib/hero/ids` where it could drift from the pairing above.
 */
export const DEFAULT_TREATMENT_ID: TreatmentId =
  THEME_TREATMENT[AXIS_DEFAULTS.theme as Theme];
