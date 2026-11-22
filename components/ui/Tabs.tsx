"use client";

import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";

import { useRoving } from "../../lib/a11y/roving";

/**
 * The tab strip.
 *
 * No `cva` here, deliberately. `Button` pays for the table because it is the
 * one component on the site with a real variant matrix; a strip has a single
 * presentation, so a lookup of one entry would be ceremony around a constant
 * string. If a second presentation ever lands it converts in place, the way
 * `Tag` did.
 *
 * Controlled, because the only consumer already owns the value — the
 * playground keeps it in the URL hash, and a second copy inside here could
 * only disagree with it.
 *
 * Every panel renders; the inactive ones are `hidden`. That is what keeps the
 * inspector's search text and the graph's open groups alive across a switch,
 * and it is the reason `.tabs__panel` declares its own `display` instead of
 * taking a utility — see the recipe.
 */

export type Tab = { id: string; label: string };

type Props = {
  tabs: readonly Tab[];
  value: string;
  onValueChange: (id: string) => void;
  /** One panel per tab. Called for all of them, not just the active one. */
  children: (tab: Tab) => ReactNode;
  className?: string;
};

export default function Tabs({
  tabs,
  value,
  onValueChange,
  children,
  className,
}: Props) {
  const uid = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const ids = useMemo(() => tabs.map((tab) => tab.id), [tabs]);
  /**
   * The arrows, Home and End, and the roving `tabIndex` that goes with them —
   * shared with `RadioGroup`, because a tab strip and a radio group are the
   * same keyboard contract under two role names.
   */
  const {
    refs: tabRefs,
    register,
    onKeyDown,
  } = useRoving<HTMLButtonElement>(ids, value, onValueChange);

  /**
   * Keep the selected tab visible in a strip that scrolls.
   *
   * Three labels at `spacious` are wider than a phone, so the selection can
   * sit off the end — and a strip whose selected tab you cannot see is worse
   * than no indicator at all. `nearest` on the block axis so this never moves the
   * page vertically; `center` on the inline one, which is a no-op whenever
   * the strip fits and pulls the selection clear of either end when it does
   * not.
   *
   * On resize as well as on selection, because the strip's width is not the
   * only thing that changes under it: this is the playground, and flipping
   * density to `spacious` is what makes three labels stop fitting in the
   * first place. Without the observer the selection is simply pushed off the
   * end by a control two sections above it.
   */
  useEffect(() => {
    const show = () =>
      tabRefs.current
        .get(value)
        ?.scrollIntoView({ block: "nearest", inline: "center" });

    show();

    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(show);
    observer.observe(list);
    for (const tab of tabRefs.current.values()) observer.observe(tab);
    return () => observer.disconnect();
  }, [value, tabs, tabRefs]);

  const tabId = (id: string) => `${uid}-tab-${id}`;
  const panelId = (id: string) => `${uid}-panel-${id}`;

  return (
    <div className={className ? `tabs ${className}` : "tabs"}>
      {/* The bar owns the rule and the list owns the scrolling. They are two
          elements because a scroll container clips: the list has to pad itself
          by the room a selected tab's shadow needs and take that padding back
          off as margin, which leaves it wider than the content column. The
          rule stays on the bar, aligned with everything else on the page. */}
      <div className="tabs__bar">
        <div
          ref={listRef}
          role="tablist"
          className="tabs__list"
          onKeyDown={onKeyDown}
        >
          {tabs.map((tab) => {
            const selected = tab.id === value;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  if (node) tabRefs.current.set(tab.id, node);
                  else tabRefs.current.delete(tab.id);
                }}
                type="button"
                role="tab"
                id={tabId(tab.id)}
                aria-selected={selected}
                aria-controls={panelId(tab.id)}
                /* Roving: one stop for the whole strip, then the arrows. */
                tabIndex={selected ? 0 : -1}
                className="tabs__tab"
                onClick={() => onValueChange(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={panelId(tab.id)}
          aria-labelledby={tabId(tab.id)}
          hidden={tab.id !== value}
          /* So the panel is the next stop after the strip, even when nothing
             inside it is focusable. */
          tabIndex={-1}
          className="tabs__panel"
        >
          {children(tab)}
        </div>
      ))}
    </div>
  );
}
