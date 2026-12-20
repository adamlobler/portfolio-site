/**
 * The hero's contrast floor.
 *
 * The token build already scores `content.primary` on `surface.sunken` and on
 * `surface.base` — the two stops of the hero's gradient — so the headline is
 * guaranteed legible on the backdrop in all 24 colour worlds. The canvas is
 * what breaks that guarantee: it paints arbitrary colour over the pair the
 * gate measured, and nothing about `multiply` or `lighter` stops three
 * overlapping blobs from landing on the headline's own luminance.
 *
 * So the canvas gets a ceiling instead of a correction. Given the backdrop it
 * composites over and the colour of the text in front of it, `inkCeiling`
 * returns the highest alpha at which the canvas may composite such that the
 * result still clears `minRatio` *whatever the canvas painted*. The engine
 * applies it to every treatment, so legibility is a property of the hero
 * rather than something each treatment has to remember.
 *
 * WCAG's ratio rather than APCA here, deliberately: this is a worst-case
 * bound over an unknown colour, not a score of a known pair. The ratio is
 * monotone in luminance, which is what makes "check the two endpoints and you
 * have checked every colour between them" true — the step the whole proof
 * rests on. The pairs this backs onto are still scored with both metrics in
 * `tokens/lib/contrast.mjs`.
 */

export type Rgb = readonly [number, number, number];

/** WCAG relative luminance. Channels are 0–255. */
export function luminance([r, g, b]: Rgb): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

const ratioOf = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** WCAG contrast ratio between two opaque colours. */
export const contrastRatio = (a: Rgb, b: Rgb): number =>
  ratioOf(luminance(a), luminance(b));

/**
 * The worst contrast the text can have once the canvas has painted at `alpha`.
 *
 * Compositing `alpha` of some colour `c` over `backdrop` lands each channel in
 * `[(1 - alpha) * backdrop, (1 - alpha) * backdrop + 255 * alpha]`, and
 * luminance rises with every channel — so the result's luminance is bracketed
 * by the two extremes, canvas-fully-black and canvas-fully-white. The ratio
 * falls off monotonically towards the text's own luminance, which leaves three
 * cases: both extremes above the text, both below, or the text's luminance
 * somewhere in the band — and that last one means some colour the canvas can
 * paint matches the text exactly, so the floor is 1.
 */
function worstRatio(backdrop: Rgb, text: Rgb, alpha: number): number {
  const mix = (c: number) => (1 - alpha) * c;
  const dark = luminance([
    mix(backdrop[0]),
    mix(backdrop[1]),
    mix(backdrop[2]),
  ]);
  const light = luminance([
    mix(backdrop[0]) + 255 * alpha,
    mix(backdrop[1]) + 255 * alpha,
    mix(backdrop[2]) + 255 * alpha,
  ]);
  const ink = luminance(text);
  if (ink >= dark && ink <= light) return 1;
  return Math.min(ratioOf(ink, dark), ratioOf(ink, light));
}

/**
 * The highest alpha the canvas may composite at and still clear `minRatio`.
 *
 * Monotone in `alpha` — widening the band can only bring the extremes closer
 * to the text — so a bisection finds the boundary. Returns 0 when even an
 * invisible canvas cannot save the pair, which means the backdrop and the text
 * were never legible in the first place and the token gate has a bug.
 */
export function inkCeiling(
  backdrop: Rgb,
  text: Rgb,
  minRatio: number,
  steps = 20
): number {
  if (worstRatio(backdrop, text, 1) >= minRatio) return 1;
  if (worstRatio(backdrop, text, 0) < minRatio) return 0;

  let lo = 0;
  let hi = 1;
  for (let i = 0; i < steps; i += 1) {
    const mid = (lo + hi) / 2;
    if (worstRatio(backdrop, text, mid) >= minRatio) lo = mid;
    else hi = mid;
  }
  return lo;
}
