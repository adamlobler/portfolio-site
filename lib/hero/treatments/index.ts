/**
 * The candidate hero treatments.
 *
 * `/lab` renders all of them side by side with an fps readout and writes the
 * visitor's pick to the preference in `lib/hero/choice`; the homepage reads
 * that and falls back to `DEFAULT_TREATMENT_ID`. The map is keyed by
 * `TreatmentId`, so adding an id in `lib/hero/ids.ts` without writing the
 * treatment behind it stops compiling.
 */
import { aurora } from "./aurora";
import { drift } from "./drift";
import { lattice } from "./lattice";
import { slab } from "./slab";
import { scanline } from "./scanline";
import { caustics } from "./caustics";
import { rays } from "./rays";
import { curtain } from "./curtain";
import { daylight } from "./daylight";
import { TREATMENT_IDS, type TreatmentId } from "../ids";
import { DEFAULT_TREATMENT_ID } from "../../theme/presets";
import type { Treatment } from "../types";

/**
 * `satisfies` rather than `: Record<TreatmentId, Treatment>`, and the
 * difference is load-bearing. The annotation would widen every entry to
 * `Treatment<TreatmentOptions>` and throw away which options belong to which
 * treatment, so a per-theme map could hand `lattice` an aurora knob and `tsc`
 * would shrug. `satisfies` keeps each entry's own literal type *and* still
 * fails when an id declared in `ids.ts` has no treatment behind it, which is
 * the ratchet this map existed for in the first place.
 */
const BY_ID = {
  aurora,
  drift,
  lattice,
  slab,
  scanline,
  caustics,
  rays,
  curtain,
  daylight,
} satisfies Record<TreatmentId, Treatment>;

export type TreatmentMap = typeof BY_ID;

/** The option type of one treatment, by id — the key to a per-theme map that
 *  cannot mix up whose knobs are whose. */
export type OptionsFor<I extends TreatmentId> = TreatmentMap[I]["defaults"];

/** In the order `/lab` shows them, which is the order the ids are declared. */
export const TREATMENTS: readonly Treatment[] = TREATMENT_IDS.map(
  (id) => BY_ID[id]
);

export const DEFAULT_TREATMENT: Treatment = BY_ID[DEFAULT_TREATMENT_ID];

export function treatmentById(id: string): Treatment | undefined {
  return (BY_ID as Record<string, Treatment>)[id];
}

export {
  aurora,
  drift,
  lattice,
  slab,
  scanline,
  caustics,
  rays,
  curtain,
  daylight,
};
