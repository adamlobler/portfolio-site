/**
 * The reading half of the token system: `tokens/generated/graph.json` plus the
 * three lookups the inspector needs.
 *
 * Deliberately not a client module — it is pure, so the playground's server
 * components can use it too, and the JSON only enters a browser bundle because
 * the inspector (a client component) imports from here.
 */

import graph from "../../tokens/generated/graph.json";
import { AXES, AXIS_DEFAULTS, type AxisName, type AxisSelection } from "./axes";

export type Layer = "primitive" | "semantic" | "component";

export type TokenNode = {
  layer: Layer;
  type: string | null;
  group: string | null;
  /** The first path segment of `group`: `button-primary` sits in `button`. */
  family: string | null;
  /** The Tailwind theme variable this maps onto, for semantic tokens. */
  tailwind: string | null;
  /**
   * What the token is called on each emitted platform. `tailwind` above holds
   * the same value and stays where it is, because it is the one projection
   * this page itself consumes; the others arrived with the Figma and Swift
   * emitters and are what a reader would have to type on those targets.
   */
  platforms: {
    css: string;
    tailwind: string | null;
    figma: { path: string; type: string };
    swift: { symbol: string; type: string };
  };
  /** Axes the token's value depends on. Empty for an axis-free token. */
  varies: AxisName[];
  /** Authored value per axis slice, keyed by the coordinates joined with ".". */
  values: Record<string, string>;
};

/** The axis-free slice — a token emitted into plain `:root`. */
export const DEFAULT_SLICE = graph.slices.default;

export const NODES = graph.nodes as unknown as Record<string, TokenNode>;

export const TOKEN_NAMES = Object.keys(NODES);

export const LAYERS: Layer[] = ["component", "semantic", "primitive"];

const REF = /\{([^}]+)\}/g;

/**
 * `{prim.color.white}` → `prim-color-white`.
 *
 * Safe as a pure string transform because of the one naming rule the build
 * enforces: references may only ever point at a root with no axis coordinates
 * (`prim.*` or the canonical `sem.*`), so there is nothing to strip.
 */
export const refToName = (ref: string) => ref.trim().split(".").join("-");

export const refsIn = (value: string) =>
  [...value.matchAll(REF)].map((match) => refToName(match[1]));

/**
 * The authored value that applies under `selection`, and which slice it came
 * from. Falls back the way the CSS cascade does: an exact slice, else the same
 * slice at the default contrast (`high` blocks are deltas and most names have
 * none), else the axis-free `:root` value.
 */
export function authoredFor(
  node: TokenNode,
  selection: AxisSelection
): { slice: string; value: string } {
  if (node.varies.length === 0) {
    return { slice: DEFAULT_SLICE, value: node.values[DEFAULT_SLICE] };
  }

  const key = (overrides: Partial<AxisSelection> = {}) =>
    node.varies.map((axis) => overrides[axis] ?? selection[axis]).join(".");

  for (const candidate of [
    key(),
    key({ contrast: AXIS_DEFAULTS.contrast as AxisSelection["contrast"] }),
    DEFAULT_SLICE,
  ]) {
    const value = node.values[candidate];
    if (value !== undefined) return { slice: candidate, value };
  }
  return { slice: DEFAULT_SLICE, value: "" };
}

export type ChainStep = {
  name: string;
  node: TokenNode;
  /** Which axis slice this step's value was read from. */
  slice: string;
  authored: string;
  /** The next token down, if this step is a reference. */
  next: string | null;
};

/**
 * The full reference chain for one token under one selection:
 * `cmp-button-primary-bg → sem-action-primary → prim-color-violet-500`.
 *
 * Every link is a real edge in the authored JSON, which is why this is worth
 * showing: it is the architecture rule (component → semantic → primitive) made
 * visible, and the build fails if a token ever skips a step.
 */
export function chainFor(name: string, selection: AxisSelection): ChainStep[] {
  const steps: ChainStep[] = [];
  const seen = new Set<string>();
  let current: string | null = name;

  while (current && !seen.has(current)) {
    seen.add(current);
    const node = NODES[current];
    if (!node) break;
    const { slice, value } = authoredFor(node, selection);
    const next = refsIn(value)[0] ?? null;
    steps.push({ name: current, node, slice, authored: value, next });
    current = next;
  }
  return steps;
}

/** Human label for a slice key, e.g. `violet.dark.high` → `theme: violet …`. */
export function describeSlice(node: TokenNode, slice: string): string {
  if (slice === DEFAULT_SLICE) return ":root default";
  return slice
    .split(".")
    .map((value, i) => `${node.varies[i]}: ${value}`)
    .join(", ");
}

export { AXES };

/* ---------------------------------------------------------------------------
 * Structure, rather than one chain at a time.
 *
 * `chainFor` answers "where does this one token come from", which is what the
 * inspector asks. The figure on the playground asks the opposite question —
 * what shape is the whole graph — so it needs edges in bulk, in both
 * directions, and aggregated to something a person can actually look at.
 * ------------------------------------------------------------------------ */

export type Edge = { from: string; to: string };

/**
 * Every reference edge in the system, as a union across *all* axis slices
 * rather than the ones a given selection resolves to.
 *
 * Deliberate: `sem-surface-base` points at `prim-color-white` under one theme
 * and `prim-color-neutral-950` under another, and both are real structure. A
 * selection-filtered graph would redraw itself on every axis flip and would
 * understate the fan-out, which is the thing worth showing. The active
 * selection is drawn as emphasis on top of this, not as a filter of it.
 */
export const allEdges: () => Edge[] = memo(() => {
  const edges: Edge[] = [];
  const seen = new Set<string>();

  for (const from of TOKEN_NAMES) {
    for (const value of Object.values(NODES[from].values)) {
      for (const to of refsIn(value)) {
        // A reference to something outside the graph would be a build bug,
        // but the figure should not be the thing that crashes over it.
        if (!NODES[to]) continue;
        const key = `${from}>${to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ from, to });
      }
    }
  }
  return edges;
});

/** `token -> the tokens it references`, deduped. */
export const forwardIndex: () => Record<string, string[]> = memo(() =>
  indexBy(allEdges(), "from", "to")
);

/**
 * `token -> the tokens that reference it`. The JSON carries forward edges
 * only, so this is derived; it is what makes "17 component tokens sit on this
 * one primitive" answerable.
 */
export const reverseIndex: () => Record<string, string[]> = memo(() =>
  indexBy(allEdges(), "to", "from")
);

function indexBy(
  edges: Edge[],
  key: "from" | "to",
  value: "from" | "to"
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const edge of edges) (out[edge[key]] ??= []).push(edge[value]);
  return out;
}

/**
 * The transitive closure around one token, following every edge rather than
 * `chainFor`'s first one. Both sets exclude `name` itself so a caller can tell
 * "the node you are on" from "everything it touches".
 */
export function traceFrom(name: string): {
  up: Set<string>;
  down: Set<string>;
} {
  return {
    down: walk(name, forwardIndex()),
    up: walk(name, reverseIndex()),
  };
}

function walk(start: string, index: Record<string, string[]>): Set<string> {
  const out = new Set<string>();
  const queue = [...(index[start] ?? [])];

  while (queue.length) {
    const next = queue.pop() as string;
    if (next === start || out.has(next)) continue;
    out.add(next);
    queue.push(...(index[next] ?? []));
  }
  return out;
}

export const groupKey = (name: string) =>
  `${NODES[name].layer}:${NODES[name].group ?? "ungrouped"}`;

/**
 * A family's key, namespaced away from `groupKey` because the two collide:
 * the `button` family contains a `button` group (the shared base tokens that
 * every variant sits on), and they are different rows.
 */
export const familyKey = (name: string) =>
  `fam:${NODES[name].layer}:${NODES[name].family ?? "ungrouped"}`;

/**
 * Which groups each family contains, within a given set of tokens.
 *
 * A family with one group is not worth a row of its own — `card` would just
 * be a box around `card` — so callers use this to decide where to start the
 * nesting. Six families branch today: `button`, `tag`, `theme-panel`, the
 * primitive `color` and `font` ramps, and the semantic `text` ramp.
 */
export function familiesIn(names: Iterable<string>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const name of names) {
    const key = familyKey(name);
    const groups = out.get(key) ?? new Set<string>();
    groups.add(groupKey(name));
    out.set(key, groups);
  }
  return out;
}

/**
 * Module-scope memo. The input is a static JSON import, so every derivation
 * here is computed once per process and then free — which matters because the
 * figure recomputes highlights on hover.
 */
function memo<T>(compute: () => T): () => T {
  let value: T | undefined;
  let done = false;
  return () => {
    if (!done) {
      value = compute();
      done = true;
    }
    return value as T;
  };
}
