/**
 * Per-theme tuning for the treatment a theme is paired with.
 *
 * Lives in the lazy half of the hero, not beside `THEME_TREATMENT` in
 * `lib/theme/presets`: this needs `OptionsFor`, which needs the registry,
 * which pulls every treatment into whatever chunk imports it. The pairing
 * stays eager because `HeroBackdrop` has to name a treatment before the
 * registry arrives; the knobs can wait.
 *
 * Keyed on the *pair* rather than folded into `THEME_TREATMENT`, so the `/lab`
 * matrix stays honest: every cell previews what that theme and that treatment
 * really paint together, including the combinations no theme currently ships.
 */
import type { Theme } from "../../tokens/generated/tokens";
import type { TreatmentId } from "./ids";
import { treatmentById, type OptionsFor } from "./treatments";
import type { TreatmentOptions } from "./types";

/**
 * Distributed over `TreatmentId` on purpose. The obvious spelling,
 * `Partial<Record<TreatmentId, Partial<OptionsFor<TreatmentId>>>>`, resolves
 * `OptionsFor<TreatmentId>` to a *union* of every treatment's options, and a
 * `Partial` of a union accepts a key from any member — `scanline: { bands: 3 }`
 * would compile, silently doing nothing. Mapping over the ids instead keeps
 * each key bound to its own treatment's knobs.
 */
export type ThemeOptions = { [I in TreatmentId]?: Partial<OptionsFor<I>> };

/**
 * Sparse, and mostly empty by design. A treatment's own `defaults` are the
 * considered values; an entry here is a claim that *this theme* needs
 * something different, and every one of them should be explainable.
 */
export const THEME_OPTIONS: Record<Theme, ThemeOptions> = {
  violet: {},
  slate: {},

  /**
   * slab is brutalist's treatment, turned down.
   *
   * What made it tiring was never the blocks, it was the beat: the whole
   * field changes at once on `floor(time / beat)`, and at full strength that
   * is a hard cut across the entire backdrop twice a second. Both knobs
   * address the jump rather than the look — `intensity` shrinks how far the
   * frame travels when it changes, `beat` makes it change half as often —
   * so the composition keeps the hard edges that are the point.
   *
   * The lattice entry stays because the options are keyed on the *pair*, not
   * on what a theme currently ships: it is what the matrix's brutalist x
   * lattice cell previews, and dropping it would make that cell a lie.
   */
  brutalist: {
    slab: { intensity: 0.5, beat: 1.1 },
    lattice: { spacing: 76, amplitude: 14, speed: 0.55 },
  },

  terminal: {},
  solar: {},
  meridian: {},
  linen: {},

  /**
   * caustics at its defaults is three sine fields with a high threshold,
   * which crops the field down to a few fat crests — soft shapes rather than
   * the fine interference the treatment is named for. glass is the theme
   * that can carry the busier version, so it gets more fields, a tighter
   * spatial frequency and a much lower threshold, which is what actually
   * controls the detail: it decides how much of the range lights up at all.
   *
   * `downscale` 3 rather than 4 because the extra fields are wasted if the
   * field is then resampled coarsely enough to blur them back together. It
   * is the one knob here with a real cost: 1.8x the pixels of the default,
   * and the bands multiply on top of that. Measured at 9.4ms a frame on a
   * 1024x800 hero before the field was made separable — more than half a
   * 60fps budget spent on sine, which is what it looked like. It is well
   * under a millisecond now, but this entry is still the expensive one.
   */
  glass: {
    caustics: { bands: 5, frequency: 0.11, threshold: 0.18, downscale: 3 },
  },
};

/**
 * The options a given theme/treatment pair actually runs with: the
 * treatment's defaults, overridden by anything the theme has an opinion
 * about. Returns `undefined` for an unknown id so the caller falls through to
 * the same default treatment it would have anyway.
 */
export function resolveOptions(
  theme: Theme,
  id: TreatmentId
): TreatmentOptions | undefined {
  const treatment = treatmentById(id);
  if (!treatment) return undefined;
  const override = THEME_OPTIONS[theme]?.[id];
  return { ...treatment.defaults, ...(override as TreatmentOptions) };
}
