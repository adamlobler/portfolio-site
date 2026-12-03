"use client";

import { useState } from "react";

import HeroCanvas from "./HeroCanvas";
import { readPalette } from "../../lib/hero/palette";
import { THEME_TREATMENT } from "../../lib/theme/presets";
import { usePrefersReducedMotion } from "../../lib/theme/motion";
import { TREATMENT_IDS, type TreatmentId } from "../../lib/hero/ids";
import { treatmentById } from "../../lib/hero/treatments";
import { useAxes } from "../../lib/theme/store";
import {
  axisAttributes,
  THEMES,
  type AxisSelection,
  type Theme,
} from "../../tokens/generated/tokens";

/**
 * Every theme against every treatment, so the pairing is chosen by eye.
 *
 * A description cannot settle whether `slab` belongs to `brutalist` — the
 * colours, the stroke width and the measured `isDark` that decides the blend
 * mode all come from the theme, so the same code is a different animation in
 * each row. The map in `lib/theme/presets` is edited from what this grid
 * shows, not the other way round.
 *
 * One row animates at a time. Forty-two live engines would measure the
 * browser rather than the treatments, and the bench below already owns the
 * cost question; this grid owns the looks question, and a poster answers it.
 */
const POSTER = { steps: 150, dt: 1 / 60 };

export default function ThemeMatrix() {
  const reduced = usePrefersReducedMotion();
  /**
   * A cell overrides the theme and inherits the other three axes, so the
   * controls above still drive the whole grid at once.
   *
   * All four have to be *written out* on the cell, not just the theme: the
   * semantic sheet is keyed on compound selectors like
   * `[data-theme="violet"][data-appearance="dark"]`, so a cell carrying
   * `data-theme` alone matches none of them and silently keeps the page's
   * values — the grid paints, looks plausible, and compares six copies of one
   * theme.
   */
  const axes = useAxes() as AxisSelection;
  const [live, setLive] = useState<Theme | null>(null);
  const [lying, setLying] = useState(false);

  /**
   * The failure mode this grid has that a normal page does not: if
   * `data-cmp-scope` stops matching, every cell silently resolves the page's
   * own theme and the grid looks completely plausible while comparing six
   * copies of one theme. So it checks itself — two rows whose ink is equal
   * means the nesting broke.
   *
   * It compares `ink`, not `bg`: five of the six themes have a `#000000`
   * canvas background in dark appearance, so a `bg` check would cry wolf on a
   * correct grid.
   */
  const check = (node: HTMLElement | null, theme: Theme) => {
    if (!node || theme !== "terminal") return;
    const other = node
      .closest("[data-matrix]")
      ?.querySelector<HTMLElement>('[data-row="violet"]');
    if (!other) return;
    const a = readPalette(node);
    const b = readPalette(other);
    setLying(a.ink[0] === b.ink[0]);
  };

  return (
    <section className="flex flex-col gap-stack-lg" data-matrix>
      {lying ? (
        <p className="text-body2 text-content-primary">
          <strong>This grid is lying.</strong> Two rows resolved the same ink,
          which means <code>[data-cmp-scope]</code> is not matching and every
          cell is painting the page&rsquo;s own theme.
        </p>
      ) : null}

      <div className="hero-matrix">
        <div className="hero-matrix__head" aria-hidden>
          <span />
          {TREATMENT_IDS.map((id) => (
            <span key={id} className="hero-matrix__label">
              {treatmentById(id)?.label ?? id}
            </span>
          ))}
        </div>

        {THEMES.map(({ id: theme, description }) => {
          const paired = THEME_TREATMENT[theme];
          const isLive = !reduced && live === theme;

          return (
            <div key={theme} className="hero-matrix__row">
              <div className="hero-matrix__theme">
                <button
                  type="button"
                  className="button button--secondary button--sm"
                  onClick={() => setLive(isLive ? null : theme)}
                  disabled={reduced}
                  aria-pressed={isLive}
                >
                  {theme}
                </button>
                <p className="text-caption text-content-muted">{description}</p>
              </div>

              {TREATMENT_IDS.map((id: TreatmentId) => (
                <div
                  key={id}
                  ref={(node) => check(node, theme)}
                  data-row={theme}
                  data-cmp-scope
                  {...axisAttributes({ ...axes, theme })}
                  className={`hero-matrix__cell${
                    paired === id ? " is-paired" : ""
                  }`}
                  title={`${theme} · ${id}`}
                >
                  {/**
                   * `key` on the treatment id as well as the row's live flag:
                   * switching a row between poster and live is a structural
                   * change — `poster` is read once at engine construction —
                   * so the canvas has to be a different element, not the same
                   * one with a new prop.
                   */}
                  <HeroCanvas
                    key={`${id}-${isLive}`}
                    treatmentId={id}
                    theme={theme}
                    poster={isLive ? undefined : POSTER}
                  />
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <p className="text-body2 max-w-prose text-content-muted">
        {reduced
          ? "Every cell is a still: a fixed number of steps rendered once, with no loop installed. You have asked for reduced motion, so no row can be set running."
          : "Every cell is a still until you set its row running. A still is not one frame at an arbitrary time — scanline and caustics carry state between frames, so it is stepped from zero, which also makes each one reproducible."}{" "}
        The outlined cell in each row is the pairing that currently ships.
      </p>
    </section>
  );
}
