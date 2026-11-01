"use client";

import { AXES, type AxisName } from "../../lib/theme/axes";
import { setAxis, useAxes } from "../../lib/theme/store";
import { THEMES } from "../../tokens/generated/tokens";

/**
 * `setAxis` is generic per axis, so its value type narrows to one axis' union.
 * A group that takes its axis as a prop only ever has the manifest's `string`,
 * and the store already validates every write against that same manifest — so
 * the widening happens here, once, next to the reason for it.
 */
const set = setAxis as (axis: AxisName, value: string) => void;

const THEME_DESCRIPTIONS = Object.fromEntries(
  THEMES.map((theme) => [theme.id, theme.description])
);

/** Literal class names only — Tailwind runs `source(none)` with no safelist. */
const GROUP_CLASS = {
  tag: "flex flex-wrap gap-inline-xs",
  swatch: "theme-list",
  segment: "theme-segment",
} as const;

type Props = {
  axis: AxisName;
  /**
   * `tag` is the playground's inline chips; `swatch` a grid tile with its
   * preview above the name; `segment` one pill of an inline segmented row.
   */
  variant?: keyof typeof GROUP_CLASS;
  /**
   * Shortens the visible label — `compact` reads as `S` in a segment narrow
   * enough to hold three of them. The full value stays the accessible name,
   * so what a screen reader announces is still the axis value itself.
   */
  label?: (value: string) => string;
  /** Applied instead of a plain write — `theme` sets density alongside it. */
  onPick?: (value: string) => void;
  /** Rendered inside each option, before the label. */
  children?: (value: string) => React.ReactNode;
};

/**
 * The generic one-axis radio group, shared by the playground's `AxisControls`
 * and the navbar's `ThemePanel`.
 *
 * It reads its values from the generated manifest rather than taking them as a
 * prop, which is the whole point: the same manifest emits the CSS selectors
 * and the bootstrap script, so no control on the site can offer a value the
 * stylesheet does not implement, or miss one it does.
 */
export default function AxisRadioGroup({
  axis,
  variant = "tag",
  label,
  onPick,
  children,
}: Props) {
  const axes = useAxes();
  const values = AXES[axis].values as readonly string[];

  return (
    <div role="radiogroup" aria-label={axis} className={GROUP_CLASS[variant]}>
      {values.map((value) => {
        const active = axes[axis] === value;
        const className =
          variant === "swatch"
            ? "theme-tile"
            : variant === "segment"
              ? "theme-segment__item"
              : active
                ? "tag tag--solid cursor-pointer"
                : "tag tag--outline cursor-pointer hover:border-border-strong";

        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={value}
            onClick={() => (onPick ? onPick(value) : set(axis, value))}
            title={THEME_DESCRIPTIONS[value] ?? value}
            /**
             * The control is itself token-driven — it has to be, or the one
             * component on the page nobody would think to check would be the
             * one that stops responding.
             */
            className={className}
          >
            {children?.(value)}
            {variant === "swatch" ? (
              <span className="theme-tile__name">{value}</span>
            ) : (
              (label?.(value) ?? value)
            )}
          </button>
        );
      })}
    </div>
  );
}
