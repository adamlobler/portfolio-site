"use client";

import RadioGroup, { type RadioGroupProps } from "../ui/RadioGroup";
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

type Props = {
  axis: AxisName;
  variant?: RadioGroupProps["variant"];
  format?: RadioGroupProps["format"];
  /** Applied instead of a plain write — `theme` sets density alongside it. */
  onPick?: (value: string) => void;
  children?: RadioGroupProps["children"];
};

/**
 * `components/ui/RadioGroup`, bound to one axis of the generated manifest.
 *
 * The split is the point: the primitive is a choice between values and knows
 * nothing about themes, and this is the twenty lines that make a choice *about
 * an axis* — where the values come from, what writing one means, and what the
 * tooltip says. Anything on the site that needs a radio group now gets one
 * without inheriting any of that.
 *
 * It still reads its values from the manifest rather than taking them as a
 * prop, which is the part worth keeping: the same manifest emits the CSS
 * selectors and the bootstrap script, so no control here can offer a value the
 * stylesheet does not implement, or miss one it does.
 */
export default function AxisRadioGroup({
  axis,
  variant = "chip",
  format,
  onPick,
  children,
}: Props) {
  const axes = useAxes();

  return (
    <RadioGroup
      label={axis}
      values={AXES[axis].values as readonly string[]}
      value={axes[axis]}
      onValueChange={(value) => (onPick ? onPick(value) : set(axis, value))}
      variant={variant}
      format={format}
      describe={(value) => THEME_DESCRIPTIONS[value] ?? value}
    >
      {children}
    </RadioGroup>
  );
}
