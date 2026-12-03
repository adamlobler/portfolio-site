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
  /**
   * Pin the bar to the top of the viewport while a panel scrolls under it.
   *
   * Opt-in, because it is only right where the strip switches between views of
   * one thing you keep adjusting. A strip that selects a section to read is
   * better off scrolling away with it.
   */
  sticky?: boolean;
  className?: string;
};

export default function Tabs({
  tabs,
  value,
  onValueChange,
  children,
  sticky = false,
  className,
}: Props) {
  const uid = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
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
   * than no indicator at all.
   *
   * This used to be `scrollIntoView({ block: "nearest", inline: "center" })`,
   * on the theory that `nearest` cannot move the page vertically. It can:
   * `nearest` is "do nothing if it is already visible, otherwise scroll the
   * least amount that makes it so", and a strip below the fold is not
   * visible. `/playground` renders two of these — the page's own, and the one
   * inside the component gallery about 2,200px down — so the gallery's strip
   * pulled itself into view on mount and the page opened 1,518px scrolled,
   * every time.
   *
   * Setting `scrollLeft` on the strip is what the intent always was: it moves
   * this element's own overflow and nothing else, so no ancestor and
   * certainly not the document can be scrolled as a side effect. Centred
   * where there is room to centre, clamped to the ends where there is not,
   * and skipped entirely when the strip fits — which is the common case.
   *
   * On resize as well as on selection, because the strip's width is not the
   * only thing that changes under it: this is the playground, and flipping
   * density to `spacious` is what makes three labels stop fitting in the
   * first place. Without the observer the selection is simply pushed off the
   * end by a control two sections above it.
   */
  useEffect(() => {
    const show = () => {
      const list = listRef.current;
      const tab = tabRefs.current.get(value);
      if (!list || !tab) return;

      const slack = list.scrollWidth - list.clientWidth;
      if (slack <= 0) return;

      const centred = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
      list.scrollLeft = Math.max(0, Math.min(centred, slack));
    };

    show();

    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(show);
    observer.observe(list);
    for (const tab of tabRefs.current.values()) observer.observe(tab);
    return () => observer.disconnect();
  }, [value, tabs, tabRefs]);

  /**
   * A pinned bar covers the top of the page, so everything that scrolls has
   * to stop below it: an anchor, `scrollIntoView` from the graph handing a
   * token to the inspector, the browser pulling a focused control into view.
   *
   * `scroll-padding-top` on the document is the one declaration that covers
   * all three, and it is set from here because the number is the bar's
   * measured height — which changes with density, with the theme's control
   * sizing, and with the width the axis row wraps at. A CSS constant would be
   * wrong at two of the three densities. Cleaned up on unmount, and never
   * touched at all unless the strip is actually pinned.
   */
  useEffect(() => {
    const bar = barRef.current;
    if (!sticky || !bar) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      const height = `${bar.getBoundingClientRect().height}px`;
      root.style.scrollPaddingTop = height;
      /* The same number to the recipe, which floors a panel at the height
         left under the bar. Without it a panel that gets shorter than the
         viewport cannot be scrolled up to the bar at all: the document runs
         out first and the scroll clamps, which is what the inspector does
         the moment its search filters 615 rows down to one. */
      bar.parentElement?.style.setProperty("--tabs-bar-height", height);
    });
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("scroll-padding-top");
      bar.parentElement?.style.removeProperty("--tabs-bar-height");
    };
  }, [sticky]);

  const tabId = (id: string) => `${uid}-tab-${id}`;
  const panelId = (id: string) => `${uid}-panel-${id}`;

  return (
    <div className={className ? `tabs ${className}` : "tabs"}>
      {/* The bar owns the rule and the list owns the scrolling. They are two
          elements because a scroll container clips: the list has to pad itself
          by the room a selected tab's shadow needs and take that padding back
          off as margin, which leaves it wider than the content column. The
          rule stays on the bar, aligned with everything else on the page. */}
      {/* Literal class names — Tailwind runs `source(none)`, so a composed
          string would generate nothing. */}
      <div
        ref={barRef}
        className={sticky ? "tabs__bar tabs__bar--sticky" : "tabs__bar"}
      >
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
