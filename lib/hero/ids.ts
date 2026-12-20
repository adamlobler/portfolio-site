/**
 * The treatment ids, and nothing else.
 *
 * Split out so the eagerly-loaded half of the hero — the preference store and
 * the client boundary that reads it — can name a treatment without importing
 * one. Pulling the registry in here would drag every treatment into the
 * homepage's first chunk and undo the lazy split (measured: +2 kB on First
 * Load JS). The registry is typed against this list, so an id that exists
 * here with no treatment behind it fails `tsc`.
 *
 * The default treatment is *not* here. It is derived in `lib/theme/presets`
 * from the pairing for the default theme, because two constants that can
 * disagree about the first thing a visitor sees is one constant too many.
 */
export const TREATMENT_IDS = [
  "aurora",
  "drift",
  "lattice",
  "slab",
  "scanline",
  "caustics",
  "rays",
  "curtain",
  "daylight",
] as const;

export type TreatmentId = (typeof TREATMENT_IDS)[number];

export function isTreatmentId(value: unknown): value is TreatmentId {
  return (TREATMENT_IDS as readonly string[]).includes(value as string);
}
