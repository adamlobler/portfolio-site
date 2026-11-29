"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useAxes } from "../../lib/theme/store";
import { INSPECT_EVENT } from "./TokenGraph";
import {
  LAYERS,
  NODES,
  TOKEN_NAMES,
  chainFor,
  describeSlice,
  type Layer,
} from "../../lib/theme/graph";

const COLOR_TYPES = new Set(["color"]);

/** `--sem-surface-base` as the browser computed it, right now. */
function readComputed(names: string[]): Record<string, string> {
  const style = getComputedStyle(document.documentElement);
  const out: Record<string, string> = {};
  for (const name of names)
    out[name] = style.getPropertyValue(`--${name}`).trim();
  return out;
}

function Swatch({ value }: { value: string }) {
  return (
    <span
      aria-hidden
      className="inline-block h-4 w-4 shrink-0 rounded-control border border-border-default align-middle"
      style={{ background: value }}
    />
  );
}

/**
 * Every token, its resolved value, and its reference chain.
 *
 * The resolved column is read from `getComputedStyle(document.documentElement)`
 * rather than from the generated JSON on purpose: it shows what the *browser*
 * ended up with after the cascade, so if a selector in the emitted CSS were
 * wrong, this page would show it instead of hiding it behind the build's own
 * idea of the answer. The chain beside it is the authored JSON, so the two
 * columns are independent accounts of the same token.
 */
export default function TokenInspector() {
  const axes = useAxes();
  const [query, setQuery] = useState("");
  const [layer, setLayer] = useState<Layer | "all">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [resolved, setResolved] = useState<Record<string, string>>({});
  const [arrived, setArrived] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const pending = useRef<string | null>(null);

  /**
   * Re-read on every axis change. The attributes are already on `<html>` by
   * the time this runs — `useAxes` is a `useSyncExternalStore` over those very
   * attributes — so the computed values are the post-flip ones.
   */
  useEffect(() => {
    setResolved(readComputed(TOKEN_NAMES));
  }, [axes]);

  /**
   * The graph above hands a token down here rather than duplicating the row.
   * A `CustomEvent` on `document` instead of a context: there is no provider
   * anywhere in this app — `lib/theme/store.ts` makes the DOM the store — and
   * both components stay usable on their own this way.
   */
  useEffect(() => {
    const onInspect = (event: Event) => {
      const name = (event as CustomEvent<{ name: string }>).detail?.name;
      if (!name || !NODES[name]) return;
      pending.current = name;
      setQuery(name);
      setLayer("all");
      setExpanded(name);
      setArrived(name);
    };

    document.addEventListener(INSPECT_EVENT, onInspect);
    return () => document.removeEventListener(INSPECT_EVENT, onInspect);
  }, []);

  /**
   * Where an arriving token lands.
   *
   * It scrolls to the top of the *section*, not to the row, and the difference
   * is the whole fix: setting the query drops the list from 615 rows to one or
   * two, the page loses several thousand pixels, and a `block: "center"` on
   * the row then can't be honoured — the scroll clamps to the bottom of a
   * now-short document and you arrive looking at the footer with no idea what
   * happened. The section header is a fixed landmark, so every handoff lands
   * in the same place, with the search box showing the name you clicked and
   * the row right under it.
   *
   * `useLayoutEffect` because the filtered list has to be in the DOM before
   * anything measures it, and the flash is left to CSS.
   */
  useLayoutEffect(() => {
    const name = pending.current;
    if (!name) return;
    pending.current = null;

    // The page owns the `<h2>` above this component, so aim one level up when
    // there is a level to aim at: landing on the heading rather than just
    // under it is the difference between "the page moved" and "here is the
    // token you clicked". Falls back to this section wherever it has no
    // wrapper of its own.
    const landing = sectionRef.current?.parentElement ?? sectionRef.current;

    /**
     * One frame later, not now.
     *
     * The same dispatch that hands this component a token also switches the
     * tab, and the panel it switches away from is the graph — several
     * thousand pixels of it, above this one in the document. Scrolling inside
     * the layout effect aims at where this section is while that height still
     * counts; the browser then hides it, everything below moves up by it, and
     * the scroll that was correct when it started finishes well past the
     * heading. So the scroll is issued on the next frame, and again on the
     * one after it: the document between here and the top is still settling —
     * the strip is pinned, so a panel has a `min-height` that depends on the
     * bar's measured height, and that measurement arrives on its own frame.
     * Re-issuing is idempotent once it has, and costs nothing when it had
     * already landed.
     *
     * Instant, not smooth, and not because of the animation: a smooth scroll
     * is an animation the browser abandons when the thing it is scrolling
     * toward moves, which is exactly what a tab switch does to it. It was
     * stopping two hundred pixels short, or overshooting by three hundred,
     * depending on when the layout settled. There is nothing to animate
     * across anyway — the panel under it is being replaced wholesale.
     *
     * Not cancelled on cleanup, deliberately: `pending` is consumed above, so
     * in development React's second pass through this effect finds nothing to
     * do — and a cleanup that cancelled the frame would cancel the only scroll
     * anyone scheduled. A stray frame after unmount does nothing.
     */
    const land = () => landing?.scrollIntoView({ block: "start" });
    requestAnimationFrame(() => {
      land();
      requestAnimationFrame(land);
    });
  }, [arrived]);

  /** The flash is a one-shot: clear it so re-clicking the same token re-fires. */
  useEffect(() => {
    if (!arrived) return;
    const timer = window.setTimeout(() => setArrived(null), 1400);
    return () => window.clearTimeout(timer);
  }, [arrived]);

  const onFilterChange = useCallback((value: string) => {
    setQuery(value);
    setArrived(null);
  }, []);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return TOKEN_NAMES.filter((name) => {
      const node = NODES[name];
      if (layer !== "all" && node.layer !== layer) return false;
      if (!needle) return true;
      // `family` as well as `group`: typing `button` should reach the shared
      // base and all three variants, because they are one component. Without
      // it that only worked by accident, because the names share a prefix.
      return (
        name.includes(needle) ||
        (node.group ?? "").includes(needle) ||
        (node.family ?? "").includes(needle)
      );
    });
  }, [query, layer]);

  const counts = useMemo(() => {
    const out = { all: TOKEN_NAMES.length } as Record<string, number>;
    for (const name of TOKEN_NAMES) {
      const key = NODES[name].layer;
      out[key] = (out[key] ?? 0) + 1;
    }
    return out;
  }, []);

  return (
    <section
      ref={sectionRef}
      className="flex w-full scroll-mt-24 flex-col gap-stack-md"
      aria-label="Token inspector"
    >
      <div className="flex flex-wrap items-center gap-inline-sm">
        <label className="flex flex-col gap-stack-xs">
          <span className="text-overline uppercase text-content-muted">
            Filter
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => onFilterChange(event.target.value)}
            placeholder="surface, button, radius…"
            className="min-h-[var(--cmp-input-min-height)] rounded-control border border-border-default bg-surface-raised px-control-pad-x text-body2 text-content-primary placeholder:text-content-muted"
          />
        </label>

        <div
          role="radiogroup"
          aria-label="Layer"
          className="flex flex-wrap gap-inline-xs pt-6"
        >
          {(["all", ...LAYERS] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={layer === value}
              onClick={() => setLayer(value)}
              className={
                layer === value
                  ? "tag tag--solid cursor-pointer"
                  : "tag tag--outline cursor-pointer"
              }
            >
              {value}{" "}
              <span className="text-content-muted">{counts[value] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* The jump is visual; this is the same arrival, announced. */}
      <p aria-live="polite" className="sr-only">
        {arrived ? `--${arrived} opened in the token inspector` : ""}
      </p>

      <p className="text-caption text-content-muted">
        {rows.length} of {TOKEN_NAMES.length} tokens · values read from the live
        cascade, chains from the authored JSON
      </p>

      <ul className="flex w-full flex-col divide-y divide-border-subtle border-y border-border-subtle">
        {rows.map((name) => {
          const node = NODES[name];
          const value = resolved[name] ?? "";
          const isOpen = expanded === name;
          const chain = isOpen ? chainFor(name, axes) : [];

          return (
            <li
              key={name}
              id={`token-row-${name}`}
              data-arrived={arrived === name ? "true" : undefined}
              className="token-row py-stack-sm scroll-mt-24"
            >
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : name)}
                aria-expanded={isOpen}
                className="flex w-full flex-wrap items-center gap-inline-sm text-left"
              >
                <code className="text-body2 text-content-primary">
                  --{name}
                </code>

                <span className="text-caption uppercase text-content-muted">
                  {node.layer}
                </span>

                {node.varies.length > 0 ? (
                  <span className="text-caption text-content-muted">
                    varies on {node.varies.join(" × ")}
                  </span>
                ) : (
                  <span className="text-caption text-content-muted">
                    axis-free
                  </span>
                )}

                <span className="ml-auto flex items-center gap-inline-xs">
                  {COLOR_TYPES.has(node.type ?? "") && value ? (
                    <Swatch value={value} />
                  ) : null}
                  <code className="text-caption text-content-secondary">
                    {value || "—"}
                  </code>
                </span>
              </button>

              {isOpen ? (
                <div className="mt-stack-sm flex flex-col gap-stack-xs pl-inline-sm">
                  {node.tailwind ? (
                    <p className="text-caption text-content-muted">
                      Tailwind theme variable <code>{node.tailwind}</code> — so
                      the utility built from this token is named after it.
                    </p>
                  ) : null}

                  <ol className="flex flex-col gap-stack-xs">
                    {chain.map((step, index) => (
                      <li
                        key={step.name}
                        className="flex flex-wrap items-center gap-inline-xs text-caption"
                      >
                        <span className="text-content-muted">
                          {"→".repeat(index === 0 ? 0 : 1)}
                        </span>
                        <span className="tag tag--outline">
                          {step.node.layer}
                        </span>
                        <code className="text-content-primary">
                          --{step.name}
                        </code>
                        <code className="text-content-secondary">
                          {step.authored}
                        </code>
                        <span className="text-content-muted">
                          ({describeSlice(step.node, step.slice)})
                        </span>
                        {COLOR_TYPES.has(step.node.type ?? "") &&
                        resolved[step.name] ? (
                          <Swatch value={resolved[step.name]} />
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
