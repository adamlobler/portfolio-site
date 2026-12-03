"use client";

import { useEffect, useState, type ReactNode } from "react";

import Tabs, { type Tab } from "../ui/Tabs";
import { INSPECT_EVENT } from "./TokenGraph";

const TABS = [
  { id: "components", label: "Components" },
  { id: "foundations", label: "Foundations" },
  { id: "graph", label: "Token graph" },
  { id: "inspector", label: "Token inspector" },
] as const satisfies readonly Tab[];

type TabId = (typeof TABS)[number]["id"];

const DEFAULT: TabId = "components";

function fromHash(): TabId {
  const id = window.location.hash.slice(1);
  return TABS.some((tab) => tab.id === id) ? (id as TabId) : DEFAULT;
}

/**
 * The playground's four panels behind one strip.
 *
 * The panels arrive as props rather than imports, which is the point of the
 * file: `ComponentGallery` and `FoundationsGallery` are server components and
 * have to stay ones, so they are rendered on the server and passed *through*
 * this boundary as elements. Importing them here would pull both galleries
 * into the client bundle to achieve nothing.
 */
export default function PlaygroundTabs({
  components,
  foundations,
  graph,
  inspector,
}: {
  components: ReactNode;
  foundations: ReactNode;
  graph: ReactNode;
  inspector: ReactNode;
}) {
  const [value, setValue] = useState<TabId>(DEFAULT);

  /**
   * The hash is read after mount, never during render. Reading it in render
   * would make the first client paint disagree with the prerendered HTML —
   * the same reason `lib/theme/store.ts` never reads the cookie to decide what
   * to render — and the route has to stay statically generated.
   */
  useEffect(() => {
    setValue(fromHash());
    const onHashChange = () => setValue(fromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  /**
   * A token clicked in the graph has to bring its tab with it.
   *
   * `TokenInspector` already listens for this same event, sets its query and
   * scrolls in a layout effect — and a scroll into a `hidden` panel goes
   * nowhere. Both listeners run in one synchronous dispatch, so React commits
   * the tab switch and the query together and the inspector's layout effect
   * finds its panel already visible. Neither the graph nor the inspector knows
   * tabs exist.
   */
  useEffect(() => {
    const onInspect = () => {
      setValue("inspector");
      window.history.replaceState(null, "", "#inspector");
    };
    document.addEventListener(INSPECT_EVENT, onInspect);
    return () => document.removeEventListener(INSPECT_EVENT, onInspect);
  }, []);

  function select(id: string) {
    setValue(id as TabId);
    /* `replaceState`, not `pushState`: the strip is a view switch, and three
       clicks along it should not cost three presses of the back button. */
    window.history.replaceState(null, "", `#${id}`);
  }

  const panels: Record<TabId, ReactNode> = {
    components,
    foundations,
    graph,
    inspector,
  };

  return (
    <Tabs tabs={TABS} value={value} onValueChange={select} sticky>
      {(tab) => panels[tab.id as TabId]}
    </Tabs>
  );
}
