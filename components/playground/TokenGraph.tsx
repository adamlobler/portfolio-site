"use client";

import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AXES, AXIS_NAMES } from "../../lib/theme/axes";
import {
  LAYERS,
  NODES,
  TOKEN_NAMES,
  authoredFor,
  describeSlice,
  familiesIn,
  reverseIndex,
  type Layer,
} from "../../lib/theme/graph";
import { motionFrom } from "../../lib/theme/easing";
import {
  curve,
  displayGraph,
  layout,
  linkKey,
  type DisplayLink,
  type LinkPorts,
  type PlacedNode,
} from "../../lib/theme/graphLayout";
import { usePrefersReducedMotion } from "../../lib/theme/motion";
import { useAxes } from "../../lib/theme/store";

/** The event `TokenInspector` listens for. One token, by name. */
export const INSPECT_EVENT = "al:inspect-token";

const TYPES = [...new Set(TOKEN_NAMES.map((name) => NODES[name].type))]
  .filter((type): type is string => Boolean(type))
  .sort();

const LAYER_BLURB: Record<Layer, string> = {
  component: "axis-free, emitted once, may only point at a semantic token",
  semantic:
    "where the four axes live: 24 colour worlds, 3 densities, 6 expressions",
  primitive: "literal values, referenced by nothing above but semantics",
};

/** Both directions at once, over the links actually drawn. */
function traceIds(start: string, links: DisplayLink[]): Set<string> {
  const out = new Map<string, string[]>();
  const back = new Map<string, string[]>();
  for (const link of links) {
    (out.get(link.from) ?? out.set(link.from, []).get(link.from))!.push(
      link.to
    );
    (back.get(link.to) ?? back.set(link.to, []).get(link.to))!.push(link.from);
  }

  const seen = new Set<string>([start]);
  for (const index of [out, back]) {
    const queue = [start];
    while (queue.length) {
      const next = queue.pop() as string;
      for (const neighbour of index.get(next) ?? []) {
        if (seen.has(neighbour)) continue;
        seen.add(neighbour);
        queue.push(neighbour);
      }
    }
  }
  return seen;
}

/**
 * The token graph as one figure: every reference edge in the system, three
 * columns deep, grouped until you open a group.
 *
 * The point it makes that the inspector cannot is fan-out — one primitive
 * carrying thirty semantics, one semantic carrying a dozen component tokens —
 * so the default view is group-level and the strands are weighted by how many
 * token edges they carry. Structure is drawn from the union of every axis
 * slice, not the current one: a semantic token points somewhere different per
 * theme, and all of those are real. The current selection shows up as the
 * value readout on a node, not as a filter, so the figure does not reshape
 * itself every time an axis flips.
 *
 * All colour comes from custom properties, so it re-skins with the axes like
 * everything else on the page; nothing here reads a computed value.
 */
export default function TokenGraph() {
  const axes = useAxes();
  const reducedMotion = usePrefersReducedMotion();
  const titleId = useId();
  const descriptionId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const strands = useRef(new Map<string, SVGPathElement>());
  const lastPorts = useRef(new Map<string, LinkPorts>());
  const frame = useRef(0);

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [layers, setLayers] = useState<ReadonlySet<Layer>>(new Set(LAYERS));
  const [type, setType] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const filter = useMemo(
    () => ({
      layers: layers.size === LAYERS.length ? null : layers,
      type,
    }),
    [layers, type]
  );

  const graph = useMemo(
    () => displayGraph(expanded, filter),
    [expanded, filter]
  );
  const placed = useMemo(() => layout(graph.nodes, graph.links), [graph]);

  const highlight = useMemo(
    () => (active ? traceIds(active, placed.links) : null),
    [active, placed.links]
  );

  const dependents = useMemo(() => reverseIndex(), []);

  /**
   * Named from the graph rather than written down, so adding a component with
   * variants puts it into this sentence by itself. Everything else on the page
   * already counts itself; this was the last line that would have gone quietly
   * out of date when the token sources grew.
   */
  const branching = useMemo(
    () =>
      [...familiesIn(TOKEN_NAMES)]
        // The sentence says "a component", so only the component layer: the
        // primitive `color` and `font` ramps and the semantic `text` ramp
        // branch the same way, but naming them here would make it untrue.
        .filter(
          ([key, groups]) => groups.size > 1 && key.startsWith("fam:component:")
        )
        .map(([key]) => key.split(":")[2])
        .sort()
        .join(", "),
    []
  );

  /**
   * Slide the strands between two layouts.
   *
   * The rows animate themselves — a CSS transition on each one's transform —
   * but a path's `d` is a string, and no amount of CSS will interpolate one.
   * So the endpoints are kept as numbers and the curve is rebuilt each frame
   * from a lerp between where a strand was and where it now is.
   *
   * Only strands present in both layouts are tweened. Opening a group
   * replaces its aggregate strands with per-token ones, and those have nowhere
   * to come from; they fade in instead, which the stylesheet handles. The
   * great majority do persist and merely move, because every row below the one
   * you opened has shifted down — and that is the motion worth getting right.
   *
   * `useLayoutEffect` so the first frame is written before the browser paints:
   * React has already rendered the final `d`, and this puts it back to where
   * the eye last saw it.
   */
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);

    const previous = lastPorts.current;
    const next = new Map(
      placed.links.map((link) => [linkKey(link), link.ports])
    );
    lastPorts.current = next;

    const { duration, ease } = reducedMotion
      ? { duration: 0, ease: (t: number) => t }
      : motionFrom(svgRef.current);

    const moving = [...next].filter(([key]) => previous.has(key));
    if (duration <= 0 || moving.length === 0) return;

    const draw = (progress: number) => {
      for (const [key, to] of moving) {
        const element = strands.current.get(key);
        const from = previous.get(key);
        if (!element || !from) continue;
        element.setAttribute(
          "d",
          curve({
            ax: from.ax + (to.ax - from.ax) * progress,
            ay: from.ay + (to.ay - from.ay) * progress,
            bx: from.bx + (to.bx - from.bx) * progress,
            by: from.by + (to.by - from.by) * progress,
          })
        );
      }
    };

    draw(0);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      draw(ease(t));
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame.current);
  }, [placed, reducedMotion]);

  const toggleLayer = (layer: Layer) =>
    setLayers((current) => {
      const next = new Set(current);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      // Hiding every column would leave an empty figure and no way back.
      return next.size === 0 ? new Set(LAYERS) : next;
    });

  const onNode = useCallback((node: PlacedNode) => {
    if (node.kind === "leaf") {
      document.dispatchEvent(
        new CustomEvent(INSPECT_EVENT, { detail: { name: node.tokens[0] } })
      );
      return;
    }
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(node.id)) next.delete(node.id);
      else next.add(node.id);
      return next;
    });
  }, []);

  /**
   * Up and down move within a column, left and right step a rank. Ranks are
   * the architecture, so the arrow keys spell it out: right from a component
   * node lands on the semantic token it references.
   */
  const onKeyDown = (event: React.KeyboardEvent, node: PlacedNode) => {
    const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    let target: string | undefined;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const column = placed.nodes
        .filter((other) => other.layer === node.layer)
        .sort((a, b) => a.y - b.y);
      const index = column.findIndex((other) => other.id === node.id);
      target = column[index + (event.key === "ArrowDown" ? 1 : -1)]?.id;
    } else {
      const forward = event.key === "ArrowRight";
      const link = placed.links.find((candidate) =>
        forward ? candidate.from === node.id : candidate.to === node.id
      );
      target = forward ? link?.to : link?.from;
    }

    if (!target) return;
    setActive(target);
    svgRef.current
      ?.querySelector<SVGGElement>(`[data-node-id="${CSS.escape(target)}"]`)
      ?.focus();
  };

  const describe = (node: PlacedNode) => {
    const parts = [
      node.kind === "leaf"
        ? node.title
        : `${node.title} ${node.kind}, ${node.open ? "open" : "closed"}`,
      node.layer,
      `${node.tokens.length} token${node.tokens.length === 1 ? "" : "s"}`,
      node.varies.length ? `varies on ${node.varies.join(", ")}` : "axis-free",
    ];
    if (node.kind === "leaf") {
      const name = node.tokens[0];
      const count = dependents[name]?.length ?? 0;
      parts.push(`${count} dependent${count === 1 ? "" : "s"}`);
      const { slice, value } = authoredFor(NODES[name], axes);
      parts.push(`currently ${value} (${describeSlice(NODES[name], slice)})`);
    }
    return parts.join(", ");
  };

  return (
    <div className="flex w-full flex-col gap-stack-md">
      <div className="flex flex-wrap items-end gap-inline-md">
        <div className="flex flex-col gap-stack-xs">
          <span className="text-overline uppercase text-content-muted">
            Layers
          </span>
          <div className="flex flex-wrap gap-inline-xs">
            {LAYERS.map((layer) => (
              <button
                key={layer}
                type="button"
                aria-pressed={layers.has(layer)}
                onClick={() => toggleLayer(layer)}
                className={
                  layers.has(layer)
                    ? "tag tag--solid cursor-pointer"
                    : "tag tag--outline cursor-pointer"
                }
              >
                {layer}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-stack-xs">
          <span className="text-overline uppercase text-content-muted">
            Type
          </span>
          <div
            role="radiogroup"
            aria-label="Token type"
            className="flex flex-wrap gap-inline-xs"
          >
            {[null, ...TYPES].map((value) => (
              <button
                key={value ?? "all"}
                type="button"
                role="radio"
                aria-checked={type === value}
                onClick={() => setType(value)}
                className={
                  type === value
                    ? "tag tag--solid cursor-pointer"
                    : "tag tag--outline cursor-pointer"
                }
              >
                {value ?? "all"}
              </button>
            ))}
          </div>
        </div>

        {/* Always here, disabled when there is nothing to collapse: appearing
            and disappearing would reflow the controls and shove the figure
            down the page every time you opened a row. */}
        <button
          type="button"
          disabled={expanded.size === 0}
          onClick={() => setExpanded(new Set())}
          /* `cursor-pointer` only while it does something: as a utility it
             would otherwise outrank the recipe's disabled cursor. */
          className={
            expanded.size === 0
              ? "tag tag--outline"
              : "tag tag--outline cursor-pointer"
          }
        >
          Collapse all
        </button>
      </div>

      <div
        className="token-graph w-full overflow-x-auto"
        data-reduced-motion={reducedMotion ? "true" : undefined}
      >
        <svg
          ref={svgRef}
          role="group"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          viewBox={`0 0 ${placed.width} ${placed.height}`}
          width={placed.width}
          height={placed.height}
          className="token-graph__svg"
          onMouseLeave={() => setActive(null)}
        >
          <title id={titleId}>
            Reference graph of the design tokens, component to semantic to
            primitive
          </title>

          {/* The instructions live here rather than as a caption under the
              figure: the page already says what the graph is, and a reader who
              cannot see it still needs to be told how to walk it. */}
          <desc id={descriptionId}>
            {graph.nodes.length} rows and {placed.links.length} strands, where a
            strand&rsquo;s thickness is how many token references it carries. A
            component authored with variants — {branching} — is one row that
            opens into its shared base and its variants, and those open into
            their tokens. Activate a token to send it to the token inspector.
            Arrow keys walk the graph: up and down within a layer, left and
            right along a reference.
          </desc>

          {placed.columns.map((column) => (
            <text
              key={column.layer}
              x={column.x}
              y={10}
              className="token-graph__column-label"
            >
              {column.layer} · {column.count}
            </text>
          ))}

          <g className="token-graph__links">
            {placed.links.map((link) => {
              const key = linkKey(link);
              return (
                <path
                  key={key}
                  ref={(element) => {
                    if (element) strands.current.set(key, element);
                    else strands.current.delete(key);
                  }}
                  d={link.d}
                  className="token-graph__link"
                  data-dim={
                    highlight &&
                    !(highlight.has(link.from) && highlight.has(link.to))
                      ? "true"
                      : undefined
                  }
                  style={{ strokeWidth: Math.min(6, 0.6 + link.weight * 0.35) }}
                />
              );
            })}
          </g>

          <g className="token-graph__nodes">
            {placed.nodes.map((node) => (
              <g
                key={node.id}
                tabIndex={0}
                role="button"
                data-node-id={node.id}
                data-layer={node.layer}
                data-kind={node.kind}
                data-leaf={node.kind === "leaf" ? "true" : undefined}
                data-open={node.open ? "true" : undefined}
                data-dim={
                  highlight && !highlight.has(node.id) ? "true" : undefined
                }
                aria-label={describe(node)}
                aria-expanded={node.kind === "leaf" ? undefined : node.open}
                className="token-graph__node"
                /**
                 * The row is drawn at its own origin and *placed* by a
                 * transform, which is the one thing here CSS can interpolate:
                 * opening a group moves every row below it, and a transition
                 * on this carries all of them at once.
                 */
                style={{
                  transform: `translate(${node.x}px, ${node.y + node.h / 2}px)`,
                }}
                onMouseEnter={() => setActive(node.id)}
                onFocus={() => setActive(node.id)}
                onClick={() => onNode(node)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onNode(node);
                    return;
                  }
                  onKeyDown(event, node);
                }}
              >
                <rect
                  x={0}
                  y={-node.h / 2}
                  width={node.w}
                  height={node.h}
                  rx={3}
                  className="token-graph__rect"
                />
                {node.kind !== "leaf" ? (
                  <text x={6} y={0} className="token-graph__caret">
                    {node.open ? "\u25be" : "\u25b8"}
                  </text>
                ) : null}

                <text
                  x={node.kind === "leaf" ? 7 : node.w / 2 + 5}
                  y={0}
                  className="token-graph__label"
                >
                  {node.label}
                </text>

                {/* The drawn label is trimmed to its box; this is the whole
                    name, for a hover and for anyone reading the markup. */}
                <title>{node.title}</title>
              </g>
            ))}
          </g>
        </svg>
      </div>

      <dl className="flex flex-wrap gap-inline-md">
        {LAYERS.map((layer) => (
          <div key={layer} className="flex items-center gap-inline-xs">
            <span className="token-graph__key" data-layer={layer} aria-hidden />
            <dt className="text-caption text-content-primary">{layer}</dt>
            <dd className="text-caption text-content-muted">
              {LAYER_BLURB[layer]}
            </dd>
          </div>
        ))}
      </dl>

      <p className="text-caption max-w-prose text-content-muted">
        Axes:{" "}
        {AXIS_NAMES.map((axis) => `${axis} (${AXES[axis].values.length})`).join(
          " × "
        )}
        . Only the middle column varies on any of them — which is the whole
        argument for the middle column.
      </p>
    </div>
  );
}
