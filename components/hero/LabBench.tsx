"use client";

import { useState } from "react";

import HeroCanvas from "./HeroCanvas";
import { setTreatmentChoice, useTreatmentChoice } from "../../lib/hero/choice";
import type { EngineStats } from "../../lib/hero/engine";
import { TREATMENTS } from "../../lib/hero/treatments";
import AxisPanel from "../playground/AxisPanel";

/**
 * The bench: every candidate hero treatment, running at once, over the same
 * axis controls the playground uses.
 *
 * Running them simultaneously is the point — three independent engines on one
 * page is a harsher test than the homepage will ever be, so a treatment that
 * holds 60fps here holds it there. Each canvas keeps its own `IntersectionObserver`,
 * so scrolling one out of view stops its loop and the others speed up, which
 * is itself worth watching.
 */
export default function LabBench({
  sizes,
}: {
  /** Source bytes per treatment, measured at build time by the page. */
  sizes: Record<string, number>;
}) {
  const [stats, setStats] = useState<Record<string, EngineStats>>({});
  const chosen = useTreatmentChoice();

  return (
    <div className="flex flex-col gap-section">
      {/* The same axis control the playground has, for the same reason: a
          treatment is judged against a palette, and the palette is a flip
          away. It floats over the page rather than sitting above it, so all
          nine canvases keep their room. */}
      <AxisPanel />

      <div className="grid gap-stack-lg lg:grid-cols-2">
        {TREATMENTS.map((treatment) => {
          const measured = stats[treatment.id];
          const shipped = treatment.id === chosen;

          return (
            <article key={treatment.id} className="card gap-stack-sm">
              <header className="flex items-baseline justify-between gap-inline-sm">
                <h2 className="text-h6 text-content-primary">
                  {treatment.label}
                </h2>
                {/**
                 * The pick is a visitor-side preference rather than a code
                 * constant, so choosing here changes the homepage for this
                 * browser with no rebuild — and the button is the state, so
                 * there is no separate "current" badge to drift from it.
                 */}
                {shipped ? (
                  <span className="tag tag--solid">on the homepage</span>
                ) : (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setTreatmentChoice(treatment.id)}
                  >
                    Use on the homepage
                  </button>
                )}
              </header>

              <p className="text-body2 text-content-muted">{treatment.blurb}</p>

              {/* The hero's own backdrop, so each candidate is judged against
                  the gradient it will actually composite onto. */}
              <div className="relative h-72 overflow-hidden rounded-card">
                <div className="hero__backdrop" aria-hidden="true" />
                <HeroCanvas
                  treatmentId={treatment.id}
                  onStats={(next) =>
                    setStats((previous) => ({
                      ...previous,
                      [treatment.id]: next,
                    }))
                  }
                />
              </div>

              <dl className="grid grid-cols-3 gap-inline-sm font-mono text-caption text-content-secondary">
                <div>
                  <dt className="text-content-muted">fps</dt>
                  <dd>{measured ? measured.fps.toFixed(0) : "—"}</dd>
                </div>
                <div>
                  <dt className="text-content-muted">draw</dt>
                  <dd>
                    {measured ? `${measured.frameMs.toFixed(2)} ms` : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-content-muted">source</dt>
                  <dd>{(sizes[treatment.id] / 1024).toFixed(1)} kB</dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </div>
  );
}
