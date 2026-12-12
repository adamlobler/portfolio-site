"use client";

import type { ReactNode } from "react";

import { useRoving } from "../../lib/a11y/roving";

/**
 * One choice from a short list of them.
 *
 * It knows nothing about themes or axes — it takes values, a selected one and
 * a callback, which is what makes it a primitive rather than the theme control
 * it grew out of. `components/theme/AxisRadioGroup` is the adapter that binds
 * it to an axis in the generated manifest; anything else can use this directly.
 *
 * Three presentations, because a choice between six themes, a choice between
 * light and dark, and a filter chip are the same control with different
 * amounts of room:
 *
 *   chip      inline pills that wrap, for a list you scan
 *   tile      a column of rows, each with space for a preview
 *   segment   one connected row, sized by `flex`, for two or three values
 *
 * Selection is `sem.selection.*` in every one of them, so this agrees with the
 * tab strip and with everything else on the page about what "chosen" looks
 * like in a given theme.
 */

export type RadioGroupProps = {
  /** The accessible name of the group — what the choice is *about*. */
  label: string;
  values: readonly string[];
  value: string;
  onValueChange: (value: string) => void;
  variant?: "chip" | "tile" | "segment";
  /**
   * Vertical for `tile`, which is a column; the other two are rows. It is the
   * arrow keys this decides, not the layout — the recipe owns that.
   */
  orientation?: "horizontal" | "vertical";
  /**
   * Shortens the visible label — `comfortable` reads as `M` in a segment
   * narrow enough to hold three of them. The value stays the accessible name,
   * so what a screen reader announces is still the value itself.
   */
  format?: (value: string) => string;
  /** A tooltip per value. */
  describe?: (value: string) => string | undefined;
  /** Rendered inside each option, before the label — a swatch, an icon. */
  children?: (value: string) => ReactNode;
  className?: string;
};

/** Literal class names only — Tailwind runs `source(none)` with no safelist. */
const GROUP = {
  chip: "radio-group radio-group--chip",
  tile: "radio-group radio-group--tile",
  segment: "radio-group radio-group--segment",
} as const;

const OPTION = {
  chip: "radio-group__option radio-group__option--chip",
  tile: "radio-group__option radio-group__option--tile",
  segment: "radio-group__option radio-group__option--segment",
} as const;

export default function RadioGroup({
  label,
  values,
  value,
  onValueChange,
  variant = "chip",
  orientation = variant === "tile" ? "vertical" : "horizontal",
  format,
  describe,
  children,
  className,
}: RadioGroupProps) {
  const { register, onKeyDown } = useRoving<HTMLButtonElement>(
    values,
    value,
    onValueChange,
    orientation
  );

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={className ? `${GROUP[variant]} ${className}` : GROUP[variant]}
    >
      {values.map((option) => {
        const checked = option === value;
        return (
          <button
            key={option}
            ref={register(option)}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option}
            /* One tab stop for the whole group, then the arrows — a radio
               group is one control, not one per value. */
            tabIndex={checked ? 0 : -1}
            title={describe?.(option)}
            onClick={() => onValueChange(option)}
            className={OPTION[variant]}
          >
            {children?.(option)}
            <span className="radio-group__label">
              {format?.(option) ?? option}
            </span>
          </button>
        );
      })}
    </div>
  );
}
