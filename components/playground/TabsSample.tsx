"use client";

import { useState, type ReactNode } from "react";

import Tabs, { type Tab } from "../ui/Tabs";

const TABS = [
  { id: "fill", label: "Fill" },
  { id: "indicator", label: "Indicator" },
  { id: "ring", label: "Ring" },
] as const satisfies readonly Tab[];

/**
 * One panel per layer the strip is made of — which is also what the strip is
 * demonstrating, since the three layers are exactly what the themes disagree
 * about.
 */
const PANELS: Record<string, ReactNode> = {
  fill: (
    <>
      A tint behind the label, at <code>--sem-selection-fill-opacity</code>.
      Solar, glass and brutalist use it; violet, slate and terminal set it to{" "}
      <code>0</code> and state the choice with a rule instead.
    </>
  ),
  indicator: (
    <>
      The bottom border, at <code>--sem-selection-indicator-width</code>. It is{" "}
      <code>0</code> in solar and glass — a straight rule under a fully rounded
      tab is the shape and the marker disagreeing, so the part is absent rather
      than restyled.
    </>
  ),
  ring: (
    <>
      An outline at <code>--sem-selection-ring-width</code>, drawn with{" "}
      <code>--sem-stroke-style</code>. Only terminal gives it a width, and only
      terminal sets that style to <code>dashed</code>, so the cursor box falls
      out of the theme rather than being drawn for it.
    </>
  ),
};

/**
 * The tab strip, as a component rather than as the page's navigation.
 *
 * Its own `useState`, deliberately — the page's strip keeps its selection in
 * the URL hash, and a second strip writing there would fight it. `Tabs` is
 * controlled for exactly this reason: whatever owns the value decides where
 * the value lives.
 */
export default function TabsSample() {
  const [value, setValue] = useState<string>("fill");

  return (
    <Tabs tabs={TABS} value={value} onValueChange={setValue}>
      {(tab) => (
        <p className="text-body2 max-w-prose pt-stack-md text-content-secondary">
          {PANELS[tab.id]}
        </p>
      )}
    </Tabs>
  );
}
