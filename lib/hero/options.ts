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
  brutalist: {},
  terminal: {},
  solar: {},
  glass: {},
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
