"use client";

import { useState } from "react";
import { AdjustmentsHorizontalIcon } from "@heroicons/react/24/outline";

import AxisRadioGroup from "../theme/AxisRadioGroup";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { AXES, AXIS_NAMES, type AxisName } from "../../lib/theme/axes";
import { resetAxes, setAxis, useAxes } from "../../lib/theme/store";
import { THEME_DENSITY, THEME_TREATMENT } from "../../lib/theme/presets";
import { setTreatmentChoice } from "../../lib/hero/choice";
import type { Theme } from "../../tokens/generated/tokens";

/**
 * The axis control for the pages that are *about* the axes — the playground
 * and the hero lab — as a floating button and a modal.
 *
 * It reads the same generated manifest as the navbar's `ThemePanel` and
 * writes through the same store, so the two cannot drift; what differs is
 * what each is for. The navbar panel is a visitor changing the site's
 * appearance, and it hangs off the nav as a popover. This one is the
 * instrument of the page it sits on, so it keeps the axis names and their
 * `data-*` attributes on screen, offers the themes as chips carrying their
 * own accent, and takes the middle of the screen when it is open.
 *
 * Floating at every width, rather than inline above the content. These pages
 * put the control next to a thing it changes — three tab panels here, nine
 * canvases on the lab — and anything inline is height spent above all of
 * them, on every one of them. As a row this cost between 103 and 320px
 * depending on density, and 444 on a phone.
 */

/** Short labels, so three segments fit one row at every density. */
const ABBREVIATION: Partial<Record<AxisName, Record<string, string>>> = {
  density: { compact: "S", comfortable: "M", spacious: "L" },
};

const shorten = (axis: AxisName) => (value: string) =>
  ABBREVIATION[axis]?.[value] ?? value;

/** The trigger needs an id only so a test, or a reader, can find it. */
const TRIGGER = "axis-panel-trigger";

export default function AxisPanel() {
  const axes = useAxes();
  const [open, setOpen] = useState(false);

  /**
   * Picking a theme states that theme's whole opinion — the palette, the
   * density it was designed at, and the hero treatment paired with it. The
   * same rule the navbar applies, so the two controls cannot disagree about
   * what a theme *is*.
   */
  const pickTheme = (value: string) => {
    setAxis("theme", value as Theme);
    setAxis("density", THEME_DENSITY[value as Theme]);
    setTreatmentChoice(THEME_TREATMENT[value as Theme]);
  };

  return (
    <>
      {/* `fixed` is safe wherever this is rendered: `position: sticky` creates
          no containing block, so a trigger inside the playground's pinned tab
          bar is still positioned against the viewport. */}
      <Button
        id={TRIGGER}
        variant="secondary"
        size="sm"
        onClick={() => setOpen((was) => !was)}
        aria-haspopup="dialog"
        aria-expanded={open}
        /* The name is on the button at every width, because below `sm` the
           label inside it is not: a floating button wide enough to spell out
           three axis values would cover the content it exists to let you
           judge. */
        aria-label="Theme axes"
        className="fixed bottom-gutter right-gutter z-50 gap-inline-sm rounded-full shadow-overlay"
      >
        <AdjustmentsHorizontalIcon className="h-5 w-5" aria-hidden="true" />
        <span className="hidden sm:inline">Axes</span>
        {/* The current selection, so the closed control still says what the
            page is set to. */}
        <span className="hidden font-mono text-caption text-content-muted sm:inline">
          {axes.theme} · {axes.appearance} · {axes.density}
        </span>
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Theme axes"
        footer={
          <Button variant="secondary" size="sm" onClick={resetAxes}>
            Reset to system
          </Button>
        }
      >
        {AXIS_NAMES.map((name) => {
          const axis = AXES[name];
          const isTheme = name === "theme";
          return (
            <div
              key={name}
              /* The theme's six chips need their own line; two or three
                 segments sit beside their label. */
              className={isTheme ? "theme-group" : "theme-row"}
              /* The description, which the band used to print under every
                 axis and nobody read twice. */
              title={axis.description.replace(/[`*]/g, "")}
            >
              <span className="theme-group__label">
                {name}
                {/* Its own line on a narrow screen, where
                    `data-appearance` beside the name breaks mid-token. */}
                <span className="block font-mono normal-case sm:ml-inline-xs sm:inline">
                  {axis.attribute}
                </span>
              </span>
              <AxisRadioGroup
                axis={name}
                variant={isTheme ? "chip" : "segment"}
                format={shorten(name)}
                onPick={isTheme ? pickTheme : undefined}
              >
                {isTheme
                  ? /* The accent, rendered in the theme it offers. The wrapper
                       carries the axes, so `--sem-*` resolves inside it — see
                       the note on `.theme-swatch`. */
                    (value) => (
                      <span
                        className="theme-swatch"
                        data-theme={value}
                        data-appearance={axes.appearance}
                        data-contrast={axes.contrast}
                      >
                        <span className="theme-swatch__chip theme-swatch__chip--accent theme-swatch__chip--dot" />
                      </span>
                    )
                  : undefined}
              </AxisRadioGroup>
            </div>
          );
        })}
      </Modal>
    </>
  );
}
