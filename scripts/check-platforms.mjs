#!/usr/bin/env node
/**
 * The platform-agnosticism gate.
 *
 * Contrast is gated. The type scale is gated. "The same token resolves to the
 * same value on three platforms" was, until this file, a claim — and a claim
 * about generated output is worth exactly as much as the check that reads it.
 *
 * So this reads the three committed artifacts *as artifacts*: it parses
 * `values.json`, the Tokens Studio export and the Swift source, resolves a
 * handful of tokens through each one's own reference mechanism, and compares
 * the answers. It deliberately imports nothing from `tokens/lib/` — not the
 * model, not the transforms, not the axis manifest. An emitter and its own
 * checker agreeing proves nothing; three independent readers agreeing is the
 * only version of this that can fail for a real reason.
 *
 * What it resolves, and why each one is here:
 *
 *   sem.surface.base    glass / dark / normal   the plan's example: one colour
 *                                               through the colour axis
 *   sem.surface.base    glass / dark / high     the same name again, to prove
 *                                               the `high` delta lands on top
 *                                               of its base on all three
 *   cmp.band.bg         glass / dark            two reference hops — component
 *                                               to semantic to primitive — so
 *                                               the *layers* are checked, not
 *                                               just a value
 *   sem.space.gutter    compact                 the density axis, in px
 *   sem.radius.card     solar                   the theme axis. Solar, not
 *                                               brutalist: brutalist's radius
 *                                               is zero, and zero is what a
 *                                               broken reader returns too
 *   sem.tracking.display terminal               `em` — the one unit the three
 *                                               spell three ways (a ratio, a
 *                                               percentage, and a type of its
 *                                               own), and terminal is the only
 *                                               theme that tracks display type
 *                                               positively
 *   sem.text.h1.tracking terminal               the same answer reached a
 *                                               second way. The ramp states
 *                                               weight, tracking and family per
 *                                               theme, so this and the row above
 *                                               are two independent statements
 *                                               of terminal's display tracking —
 *                                               and the one place the three
 *                                               targets can disagree while every
 *                                               individual token still looks
 *                                               right
 *
 * Colours are compared in sRGB, to within one 8-bit step, because that is all
 * the precision Figma has: the web carries OKLCH through to the browser, Swift
 * converts to Display P3 and Tokens Studio gets clamped hex, so agreeing to a
 * channel in the narrowest of the three spaces is the strongest statement they
 * can all truthfully make.
 *
 * Part of the palette is outside sRGB, and comparing those honestly takes one
 * extra step: both the OKLCH and the P3 reading are brought down with the same
 * chroma clamp Figma's export already had applied to it, so the three meet on
 * the colour Figma can hold rather than on the one it cannot. What that
 * comparison *cannot* see is the thing the native target is for — that the P3
 * value never needed clamping in the first place. The row for a clamped probe
 * says so, because a gate that quietly flattened the difference would be
 * arguing against the reason Swift is here.
 */
import { readFile } from "node:fs/promises";
import { clampChroma, converter, inGamut } from "culori";

const toRgb = converter("rgb");
const srgbOk = inGamut("rgb");

const VALUES = "tokens/generated/values.json";
const FIGMA = "tokens/generated/figma/tokens.json";
const SWIFT = "tokens/generated/swift/DesignTokens.swift";

/** The selections and names to resolve. See the header for why each is here. */
const PROBES = [
  {
    token: "sem.surface.base",
    selection: {
      theme: "glass",
      appearance: "dark",
      contrast: "normal",
      density: "comfortable",
    },
  },
  {
    token: "sem.surface.base",
    selection: {
      theme: "glass",
      appearance: "dark",
      contrast: "high",
      density: "comfortable",
    },
  },
  {
    token: "cmp.band.bg",
    selection: {
      theme: "glass",
      appearance: "dark",
      contrast: "normal",
      density: "comfortable",
    },
  },
  {
    token: "sem.space.gutter",
    selection: {
      theme: "glass",
      appearance: "light",
      contrast: "normal",
      density: "compact",
    },
  },
  {
    token: "sem.radius.card",
    selection: {
      theme: "solar",
      appearance: "light",
      contrast: "normal",
      density: "comfortable",
    },
  },
  {
    token: "sem.tracking.display",
    selection: {
      theme: "terminal",
      appearance: "light",
      contrast: "normal",
      density: "comfortable",
    },
  },
  {
    token: "sem.text.h1.tracking",
    selection: {
      theme: "terminal",
      appearance: "light",
      contrast: "normal",
      density: "comfortable",
    },
  },
];

const dotted = (name) => name.split(".").join("-");
const isRef = (value) => typeof value === "string" && /^\{[^}]+\}$/.test(value);
const refBody = (value) => value.slice(1, -1).trim();

// ---------------------------------------------------------------------------
// The comparable form. Three platforms, one vocabulary to argue in.
// ---------------------------------------------------------------------------

const channel = (c) => Math.round(Math.min(1, Math.max(0, c)) * 255);

/** An sRGB colour as four 8-bit channels — the coarsest of the three, so the
    one they can all be held to. */
function srgb({ r, g, b, alpha }) {
  return {
    kind: "color",
    channels: [
      channel(r),
      channel(g),
      channel(b),
      Math.round((alpha ?? 1) * 255),
    ],
  };
}

const length = (px) => ({ kind: "length", px });
const ratio = (em) => ({ kind: "em", em });

function describe(comparable) {
  if (comparable.kind === "color") {
    const [r, g, b, a] = comparable.channels;
    return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
  }
  return comparable.kind === "length"
    ? `${comparable.px}px`
    : `${comparable.em}em`;
}

/** Equal to within one 8-bit channel, or to six decimal places for a number. */
function agrees(a, b) {
  if (a.kind !== b.kind) return false;
  if (a.kind === "color") {
    return a.channels.every((value, i) => Math.abs(value - b.channels[i]) <= 1);
  }
  const [x, y] = a.kind === "length" ? [a.px, b.px] : [a.em, b.em];
  return Math.abs(x - y) < 1e-6;
}

// ---------------------------------------------------------------------------
// Reader 1 — values.json.
// ---------------------------------------------------------------------------

/**
 * Resolution here follows *references*, never the `value` stored beside them.
 *
 * The stored value is the default axis slice's, which is the right thing for a
 * consumer that wants the defaults and the wrong thing for this check: a
 * reference chain that leaves the slice it started in — a component token
 * reaching `sem.surface.brand` → a theme-varying primitive — would silently
 * answer with glass's value under any other theme. Following the chain is what
 * the cascade does, so it is what a reader has to do.
 */
function valuesReader(doc) {
  const { primitive, semanticCanonical, semanticSlices, component } =
    doc.layers;

  const sliceFor = (selection) => {
    /* Reverse of emit order: the most specific block that states a name wins,
       which is what selector specificity does on the web. */
    const matches = semanticSlices.filter((slice) =>
      Object.entries(slice.axes).every(
        ([axis, value]) => selection[axis] === value
      )
    );
    const rank = (slice) => (slice.complete ? 0 : 1);
    return matches.sort((a, b) => rank(b) - rank(a));
  };

  function entryFor(name, selection) {
    if (name.startsWith("prim-")) return primitive[name];
    if (name.startsWith("cmp-")) return component[name];
    for (const slice of sliceFor(selection)) {
      if (slice.tokens[name]) return slice.tokens[name];
    }
    return semanticCanonical[name];
  }

  return function resolve(token, selection) {
    let name = dotted(token);
    for (let hop = 0; hop < 8; hop += 1) {
      const entry = entryFor(name, selection);
      if (!entry) throw new Error(`${VALUES}: no token "${name}"`);
      if (entry.reference) {
        name = dotted(refBody(entry.reference));
        continue;
      }
      const value = entry.value;
      if (entry.type === "color") {
        const color =
          value.colorSpace === "oklch"
            ? {
                mode: "oklch",
                l: value.components[0],
                c: value.components[1],
                h: value.components[2],
              }
            : {
                mode: "rgb",
                r: value.components[0],
                g: value.components[1],
                b: value.components[2],
              };
        const withAlpha = { ...color, alpha: value.alpha ?? 1 };
        /* Chroma clamped rather than channel clipped, which is the same choice
           `figmaColor` makes and for the same reason: a clipped channel is a
           different hue, a clamped chroma is the same colour less saturated.
           Clipping here would make the gate fail on every out-of-sRGB token
           and blame the wrong platform. */
        return {
          ...srgb(toRgb(clampChroma(withAlpha, "rgb"))),
          clamped: !srgbOk(withAlpha),
        };
      }
      if (value && typeof value === "object" && "unit" in value) {
        return value.unit === "em" ? ratio(value.value) : length(value.value);
      }
      throw new Error(
        `${VALUES}: token "${name}" is a ${entry.type}, which this gate cannot compare`
      );
    }
    throw new Error(
      `${VALUES}: reference chain from ${token} did not terminate`
    );
  };
}

// ---------------------------------------------------------------------------
// Reader 2 — the Tokens Studio export.
// ---------------------------------------------------------------------------

const hexChannels = (hex) => {
  const body = hex.replace("#", "");
  const pairs =
    body.length === 3 ? [...body].map((c) => c + c) : body.match(/../g);
  const [r, g, b, a = "ff"] = pairs;
  return [r, g, b, a].map((pair) => parseInt(pair, 16));
};

/**
 * Resolution through *set activation*, which is the Figma half of the whole
 * argument: there is no cascade in a design file, but a reference resolves
 * against whichever sets a theme enabled, and the axes are those sets.
 */
function figmaReader(doc) {
  const themes = doc.$themes;
  const order = doc.$metadata.tokenSetOrder;

  const enabledFor = (selection) => {
    const wanted = [
      `color-${selection.theme}-${selection.appearance}-${selection.contrast}`,
      `density-${selection.density}`,
      `expression-${selection.theme}`,
    ];
    const sets = new Set();
    for (const id of wanted) {
      const theme = themes.find((candidate) => candidate.id === id);
      if (!theme) throw new Error(`${FIGMA}: no theme "${id}" in $themes`);
      for (const [set, state] of Object.entries(theme.selectedTokenSets)) {
        if (state === "enabled" || state === "source") sets.add(set);
      }
    }
    /* Later sets win, so the lookup walks the declared order backwards — the
       same reason `tokenSetOrder` exists and the same reason a `high` set is
       emitted after the `normal` one it modifies. */
    return order.filter((set) => sets.has(set)).reverse();
  };

  const lookup = (sets, path) => {
    for (const set of sets) {
      let node = doc[set];
      for (const part of path.split(".")) {
        node = node?.[part];
        if (node === undefined) break;
      }
      if (node && "value" in node) return node;
    }
    return null;
  };

  return function resolve(token, selection) {
    const sets = enabledFor(selection);
    let path = token;
    for (let hop = 0; hop < 8; hop += 1) {
      const node = lookup(sets, path);
      if (!node)
        throw new Error(`${FIGMA}: no token "${path}" in the enabled sets`);
      if (isRef(node.value)) {
        path = refBody(node.value);
        continue;
      }
      if (node.type === "color")
        return { kind: "color", channels: hexChannels(node.value) };
      if (node.type === "letterSpacing")
        return ratio(parseFloat(node.value) / 100);
      if (typeof node.value === "string" && node.value.endsWith("px")) {
        return length(parseFloat(node.value));
      }
      throw new Error(
        `${FIGMA}: token "${path}" is a ${node.type}, which this gate cannot compare`
      );
    }
    throw new Error(
      `${FIGMA}: reference chain from ${token} did not terminate`
    );
  };
}

// ---------------------------------------------------------------------------
// Reader 3 — the Swift source, parsed as text.
// ---------------------------------------------------------------------------

/** `sem.surface.brand-accent` → `surfaceBrandAccent`, the generated spelling. */
const swiftIdentifier = (token) =>
  token
    .replace(/^(prim|sem|cmp)[.-]/, "")
    .replace(/[.-]+([a-z0-9])/g, (_, c) => c.toUpperCase());

const pascal = (value) => value[0].toUpperCase() + value.slice(1);

/**
 * Parsed with regexes on purpose. Nothing in CI can run a Swift compiler, and
 * a checker that imported the emitter would be asking the emitter whether it
 * agreed with itself. Reading the file the way a human would is the point: if
 * the output stops being legible to a simple parser it has probably stopped
 * being legible.
 */
function swiftReader(source) {
  const primitives = new Map();
  for (const [, name, expression] of source.matchAll(
    /^ {2}public static let (\w+): [^=]+= (.+)$/gm
  )) {
    primitives.set(name, expression.trim());
  }

  const canonical = new Map();
  const canonicalBlock = source.match(
    /static let canonical = Semantics\(\n([\s\S]*?)\n {2}\)/
  );
  if (!canonicalBlock) throw new Error(`${SWIFT}: no canonical initializer`);
  for (const [, name, expression] of canonicalBlock[1].matchAll(
    /^ {4}(\w+): (.+?),?$/gm
  )) {
    canonical.set(name, expression.trim());
  }

  const appliers = new Map();
  for (const [, fn, body] of source.matchAll(
    /static func (apply\w+)\(_ semantics: inout Semantics\) \{\n([\s\S]*?)\n {2}\}/g
  )) {
    const assignments = new Map();
    for (const [, name, expression] of body.matchAll(
      /semantics\.(\w+) = (.+)$/gm
    )) {
      assignments.set(name, expression.trim());
    }
    appliers.set(fn, assignments);
  }

  /* Every computed property in the file: the component layer, which stores
     nothing and is a view over a resolved `Semantics`. The semantic layer used
     to land here too, where a facet aliased another semantic; it does not any
     more, and a semantic name appearing in this map would mean the alias is
     back. */
  const computed = new Map();
  for (const [, name, body] of source.matchAll(
    /^ {2}public var (\w+): [^{]+\{ (.+) \}$/gm
  )) {
    computed.set(name, body.trim());
  }

  const applierChain = (selection) => {
    const { theme, appearance, contrast, density } = selection;
    const names = [
      `applyExpr${pascal(theme)}`,
      `applyDim${pascal(density)}`,
      `applyColor${pascal(theme)}${pascal(appearance)}Normal`,
    ];
    if (contrast === "high") {
      names.push(`applyColor${pascal(theme)}${pascal(appearance)}High`);
    }
    return names.filter((name) => appliers.has(name)).reverse();
  };

  const semanticExpression = (name, selection) => {
    for (const fn of applierChain(selection)) {
      const assignment = appliers.get(fn).get(name);
      if (assignment) return assignment;
    }
    return canonical.get(name) ?? computed.get(name);
  };

  const literal = (expression) => {
    const color = expression.match(
      /TokenColor\(red: ([-\d.]+), green: ([-\d.]+), blue: ([-\d.]+), opacity: ([-\d.]+)\)/
    );
    if (color) {
      /* Display P3 back to sRGB, so the three platforms meet in one space.
         The conversion is lossless in this direction for anything that was in
         sRGB to begin with, which the values.json reader has already
         insisted on. */
      const [, r, g, b, alpha] = color;
      const rgb = toRgb({ mode: "p3", r: +r, g: +g, b: +b, alpha: +alpha });
      return srgb(clampChroma(rgb, "rgb"));
    }
    const em = expression.match(/TokenEm\(([-\d.]+)\)/);
    if (em) return ratio(+em[1]);
    if (/^[-\d.]+$/.test(expression)) return length(+expression);
    return null;
  };

  return function resolve(token, selection) {
    let expression = token.startsWith("cmp.")
      ? computed.get(swiftIdentifier(token))
      : token.startsWith("prim.")
        ? primitives.get(swiftIdentifier(token))
        : semanticExpression(swiftIdentifier(token), selection);

    for (let hop = 0; hop < 8; hop += 1) {
      if (expression === undefined)
        throw new Error(`${SWIFT}: no token "${token}"`);
      const value = literal(expression);
      if (value) return value;
      const primitive = expression.match(/^Primitives\.(\w+)$/);
      if (primitive) {
        expression = primitives.get(primitive[1]);
        continue;
      }
      const semantic = expression.match(/^semantics\.(\w+)$/);
      if (semantic) {
        expression = semanticExpression(semantic[1], selection);
        continue;
      }
      /* A bare name is a derived facet reading its neighbour — the Swift
         spelling of `var(--sem-font-display)`, and a hop this gate has to
         follow or it would never see a theme reach the type ramp. */
      if (/^[a-z]\w*$/.test(expression)) {
        expression = semanticExpression(expression, selection);
        continue;
      }
      throw new Error(`${SWIFT}: cannot read "${expression}" for ${token}`);
    }
    throw new Error(
      `${SWIFT}: reference chain from ${token} did not terminate`
    );
  };
}

// ---------------------------------------------------------------------------
// The vocabulary check. Agreement on six tokens is worth little if one
// platform is missing six hundred.
// ---------------------------------------------------------------------------

function compareVocabularies(values, figma, swift) {
  const expected = new Set(Object.keys(values.layers.semanticCanonical));

  const inFigma = new Set();
  for (const [set, tree] of Object.entries(figma)) {
    if (set.startsWith("$") || !set.startsWith("semantic/")) continue;
    const walk = (node, path) => {
      for (const [key, child] of Object.entries(node)) {
        if (child && typeof child === "object" && "value" in child)
          inFigma.add([...path, key].join("-"));
        else if (child && typeof child === "object")
          walk(child, [...path, key]);
      }
    };
    walk(tree, []);
  }

  const structBlock = swift.match(
    /public struct Semantics: Sendable \{\n([\s\S]*?)\n\}/
  );
  const inSwift = new Set(
    [...(structBlock?.[1] ?? "").matchAll(/public var (\w+):/g)].map(
      ([, name]) => name
    )
  );

  const problems = [];
  const camel = (name) =>
    name
      .replace(/^sem-/, "")
      .replace(/-+([a-z0-9])/g, (_, c) => c.toUpperCase());
  for (const name of expected) {
    if (!inFigma.has(name))
      problems.push(`${name} is missing from the Tokens Studio sets`);
    if (!inSwift.has(camel(name)))
      problems.push(`${name} is missing from Swift's Semantics`);
  }
  return {
    problems,
    counts: { values: expected.size, figma: inFigma.size, swift: inSwift.size },
  };
}

// ---------------------------------------------------------------------------

const [valuesRaw, figmaRaw, swiftRaw] = await Promise.all(
  [VALUES, FIGMA, SWIFT].map((path) =>
    readFile(path, "utf8").catch(() => {
      console.error(
        `\n✗ ${path} is missing. Run \`yarn tokens\` — the cross-platform gate reads the committed artifacts, not the token sources.\n`
      );
      process.exit(1);
    })
  )
);

const valuesDoc = JSON.parse(valuesRaw);
const figmaDoc = JSON.parse(figmaRaw);

const readers = {
  "values.json": valuesReader(valuesDoc),
  figma: figmaReader(figmaDoc),
  swift: swiftReader(swiftRaw),
};

const failures = [];
const rows = [];

for (const { token, selection } of PROBES) {
  const where = `${selection.theme}/${selection.appearance}/${selection.contrast}/${selection.density}`;
  const answers = {};
  for (const [platform, resolve] of Object.entries(readers)) {
    try {
      answers[platform] = resolve(token, selection);
    } catch (error) {
      failures.push(`${token} @ ${where}: ${platform} — ${error.message}`);
    }
  }
  const given = Object.entries(answers);
  if (given.length < 3) continue;
  const [, first] = given[0];
  const disagree = given.filter(([, value]) => !agrees(first, value));
  if (disagree.length) {
    failures.push(
      `${token} @ ${where} does not resolve to one value:\n` +
        given
          .map(
            ([platform, value]) =>
              `      ${platform.padEnd(12)} ${describe(value)}`
          )
          .join("\n")
    );
  } else {
    const clamped = given.some(([, value]) => value.clamped);
    rows.push(
      `  ${token.padEnd(21)} ${where.padEnd(38)} ${describe(first)}` +
        (clamped
          ? "  (outside sRGB — compared after the clamp Figma needs; Swift holds it in P3)"
          : "")
    );
  }
}

const { problems, counts } = compareVocabularies(valuesDoc, figmaDoc, swiftRaw);

if (failures.length || problems.length) {
  console.error(
    `\n✗ Platform agreement: ${failures.length + problems.length} problem(s).\n`
  );
  for (const failure of failures) console.error(`    ${failure}`);
  for (const problem of problems.slice(0, 20)) console.error(`    ${problem}`);
  if (problems.length > 20)
    console.error(`    …and ${problems.length - 20} more`);
  console.error("");
  process.exit(1);
}

console.log(
  `✓ Platform agreement: ${PROBES.length} tokens resolve identically from values.json, the Tokens Studio export and the Swift source.`
);
console.log(rows.join("\n"));
console.log(
  `✓ Platform vocabulary: all ${counts.values} semantic names exist in all three (${counts.figma} Figma entries, ${counts.swift} Swift fields).`
);
