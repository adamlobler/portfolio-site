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
 * what keeps it honest — a seventh theme added to the manifest is a type error
 * until someone decides what density it wants.
 */

import type { Density, Theme } from "../../tokens/generated/tokens";

export const THEME_DENSITY: Record<Theme, Density> = {
  violet: "comfortable",
  slate: "comfortable",
  brutalist: "compact",
  terminal: "compact",
  solar: "spacious",
  glass: "spacious",
};
