"use client";

import AxisRadioGroup from "../theme/AxisRadioGroup";
import { AXES, AXIS_NAMES } from "../../lib/theme/axes";
import { resetAxes, useAxes } from "../../lib/theme/store";
import Button from "../ui/Button";

/**
 * The four-axis control.
 *
 * It hard-codes nothing: the axes, their values and their descriptions all
 * come from the generated manifest, so a fifth axis or a seventh theme appears
 * here with no edit to this file. That is the same manifest the CSS selectors
 * and the bootstrap script are emitted from, which is what makes "the control
 * cannot drift from the stylesheet" a structural claim rather than a promise.
 *
 * The button row itself lives in `components/theme/AxisRadioGroup`, shared
 * with the navbar panel — one radio implementation, two presentations.
 */
/**
 * The axis descriptions in `tokens/lib/axes.mjs` are written in Markdown —
 * `*emphasis*` and `` `code` `` — because that is what a manifest read by
 * humans and by the build should be. They were being dropped into a `<span>`
 * verbatim, so the playground showed the asterisks and the backticks.
 *
 * Two inline forms is the whole grammar those strings use, so this is a split
 * on the delimiters rather than a Markdown dependency. Nothing is parsed as
 * HTML and nothing is set as HTML.
 */
function inline(text: string): React.ReactNode[] {
  return text.split(/(`[^`]+`|\*[^*]+\*)/g).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 1)
      return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 1)
      return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

export default function AxisControls() {
  const axes = useAxes();

  return (
    <section
      className="flex w-full flex-col gap-stack-lg"
      aria-label="Theme axes"
    >
      {AXIS_NAMES.map((name) => {
        const axis = AXES[name];
        return (
          <fieldset key={name} className="flex flex-col gap-stack-sm">
            <legend className="flex flex-col gap-stack-xs">
              <span className="text-overline uppercase text-content-muted">
                {name}
                <span className="ml-inline-xs font-mono normal-case">
                  {axis.attribute}
                </span>
              </span>
              <span className="text-body2 text-content-secondary">
                {inline(axis.description)}
              </span>
            </legend>

            <AxisRadioGroup axis={name} />
          </fieldset>
        );
      })}

      <div className="flex flex-wrap items-center gap-inline-sm">
        <Button variant="secondary" size="sm" onClick={resetAxes}>
          Reset to system
        </Button>
        <code className="text-caption text-content-muted">
          {AXIS_NAMES.map(
            (name) => `${AXES[name].attribute}="${axes[name]}"`
          ).join(" ")}
        </code>
      </div>
    </section>
  );
}
