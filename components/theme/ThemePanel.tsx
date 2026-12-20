"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { SwatchIcon } from "@heroicons/react/24/outline";

import AxisRadioGroup from "./AxisRadioGroup";
import Button from "../ui/Button";
import { useDialog } from "../../lib/a11y/dialog";
import { AXIS_NAMES, type AxisName } from "../../lib/theme/axes";
import { resetAxes, setAxis, useAxes } from "../../lib/theme/store";
import { THEME_DENSITY, THEME_TREATMENT } from "../../lib/theme/presets";
import { setTreatmentChoice } from "../../lib/hero/choice";
import type { Theme } from "../../tokens/generated/tokens";

/**
 * Axes this panel lays out by hand. Anything else in the manifest falls through
 * to the generic group below, so a fifth axis added to `tokens/lib/axes.mjs`
 * shows up here with no edit to this file — the same claim the playground's
 * `AxisControls` makes, and the reason neither control can drift from the CSS.
 */
const COMPOSED: AxisName[] = ["theme", "appearance", "density", "contrast"];

/** The three axes that sit below the grid, each on one row. */
const SEGMENTS: AxisName[] = ["appearance", "density", "contrast"];

/**
 * Shorter visible labels for the segments, so three options fit one row at
 * every density without wrapping or truncating. Only the text shrinks: the
 * button's `aria-label` is still the axis value, so nothing is lost to anyone
 * reading the panel rather than looking at it. An axis with no entry here —
 * the manifest fallback below — shows its values in full.
 */
const ABBREVIATION: Partial<Record<AxisName, Record<string, string>>> = {
  density: { compact: "S", comfortable: "M", spacious: "L" },
};

const shorten = (axis: AxisName) => (value: string) =>
  ABBREVIATION[axis]?.[value] ?? value;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * The navbar theme selector.
 *
 * Picking a theme applies two axes at once — the palette and the density it
 * was designed at — and then gets out of the way: appearance, density and
 * contrast remain three independent controls layered over whatever theme is
 * active. That is the architecture made operable rather than described, which
 * is why this sits in the nav on every page instead of only at `/theming`.
 *
 * There is no local copy of the state. `useAxes` reads `<html>`'s attributes
 * through the same `MutationObserver` store the playground uses, so the two
 * controls are in sync by construction, and a selection made here is already
 * on screen before React re-renders the panel.
 */
export default function ThemePanel({ open, onOpenChange }: Props) {
  const axes = useAxes();

  /**
   * The scrim carries the ref, so focus containment, Escape, the scroll lock
   * and focus restoration all come from the one a11y primitive, and clicking
   * outside the panel is just a click on the element that owns the handler —
   * no document-level listener to install, leak, or race with the trigger.
   */
  const triggerRef = useRef<HTMLButtonElement>(null);

  /**
   * `useDialog` restores focus only while it is still inside the overlay it is
   * closing — a good rule, and one it cannot apply here: the panel leaves with
   * its portal in the same commit, so by the time the cleanup looks, the
   * container is detached and focus has already fallen back to `<body>`. So
   * the restore happens here, with the same guard: hand focus back to the
   * trigger unless it has gone somewhere real in the meantime.
   */
  const close = () => {
    const active = document.activeElement;
    const stray =
      !active || active === document.body || !!ref.current?.contains(active);
    onOpenChange(false);
    if (stray) triggerRef.current?.focus();
  };

  const { ref, onBackdropClick } = useDialog({ open, onClose: () => close() });

  const pickTheme = (value: string) => {
    setAxis("theme", value as Theme);
    setAxis("density", THEME_DENSITY[value as Theme]);
    /**
     * And the hero animation, on the same terms as the density above it:
     * picking a theme states the theme's whole opinion, and `/lab` owns the
     * choice again the moment it is used. So this *overwrites* an earlier
     * `/lab` pick rather than losing to it — the pairing is what the theme
     * means, and a visitor who wants otherwise says so after.
     */
    setTreatmentChoice(THEME_TREATMENT[value as Theme]);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id="theme-switcher"
        onClick={() => (open ? close() : onOpenChange(true))}
        className="inline-flex h-10 w-10 items-center justify-center rounded-control text-content-secondary transition-colors hover:text-content-primary"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="theme-panel"
        title="Theme, density and contrast"
        aria-label="Theme, density and contrast"
      >
        <SwatchIcon className="h-6 w-6" />
      </button>

      {/**
       * Portalled to `<body>`, not left in the nav.
       *
       * `.site-nav` sets `backdrop-filter`, and a backdrop filter makes its
       * element the containing block for `position: fixed` descendants — so a
       * scrim rendered inside the bar would be clipped to the bar's own 83px
       * instead of covering the viewport, and every click below the header
       * would miss the one element that dismisses the panel.
       */}
      {open
        ? createPortal(
            <div ref={ref} onClick={onBackdropClick} className="theme-scrim">
              <div
                id="theme-panel"
                role="dialog"
                aria-modal="true"
                aria-label="Theming"
                aria-describedby="theme-panel-intro"
                className="theme-panel"
              >
                <div className="flex flex-col gap-stack-xs">
                  <h2 className="text-h6 text-content-primary">Theming</h2>
                  <p
                    id="theme-panel-intro"
                    className="text-body2 text-content-secondary"
                  >
                    A multi-dimensional token system lets this site take on
                    different brands without rebuilding.
                  </p>
                </div>

                <div className="theme-group">
                  <span className="theme-group__label">Theme</span>
                  <AxisRadioGroup
                    axis="theme"
                    variant="tile"
                    onPick={pickTheme}
                  >
                    {/**
                     * The swatch, in the theme it offers.
                     *
                     * The wrapper carries that theme's axis attributes, so every
                     * `--sem-*` the chips read resolves inside it: accent, surface
                     * and border colour, but also the theme's radius, its shadow
                     * language and its display face. Nothing is duplicated from
                     * the theme's JSON, and a theme whose colours change in the
                     * token sources changes here on the next build.
                     */}
                    {(value) => (
                      <span
                        className="theme-swatch"
                        data-theme={value}
                        data-appearance={axes.appearance}
                        data-contrast={axes.contrast}
                      >
                        <span className="theme-swatch__chip theme-swatch__chip--accent" />
                        <span className="theme-swatch__chip theme-swatch__chip--surface" />
                        <span
                          className="theme-swatch__chip theme-swatch__chip--specimen"
                          aria-hidden="true"
                        >
                          Aa
                        </span>
                      </span>
                    )}
                  </AxisRadioGroup>
                </div>

                {/**
                 * The hand-composed axes, then anything else the manifest
                 * declares. A fifth axis added to `tokens/lib/axes.mjs` lands
                 * in the fallback row with no edit here, which is what keeps
                 * this panel from drifting away from the stylesheet.
                 */}
                {[
                  ...SEGMENTS,
                  ...AXIS_NAMES.filter((axis) => !COMPOSED.includes(axis)),
                ].map((axis) => (
                  <div key={axis} className="theme-row">
                    <span className="theme-group__label">{axis}</span>
                    <AxisRadioGroup
                      axis={axis}
                      variant="segment"
                      format={shorten(axis)}
                    />
                  </div>
                ))}

                <div className="theme-panel__footer">
                  <Button variant="secondary" size="sm" onClick={resetAxes}>
                    Reset to system
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
