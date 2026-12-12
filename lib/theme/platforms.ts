/**
 * The same token, read back out of the Figma and Swift artifacts.
 *
 * Phase D emitted three targets beside the stylesheet and gated their
 * agreement in `scripts/check-platforms.mjs`. This module is what lets the
 * playground *show* that instead of citing it — and it is deliberately not the
 * gate a second time. The gate reduces every platform's answer to one
 * comparable number and fails if they differ; this reads each artifact for the
 * thing a number throws away, which is what the token is *called* there and how
 * that target spells the value. Agreement is the gate's job and it runs in CI;
 * the page's job is to show the four spellings and the hops between them, so
 * that a reader can see the indirection surviving a change of platform.
 *
 * Only two targets are read here. The CSS and Tailwind columns need nothing
 * from this file: the names are already on every node in `graph.json` as
 * `platforms.{css,tailwind}`, and the resolved CSS value has to come from
 * `getComputedStyle` in the browser anyway — the same habit `TokenInspector`
 * keeps, so the page shows what the cascade actually produced rather than the
 * build's opinion of it.
 *
 * **Server-only, and the reason is bytes.** `values.json` is ~500 KB, the
 * Tokens Studio export ~190 KB and the Swift source ~140 KB. Importing any of
 * them into a client component would ship a resolved copy of the whole token
 * set to answer one question at a time. So this runs at build time, reads the
 * artifacts off disk the way `app/(site)/lab/page.tsx` reads its treatments,
 * and hands the page a table of ~75 rows. Nothing here may be imported from a
 * `"use client"` module; there is no `server-only` package in this project to
 * enforce that, so it is a convention this comment is the whole of.
 *
 * `values.json` is not read at all, which is worth saying because it is the
 * artifact that proves the values carry no syntax. It holds the *resolved*
 * value per slice; the two targets below hold the references as well, and the
 * references are the part worth looking at.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { NODES, refsIn, type TokenNode } from "./graph";
import { AXES, AXIS_DEFAULTS, type AxisName } from "./axes";

const FIGMA = "tokens/generated/figma/tokens.json";
const SWIFT = "tokens/generated/swift/DesignTokens.swift";

/** One step of a target's own reference chain, as that target writes it. */
export type Hop = {
  /** What the token is called here: a Tokens Studio path, a Swift expression. */
  name: string;
  /** Where this answer came from — a token set, an applier, the canonical init. */
  origin: string;
  /** The entry's value, verbatim: a reference, or the literal it bottoms out in. */
  spelling: string;
};

export type Reading = {
  hops: Hop[];
  /**
   * What this target cannot hold faithfully. Stated per row rather than once in
   * prose, because the losses are not uniform — only part of the palette is
   * outside sRGB, and only font stacks lose their fallbacks.
   */
  caveat: string | null;
};

export type Exemplar = {
  /** Dash name, the key `graph.json` and `getComputedStyle` both use. */
  token: string;
  /** Dotted name, which is what Tokens Studio and the token sources call it. */
  dotted: string;
  node: TokenNode;
  /** Why this token is in the view and not another one. */
  why: string;
  /**
   * The axes this token's *answer* depends on — the union of `varies` over the
   * token and everything below it in the graph, not the token's own `varies`.
   *
   * The difference is Phase D's first finding, and `cmp.band.bg` is the row
   * below that shows it: an axis-free token whose resolved value still changes
   * with the theme, because it is a live reference to something that varies. A
   * platform that resolved it eagerly would freeze it at the default theme,
   * which is why Swift emits the component layer as computed properties rather
   * than stored fields. The type ramp used to be the second such row; its
   * weight, tracking and family are now stated on the theme axis, so they vary
   * outright and `varies` and `depends` agree about them.
   */
  depends: AxisName[];
  /**
   * Readings keyed by `depends.map((axis) => selection[axis]).join(".")`.
   *
   * The key is rebuilt on the client from `depends`, which arrives in this same
   * object, so the two sides cannot disagree about the format without the key
   * simply missing. Enumerating only the axes that matter keeps this at 75 rows
   * instead of the 504 a full cross-product of four axes and seven tokens would
   * be — and the row count is itself the claim, since a token that answered the
   * same under every axis would have one row.
   */
  slices: Record<string, { figma: Reading; swift: Reading }>;
};

/**
 * Seven tokens, each carrying something the other six cannot.
 *
 * Chosen the way `check-platforms.mjs` chooses its probes — for what fails if
 * the row is wrong, not for variety. Four of them are that gate's probes, so a
 * reader comparing the page against CI is looking at the same tokens.
 */
const EXEMPLARS: { token: string; why: string }[] = [
  {
    token: "sem-surface-base",
    why: "The plain case: one colour, straight through the colour axis. Flip appearance or contrast and all four columns move together.",
  },
  {
    token: "cmp-band-bg",
    why: "Two hops — component to semantic to primitive — so the layers are on show and not just a value. It is also the one colour on the site that sits outside sRGB, which is where the targets stop agreeing exactly.",
  },
  {
    token: "sem-space-gutter",
    why: "The density axis, in px. Nothing about it is a palette, which is the point: three of the four axes are not colour at all.",
  },
  {
    token: "sem-radius-card",
    why: "The theme axis. Solar rather than brutalist, whose radius is zero — and zero is what a reader that silently failed would return too.",
  },
  {
    token: "sem-tracking-display",
    why: "An em, which the four targets spell four ways: a length with a unit, a Tailwind modifier, a percentage, and a type of its own. Phase C normalised the authored side to em so that this row could exist.",
  },
  {
    token: "sem-text-h1-tracking",
    why: "The same answer as the row above, reached a second way: the ramp states tracking per theme, so this and `sem.tracking.display` are two independent statements of terminal's display tracking. It is also the row that used to alias another semantic — one `var()` on the web and a snapshot everywhere else, the inside of a nested `[data-theme]` scope included.",
  },
  {
    token: "sem-text-h1-family",
    why: "The row that does not line up. Tailwind accepts this name into @theme and emits nothing for it, and Tokens Studio holds one family where the other three hold the whole stack — so this is what a shared structure looks like where the targets genuinely differ.",
  },
];

/* --------------------------------------------------------------------------
 * The artifacts, read once per process.
 * ----------------------------------------------------------------------- */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8");

type FigmaEntry = { value: unknown; type: string };
type FigmaDoc = {
  $themes: { id: string; selectedTokenSets: Record<string, string> }[];
  $metadata: { tokenSetOrder: string[] };
} & Record<string, unknown>;

const isRef = (value: unknown): value is string =>
  typeof value === "string" && /^\{[^}]+\}$/.test(value);

const refBody = (value: string) => value.slice(1, -1).trim();

/** `{prim.color.white}` and `"Inter"` both have to print as one short string. */
const spell = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value);

/* --------------------------------------------------------------------------
 * Reader 1 — the Tokens Studio export.
 *
 * Resolution is by *set activation*, not by cascade: a design file has no
 * cascade, so a reference resolves against whichever sets the chosen theme
 * enabled. That is the whole Figma half of the portability argument, and it is
 * also where the one real structural loss shows up — see `enabledFor`.
 * ----------------------------------------------------------------------- */

function figmaReader(doc: FigmaDoc) {
  const order = doc.$metadata.tokenSetOrder;

  /**
   * Three axes, one group.
   *
   * Tokens Studio's theme model picks one option per group and has no notion of
   * a set that partially overrides another, so theme x appearance x contrast
   * cannot be three independent choices there — they are one `color` group of
   * 24 options, with each `high` set enabled after the `normal` base it is a
   * delta of. Density and expression map one-to-one. This is the only place in
   * the system where the axes are not independent, and it belongs to the tool
   * rather than to the token set; the page says so rather than hiding it behind
   * a row that happens to come out right.
   */
  const enabledFor = (selection: Record<string, string>) => {
    const wanted = [
      `color-${selection.theme}-${selection.appearance}-${selection.contrast}`,
      `density-${selection.density}`,
      `expression-${selection.theme}`,
    ];
    const sets = new Set<string>();
    for (const id of wanted) {
      const theme = doc.$themes.find((candidate) => candidate.id === id);
      if (!theme) throw new Error(`${FIGMA}: no theme "${id}" in $themes`);
      for (const [set, state] of Object.entries(theme.selectedTokenSets)) {
        if (state === "enabled" || state === "source") sets.add(set);
      }
    }
    // Later sets win, which is why `tokenSetOrder` exists and why a `high` set
    // is emitted after the `normal` one it modifies — so the lookup walks the
    // declared order backwards.
    return order.filter((set) => sets.has(set)).reverse();
  };

  const lookup = (sets: string[], dotted: string) => {
    for (const set of sets) {
      let node = doc[set] as Record<string, unknown> | undefined;
      for (const part of dotted.split(".")) {
        node = node?.[part] as Record<string, unknown> | undefined;
        if (node === undefined) break;
      }
      if (node && "value" in node) return { set, entry: node as FigmaEntry };
    }
    return null;
  };

  return function resolve(dotted: string, selection: Record<string, string>) {
    const sets = enabledFor(selection);
    const hops: Hop[] = [];
    let name = dotted;

    for (let hop = 0; hop < 8; hop += 1) {
      const found = lookup(sets, name);
      if (!found)
        throw new Error(`${FIGMA}: no token "${name}" in the enabled sets`);
      hops.push({
        name,
        origin: found.set,
        spelling: spell(found.entry.value),
      });
      if (isRef(found.entry.value)) {
        name = refBody(found.entry.value);
        continue;
      }
      return hops;
    }
    throw new Error(`${FIGMA}: reference chain from ${dotted} did not end`);
  };
}

/* --------------------------------------------------------------------------
 * Reader 2 — the Swift source, parsed as text.
 *
 * Regexes rather than a compiler, the same choice `check-platforms.mjs` makes:
 * reading the file the way a person would is the point, and an emitter asked
 * whether it agrees with itself proves nothing. If the output ever stops being
 * legible to a parser this simple it has probably stopped being legible.
 * ----------------------------------------------------------------------- */

/** `sem.surface.brand-accent` -> `surfaceBrandAccent`, the emitted spelling. */
const swiftIdentifier = (dotted: string) =>
  dotted
    .replace(/^(prim|sem|cmp)[.-]/, "")
    .replace(/[.-]+([a-z0-9])/g, (_, char: string) => char.toUpperCase());

const pascal = (value: string) => value[0].toUpperCase() + value.slice(1);

function swiftReader(source: string) {
  const primitives = new Map<string, string>();
  for (const [, name, expression] of source.matchAll(
    /^ {2}public static let (\w+): [^=]+= (.+)$/gm
  )) {
    primitives.set(name, expression.trim());
  }

  const canonical = new Map<string, string>();
  const block = source.match(
    /static let canonical = Semantics\(\n([\s\S]*?)\n {2}\)/
  );
  if (!block) throw new Error(`${SWIFT}: no canonical initializer`);
  for (const [, name, expression] of block[1].matchAll(
    /^ {4}(\w+): (.+?),?$/gm
  )) {
    canonical.set(name, expression.trim());
  }

  const appliers = new Map<string, Map<string, string>>();
  for (const [, fn, body] of source.matchAll(
    /static func (apply\w+)\(_ semantics: inout Semantics\) \{\n([\s\S]*?)\n {2}\}/g
  )) {
    const assignments = new Map<string, string>();
    for (const [, name, expression] of body.matchAll(
      /semantics\.(\w+) = (.+)$/gm
    )) {
      assignments.set(name, expression.trim());
    }
    appliers.set(fn, assignments);
  }

  /* Every computed property in the file: the component layer, which stores
     nothing and is a view over a resolved `Semantics`. The semantic layer used
     to land here too, back when a facet of the type ramp could alias another
     semantic; it cannot now, so a semantic name in this map would mean the
     alias is back rather than that the page has another kind of row to draw. */
  const computed = new Map<string, string>();
  for (const [, name, body] of source.matchAll(
    /^ {2}public var (\w+): [^{]+\{ (.+) \}$/gm
  )) {
    computed.set(name, body.trim());
  }

  const applierChain = (selection: Record<string, string>) => {
    const names = [
      `applyExpr${pascal(selection.theme)}`,
      `applyDim${pascal(selection.density)}`,
      `applyColor${pascal(selection.theme)}${pascal(selection.appearance)}Normal`,
    ];
    if (selection.contrast === "high") {
      names.push(
        `applyColor${pascal(selection.theme)}${pascal(selection.appearance)}High`
      );
    }
    return names.filter((name) => appliers.has(name)).reverse();
  };

  const semantic = (
    name: string,
    selection: Record<string, string>
  ): { expression: string; origin: string } | null => {
    for (const fn of applierChain(selection)) {
      const assignment = appliers.get(fn)?.get(name);
      if (assignment) return { expression: assignment, origin: `${fn}()` };
    }
    const base = canonical.get(name);
    if (base) return { expression: base, origin: "Semantics.canonical" };
    return null;
  };

  return function resolve(dotted: string, selection: Record<string, string>) {
    const identifier = swiftIdentifier(dotted);
    let current = dotted.startsWith("cmp.")
      ? {
          expression: computed.get(identifier) as string,
          origin: "Components, computed property",
        }
      : dotted.startsWith("prim.")
        ? {
            expression: primitives.get(identifier) as string,
            origin: "Primitives",
          }
        : semantic(identifier, selection);

    const hops: Hop[] = [];
    let name = dotted.startsWith("prim.")
      ? `Primitives.${identifier}`
      : identifier;

    for (let hop = 0; hop < 8; hop += 1) {
      if (!current || current.expression === undefined)
        throw new Error(`${SWIFT}: no token "${dotted}"`);
      hops.push({
        name,
        origin: current.origin,
        spelling: current.expression,
      });

      const expression = current.expression;
      const toPrimitive = expression.match(/^Primitives\.(\w+)$/);
      if (toPrimitive) {
        name = expression;
        current = {
          expression: primitives.get(toPrimitive[1]) as string,
          origin: "Primitives",
        };
        continue;
      }
      const toSemantic = expression.match(/^semantics\.(\w+)$/);
      if (toSemantic) {
        name = toSemantic[1];
        current = semantic(toSemantic[1], selection);
        continue;
      }
      /* A bare lowercase name is a derived facet reading its neighbour — the
         Swift spelling of `var(--sem-font-display)`. Following it is not
         optional: it is the hop through which a theme reaches the type ramp. */
      if (/^[a-z]\w*$/.test(expression)) {
        name = expression;
        current = semantic(expression, selection);
        continue;
      }
      return hops;
    }
    throw new Error(`${SWIFT}: reference chain from ${dotted} did not end`);
  };
}

/* --------------------------------------------------------------------------
 * What each target loses.
 * ----------------------------------------------------------------------- */

/** The sRGB transfer function, which Display P3 shares. */
const linear = (channel: number) =>
  channel <= 0.04045
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);

/** Linear Display P3 to linear sRGB. Both are D65, so there is no adaptation. */
const P3_TO_SRGB = [
  [1.2249401762805566, -0.2249401762805566, 0],
  [-0.0420569610924323, 1.0420569610924324, 0],
  [-0.0196375587073926, -0.0786360454847833, 1.098273604192176],
];

/**
 * Whether a Display P3 colour fits inside sRGB.
 *
 * Twenty lines of matrix rather than `culori`, which the build scripts use
 * freely: `culori` ships no type declarations, and adding `@types/culori` to
 * put one caveat on a page is a worse trade than the matrix. The function is
 * checked against `culori`'s own `inGamut("rgb")` over all 131 primitive
 * colours and agrees on every one.
 *
 * The input is read out of `DesignTokens.swift` rather than from the authored
 * OKLCH, and that is the better question to ask. The claim the page makes is
 * about the *emitted* artifacts, so the gamut verdict should be a fact about
 * one of them: this is the colour Swift will actually render.
 *
 * The epsilon is for the channel that lands on 0 or 1 exactly — a colour on the
 * boundary is inside it, and floating point should not make that a caveat.
 */
function insideSrgb(r: number, g: number, b: number): boolean {
  const rgb = [linear(r), linear(g), linear(b)];
  const epsilon = 1e-4;
  return P3_TO_SRGB.map((row) =>
    row.reduce((sum, factor, i) => sum + factor * rgb[i], 0)
  ).every((channel) => channel >= -epsilon && channel <= 1 + epsilon);
}

/**
 * Whether Tokens Studio had to clamp this colour, judged from Swift's leaf.
 *
 * This is the one caveat neither export can state about itself. Tokens Studio
 * stores hex, so an out-of-gamut colour arrives there already clamped — the
 * same hue at a lower chroma — with nothing in the file recording that it was.
 * Swift carries the colour in Display P3 and needs no clamp, which is the whole
 * reason a native target is in the set. A view that printed the two values side
 * by side without saying this would be quietly arguing the opposite.
 */
function clampedForFigma(hops: Hop[]): boolean {
  const literal = hops[hops.length - 1]?.spelling.match(
    /TokenColor\(red: ([-\d.]+), green: ([-\d.]+), blue: ([-\d.]+)/
  );
  return literal ? !insideSrgb(+literal[1], +literal[2], +literal[3]) : false;
}

/* --------------------------------------------------------------------------
 * The table.
 * ----------------------------------------------------------------------- */

/** The axes a token's answer can depend on, following every edge beneath it. */
function dependsOn(token: string): AxisName[] {
  const seen = new Set<string>();
  const axes = new Set<AxisName>();
  const queue = [token];

  while (queue.length) {
    const current = queue.pop() as string;
    if (seen.has(current) || !NODES[current]) continue;
    seen.add(current);
    for (const axis of NODES[current].varies) axes.add(axis);
    for (const value of Object.values(NODES[current].values)) {
      queue.push(...refsIn(value));
    }
  }
  // Manifest order, so the key a client builds from `depends` is stable
  // whatever order the walk happened to find the axes in.
  return (Object.keys(AXES) as AxisName[]).filter((axis) => axes.has(axis));
}

let cache: Exemplar[] | null = null;

/**
 * The seven rows, resolved on both native targets under every selection that
 * can change their answer.
 *
 * Memoised at module scope: the inputs are two files read once, so in a
 * long-lived server this is computed on the first render of `/playground` and
 * free afterwards.
 */
export function platformExemplars(): Exemplar[] {
  if (cache) return cache;

  const figmaDoc = JSON.parse(read(FIGMA)) as FigmaDoc;
  const resolveFigma = figmaReader(figmaDoc);
  const resolveSwift = swiftReader(read(SWIFT));

  cache = EXEMPLARS.map(({ token, why }) => {
    const node = NODES[token];
    if (!node) throw new Error(`platforms: no token "${token}" in graph.json`);

    const depends = dependsOn(token);
    const dotted = node.platforms.figma.path;

    /* Only the axes in `depends` are enumerated; the rest sit at their manifest
       default, where they cannot affect the answer by construction. */
    const selections = depends.reduce<Record<string, string>[]>(
      (acc, axis) =>
        acc.flatMap((selection) =>
          (AXES[axis].values as readonly string[]).map((value) => ({
            ...selection,
            [axis]: value,
          }))
        ),
      [{ ...(AXIS_DEFAULTS as Record<string, string>) }]
    );

    const slices: Exemplar["slices"] = {};
    for (const selection of selections) {
      const key = depends.map((axis) => selection[axis]).join(".");
      const figmaHops = resolveFigma(dotted, selection);
      const swiftHops = resolveSwift(dotted, selection);

      const clamped = clampedForFigma(swiftHops);
      const stack = node.type === "fontFamily";

      slices[key] = {
        figma: {
          hops: figmaHops,
          caveat: clamped
            ? `Outside sRGB. Tokens Studio stores hex, so this arrived clamped — the same colour, less saturated — and the export cannot say so itself.`
            : stack
              ? `Tokens Studio holds one family name where the other three carry the whole fallback stack.`
              : null,
        },
        swift: {
          hops: swiftHops,
          caveat: clamped
            ? `Display P3 holds this colour as authored, with no clamp. This is the difference the native target exists for.`
            : null,
        },
      };
    }

    return { token, dotted, node, why, depends, slices };
  });

  return cache;
}

/* --------------------------------------------------------------------------
 * One more consumer: the social card.
 * ----------------------------------------------------------------------- */

let figmaDocCache: FigmaDoc | null = null;
let figmaResolveCache: ReturnType<typeof figmaReader> | null = null;

/**
 * Resolve tokens to the literal values the Tokens Studio export carries.
 *
 * `app/og.png/route.tsx` renders the social card through satori, which is not
 * a browser: there is no cascade for it to read, no custom properties, and no
 * `oklch()` parser. So the card cannot consume the stylesheet — it has to be
 * handed values.
 *
 * It is handed *these* values rather than `values.json`'s because this export
 * is the one that already holds sRGB hex. `values.json` keeps colours as OKLCH
 * components, which is right for a set that refuses to carry any platform's
 * syntax, but turning them into something satori accepts would mean a colour
 * conversion in TypeScript — and this file's own sRGB matrix above exists
 * precisely because adding `culori` to the typed side was judged not worth one
 * caveat. A PNG is sRGB regardless, so the clamp Tokens Studio applied is not
 * a loss here: it is the gamut the output actually has.
 *
 * Reuses `figmaReader`, so the card walks the same set activation and the same
 * reference chain the playground shows and `check-platforms.mjs` gates. There
 * is no second resolver to disagree with it.
 */
export function figmaValues(
  tokens: string[],
  selection: Record<string, string>
): Record<string, string> {
  if (!figmaDocCache) {
    figmaDocCache = JSON.parse(read(FIGMA)) as FigmaDoc;
    figmaResolveCache = figmaReader(figmaDocCache);
  }
  const resolve = figmaResolveCache!;

  return Object.fromEntries(
    tokens.map((token) => {
      const node = NODES[token];
      if (!node)
        throw new Error(`platforms: no token "${token}" in graph.json`);
      const hops = resolve(node.platforms.figma.path, {
        ...(AXIS_DEFAULTS as Record<string, string>),
        ...selection,
      });
      /* The last hop is the one that stopped being a reference. */
      return [token, hops[hops.length - 1].spelling];
    })
  );
}
