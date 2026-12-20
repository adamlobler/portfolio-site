/**
 * The geometry half of the token figure: pure maths, no React, no DOM, no
 * dependency. It takes the token graph plus the set of groups the viewer has
 * opened and returns rectangles and path strings in an abstract viewBox.
 *
 * Kept separate from the component for the usual reason — a layered layout is
 * the part that is easy to get subtly wrong and hard to debug through a
 * screenshot — and from `graph.ts` because this one does depend on UI state.
 *
 * Column order is `component → semantic → primitive`, left to right, matching
 * both `LAYERS` and the direction the inspector prints a chain in: every arrow
 * in the figure points the way a reference points.
 */

import { AXIS_NAMES, type AxisName } from "./axes";
import {
  LAYERS,
  NODES,
  TOKEN_NAMES,
  allEdges,
  familiesIn,
  familyKey,
  groupKey,
  type Layer,
} from "./graph";

export type NodeKind = "family" | "group" | "leaf";

export type DisplayNode = {
  /** A family key, a group key, or — for a child row — a token name. */
  id: string;
  layer: Layer;
  /** What is drawn, already trimmed to fit the node. */
  label: string;
  /** The untruncated text, for the tooltip and the accessible name. */
  title: string;
  group: string;
  family: string;
  tokens: string[];
  varies: AxisName[];
  kind: NodeKind;
  /** The row this one sits under, if any. */
  parent: string | null;
  /** How far in it is drawn: 0 for a top-level row. */
  level: number;
  /** Families and groups: whether this row is open. */
  open: boolean;
};

export type DisplayLink = { from: string; to: string; weight: number };

export type PlacedNode = DisplayNode & {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** The two endpoints of a strand, kept so the figure can tween between two
 *  layouts: `d` is derived from these, and a string cannot be interpolated. */
export type LinkPorts = { ax: number; ay: number; bx: number; by: number };

export type PlacedLink = DisplayLink & { d: string; ports: LinkPorts };

/** The curve between two ports. Flat ends, so strands leave and arrive level. */
export const curve = ({ ax, ay, bx, by }: LinkPorts): string => {
  const bend = (bx - ax) / 2;
  return `M${ax},${ay}C${ax + bend},${ay} ${bx - bend},${by} ${bx},${by}`;
};

/** A strand's identity across layouts — unique, since links are deduped. */
export const linkKey = (link: DisplayLink) => `${link.from}\u0000${link.to}`;

export type Layout = {
  nodes: PlacedNode[];
  links: PlacedLink[];
  width: number;
  height: number;
  columns: { layer: Layer; x: number; w: number; count: number }[];
};

export type Filter = {
  layers: ReadonlySet<Layer> | null;
  type: string | null;
};

const COLUMN_W = 184;
const COLUMN_GAP = 120;
const NODE_GAP = 6;
const MIN_H = 14;
const PAD = 8;
/** Room above the first node for the column's own label. */
const HEAD_H = 20;
/** An open group's own row, which stays put as the thing you click to close. */
const HEADER_H = 17;
/** One token inside an open group. */
const LEAF_H = 15;
/** How far a child row is inset from its group. */
const INDENT = 14;
/** Roughly the tallest the figure should get before it stops being one look. */
const TARGET_H = 600;

/**
 * Widest a character of the mono ramp gets, in user units. The real size comes
 * from `--sem-text-caption-size`, which moves with the density axis, and this
 * module is pure so it cannot measure — so it budgets for the widest density
 * and lets the roomier ones run slightly short of the edge. Overshooting that
 * guess is what put `--cmp-button-primary-bg-active` through the side of its
 * box.
 */
const CHAR_W = 7.4;

function fit(text: string, width: number): string {
  const budget = Math.max(4, Math.floor((width - 14) / CHAR_W));
  return text.length <= budget ? text : `${text.slice(0, budget - 1)}…`;
}

/**
 * A child row drops whatever its parent row already says:
 * `cmp-button-primary-bg-active` under `button-primary` reads as `bg-active`,
 * and the `button-primary` group under the `button` family reads as
 * `primary`. Repeating the parent's name in every child spends the whole
 * width restating the row above — and those were the names that overflowed.
 *
 * Handles the layer prefix a token name carries and a group name does not.
 */
function trimPrefix(text: string, head: string): string {
  const withLayer = `${text.split("-")[0]}-${head}-`;
  if (text.startsWith(withLayer)) return text.slice(withLayer.length);
  if (text.startsWith(`${head}-`)) return text.slice(head.length + 1);
  return text;
}

/**
 * Which tokens are drawn, given the filter chips. A layer filter hides whole
 * columns; a `$type` filter (color, dimension, shadow…) cuts across them,
 * which is the more interesting of the two — it shows that the colour spine
 * and the dimension spine are almost disjoint graphs sharing a component layer.
 */
function visibleTokens(filter: Filter): string[] {
  return TOKEN_NAMES.filter((name) => {
    const node = NODES[name];
    if (filter.layers && !filter.layers.has(node.layer)) return false;
    if (filter.type && node.type !== filter.type) return false;
    return true;
  });
}

/**
 * What is on screen.
 *
 * Up to three levels: a family row for the families that actually branch,
 * the group rows inside it, and — for an open group — one row per token.
 * A family with a single group gets no row of its own, because a box around
 * `card` containing `card` tells nobody anything; its group sits at the top
 * level instead. Six families branch today, and `button` is the shape the
 * whole thing exists for: a shared base plus three variant skins, authored in
 * one file as one component and drawn as one row.
 *
 * Every row survives its own opening as the thing you click to close, and
 * edges always attach to the deepest open row, so an open group shows
 * per-token references rather than its own aggregate.
 */
export function displayGraph(
  expanded: ReadonlySet<string>,
  filter: Filter
): { nodes: DisplayNode[]; links: DisplayLink[] } {
  const visible = visibleTokens(filter);
  const branching = new Set(
    [...familiesIn(visible)]
      .filter(([, groups]) => groups.size > 1)
      .map(([key]) => key)
  );

  const rows = new Map<string, DisplayNode>();
  /** The id an edge should attach to, per token. */
  const endpointOf = new Map<string, string>();

  const row = (
    id: string,
    kind: NodeKind,
    level: number,
    parent: string | null,
    token: string
  ) => {
    const node = NODES[token];
    const existing = rows.get(id);
    const made: DisplayNode = existing ?? {
      id,
      layer: node.layer,
      label: "",
      title: "",
      group: node.group ?? "ungrouped",
      family: node.family ?? "ungrouped",
      tokens: [],
      varies: [],
      kind,
      parent,
      level,
      open: kind === "leaf" ? false : expanded.has(id),
    };
    made.tokens.push(token);
    for (const axis of node.varies)
      if (!made.varies.includes(axis)) made.varies.push(axis);
    rows.set(id, made);
    return made;
  };

  for (const name of visible) {
    const fam = familyKey(name);
    const group = groupKey(name);
    const nested = branching.has(fam);

    let parent: string | null = null;
    let level = 0;

    if (nested) {
      const familyRow = row(fam, "family", 0, null, name);
      if (!familyRow.open) {
        endpointOf.set(name, fam);
        continue;
      }
      parent = fam;
      level = 1;
    }

    const groupRow = row(group, "group", level, parent, name);
    if (!groupRow.open) {
      endpointOf.set(name, group);
      continue;
    }

    row(name, "leaf", level + 1, group, name);
    endpointOf.set(name, name);
  }

  const leafWidth = (level: number) => COLUMN_W - level * INDENT;

  for (const node of rows.values()) {
    node.varies.sort((a, b) => AXIS_NAMES.indexOf(a) - AXIS_NAMES.indexOf(b));
    const width = leafWidth(node.level);

    if (node.kind === "leaf") {
      node.title = `--${node.id}`;
      node.label = fit(trimPrefix(node.id, node.group), width);
      continue;
    }

    if (node.kind === "family") {
      node.title = node.family;
      node.label = fit(`${node.family} ${node.tokens.length}`, width);
      continue;
    }

    // A group inside its family drops the family's name: `button-primary`
    // under `button` is just `primary`, and the shared base reads as `base`.
    const nested = node.parent !== null;
    const short = nested ? trimPrefix(node.group, node.family) : node.group;
    node.title = node.group;
    node.label = fit(
      `${nested && short === node.group ? "base" : short} ${node.tokens.length}`,
      width
    );
  }

  const weights = new Map<string, number>();
  for (const edge of allEdges()) {
    const from = endpointOf.get(edge.from);
    const to = endpointOf.get(edge.to);
    if (!from || !to || from === to) continue;
    const key = `${from}\u0000${to}`;
    weights.set(key, (weights.get(key) ?? 0) + 1);
  }

  const links = [...weights].map(([key, weight]) => {
    const [from, to] = key.split("\u0000");
    return { from, to, weight };
  });

  return { nodes: [...rows.values()], links };
}

/**
 * Place the rows in three columns and route the links between them.
 *
 * Ordering is settled on the *collapsed* graph — every node counts as its
 * group — and children are then slotted in under their parent. That is what
 * makes opening a group feel like opening an accordion instead of reshuffling
 * the figure: the rows you were looking at do not move sideways or swap
 * places, the group simply grows downwards.
 *
 * Within a column, heights are proportional to token count so a column reads
 * as a mass budget, and order comes from a few barycentre sweeps — each row
 * slides towards the average position of what it connects to, alternating
 * direction, the cheap classic for layered crossing reduction. A full Sankey
 * solver would buy very little here: the graph is three ranks deep and the
 * rank assignment is fixed by the architecture rather than inferred.
 */
export function layout(
  nodes: DisplayNode[],
  links: DisplayLink[],
  options: { scale?: number } = {}
): Layout {
  const roots = nodes.filter((node) => node.parent === null);
  const children = new Map<string, DisplayNode[]>();
  for (const node of nodes) {
    if (!node.parent) continue;
    const list = children.get(node.parent) ?? [];
    list.push(node);
    children.set(node.parent, list);
  }
  // Alphabetical inside an open row: predictable, and it matches the order
  // the inspector lists the same tokens in.
  for (const list of children.values())
    list.sort((a, b) => a.id.localeCompare(b.id));

  const byLayer = LAYERS.map((layer) =>
    roots.filter((node) => node.layer === layer)
  );

  const columnMass = byLayer.map((column) =>
    column.reduce((total, node) => total + node.tokens.length, 0)
  );
  const heaviest = Math.max(1, ...columnMass);
  const unit = options.scale ?? Math.min(9, Math.max(1.4, TARGET_H / heaviest));

  /**
   * Every endpoint counts as its top-level row, so ordering ignores what is
   * open. This is what makes opening a row feel like an accordion rather than
   * a reshuffle: the rows you were looking at keep their places, and the one
   * you opened simply grows downwards.
   */
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const groupOf = new Map<string, string>();
  for (const node of nodes) {
    let current: DisplayNode | undefined = node;
    while (current?.parent) current = byId.get(current.parent);
    groupOf.set(node.id, current?.id ?? node.id);
  }

  const outgoing = new Map<string, Map<string, number>>();
  const incoming = new Map<string, Map<string, number>>();
  for (const link of links) {
    const from = groupOf.get(link.from);
    const to = groupOf.get(link.to);
    if (!from || !to || from === to) continue;
    const out = outgoing.get(from) ?? new Map<string, number>();
    out.set(to, (out.get(to) ?? 0) + link.weight);
    outgoing.set(from, out);
    const back = incoming.get(to) ?? new Map<string, number>();
    back.set(from, (back.get(from) ?? 0) + link.weight);
    incoming.set(to, back);
  }

  const order = new Map<string, number>();
  byLayer.forEach((column) => {
    // Stable seed: biggest first, then alphabetical, so the figure does not
    // reshuffle between renders or between machines.
    [...column]
      .sort(
        (a, b) =>
          b.tokens.length - a.tokens.length || a.title.localeCompare(b.title)
      )
      .forEach((node, i) => order.set(node.id, i));
  });

  const barycentre = (node: DisplayNode, side: "up" | "down") => {
    const edges = (side === "down" ? outgoing : incoming).get(node.id);
    if (!edges || edges.size === 0) return order.get(node.id) ?? 0;
    let total = 0;
    let weight = 0;
    for (const [other, w] of edges) {
      total += (order.get(other) ?? 0) * w;
      weight += w;
    }
    return weight === 0 ? (order.get(node.id) ?? 0) : total / weight;
  };

  for (let pass = 0; pass < 4; pass++) {
    const side = pass % 2 === 0 ? "down" : "up";
    const columns = side === "down" ? byLayer : [...byLayer].reverse();
    for (const column of columns) {
      column
        .map((node) => ({ node, score: barycentre(node, side) }))
        .sort(
          (a, b) =>
            a.score - b.score || a.node.title.localeCompare(b.node.title)
        )
        .forEach((entry, i) => order.set(entry.node.id, i));
    }
  }

  const placed = new Map<string, PlacedNode>();
  let height = 0;

  byLayer.forEach((column, columnIndex) => {
    const x = columnIndex * (COLUMN_W + COLUMN_GAP) + PAD;
    let y = PAD + HEAD_H;

    const place = (node: DisplayNode) => {
      const h =
        node.kind === "leaf"
          ? LEAF_H
          : node.open
            ? HEADER_H
            : Math.max(MIN_H, node.tokens.length * unit);

      placed.set(node.id, {
        ...node,
        x: x + node.level * INDENT,
        y,
        w: COLUMN_W - node.level * INDENT,
        h,
      });
      y += h;

      for (const kid of children.get(node.id) ?? []) {
        y += 1;
        place(kid);
      }
    };

    [...column]
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      .forEach((node) => {
        place(node);
        y += NODE_GAP;
      });

    height = Math.max(height, y);
  });

  // Links leave a row's right edge and arrive at the next row's left edge,
  // spread down each edge in link order so parallel strands stay
  // distinguishable instead of collapsing onto one point.
  const portCursor = new Map<string, number>();
  const portCount = new Map<string, number>();
  for (const link of links) {
    const out = `${link.from}:out`;
    const into = `${link.to}:in`;
    portCount.set(out, (portCount.get(out) ?? 0) + 1);
    portCount.set(into, (portCount.get(into) ?? 0) + 1);
  }

  const port = (id: string, side: "out" | "in") => {
    const node = placed.get(id);
    if (!node) return null;
    const key = `${id}:${side}`;
    const total = portCount.get(key) ?? 1;
    const index = portCursor.get(key) ?? 0;
    portCursor.set(key, index + 1);
    const inset = node.h / (total + 1);
    return {
      x: side === "out" ? node.x + node.w : node.x,
      y: node.y + inset * (index + 1),
    };
  };

  const placedLinks: PlacedLink[] = [];
  for (const link of links) {
    const a = port(link.from, "out");
    const b = port(link.to, "in");
    if (!a || !b) continue;
    const ports = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
    placedLinks.push({ ...link, ports, d: curve(ports) });
  }

  return {
    nodes: [...placed.values()],
    links: placedLinks,
    width: LAYERS.length * (COLUMN_W + COLUMN_GAP) - COLUMN_GAP + PAD * 2,
    height: height + PAD,
    columns: LAYERS.map((layer, i) => ({
      layer,
      x: i * (COLUMN_W + COLUMN_GAP) + PAD,
      w: COLUMN_W,
      count: byLayer[i].reduce((total, n) => total + n.tokens.length, 0),
    })),
  };
}
