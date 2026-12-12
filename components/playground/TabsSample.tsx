"use client";

import { useState } from "react";

import Tabs, { type Tab } from "../ui/Tabs";

const TABS = [
  { id: "fill", label: "Fill" },
  { id: "indicator", label: "Indicator" },
  { id: "ring", label: "Ring" },
] as const satisfies readonly Tab[];

/**
 * The tab strip, as a component rather than as the page's navigation.
 *
 * Its own `useState`, deliberately — the page's strip keeps its selection in
 * the URL hash, and a second strip writing there would fight it. `Tabs` is
 * controlled for exactly this reason: whatever owns the value decides where
 * the value lives.
 *
 * The panels are empty: what this demonstrates is the strip, and a body of
 * prose under it was explaining the token internals rather than showing the
 * component. `Tabs` still renders one panel per tab, so the roles and the
 * `aria-controls` wiring stay intact and the strip keeps its keyboard
 * contract.
 */
export default function TabsSample() {
  const [value, setValue] = useState<string>("fill");

  return (
    <Tabs tabs={TABS} value={value} onValueChange={setValue}>
      {() => null}
    </Tabs>
  );
}
