"use client";

import dynamic from "next/dynamic";

import { useTreatmentChoice } from "../../lib/hero/choice";
import { THEME_TREATMENT } from "../../lib/theme/presets";
import { useAxes } from "../../lib/theme/store";
import { usePrefersReducedMotion } from "../../lib/theme/motion";
import type { Theme } from "../../tokens/generated/tokens";

/**
 * The client boundary around the hero animation — small on purpose.
 *
 * `ssr: false` keeps the engine, the treatments and the palette reader out of
 * the homepage's first chunk entirely; they arrive after hydration, over the
 * gradient that is already on screen. This file is all that ships eagerly,
 * and all it does is answer one question: does this visitor want motion?
 *
 * It also answers the second: which treatment. An explicit pick from `/lab`
 * wins; with no pick stored, the theme decides, which is why the cookie has to
 * be able to say "no opinion" rather than reporting a default of its own.
 *
 * Reduced motion gets no canvas at all. Not a paused one, not a single static
 * frame — nothing is mounted, nothing is fetched, and the static gradient in
 * `Hero`'s server markup is the hero. That is the honest reading of the
 * preference and it is also the cheapest one.
 */
const HeroCanvas = dynamic(() => import("./HeroCanvas"), { ssr: false });

export default function HeroBackdrop() {
  const reduced = usePrefersReducedMotion();
  const choice = useTreatmentChoice();
  const axes = useAxes();
  if (reduced) return null;
  return (
    <HeroCanvas
      treatmentId={choice ?? THEME_TREATMENT[axes.theme as Theme]}
      theme={axes.theme as Theme}
    />
  );
}
