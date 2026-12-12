/**
 * The architecture validator.
 *
 * The three-layer rule is the whole point of this token system, so it is
 * *enforced*, not documented. If a semantic token ever holds a raw hex, or a
 * component token reaches past the semantic layer into a primitive, the build
 * fails — which means the architecture cannot quietly erode over time.
 *
 *   primitive  →  literal values only. Never a reference.
 *   semantic   →  exactly one reference, into a primitive. Never a literal,
 *                 never an axis-scoped token, and never another semantic: a
 *                 semantic name resolves in one hop or it is not a value.
 *   component  →  references only, and only into the semantic layer. Never a
 *                 primitive, never another component token.
 *
 * The semantic layer used to be allowed to alias within itself, and the type
 * ramp used it: `sem.text.h1.family` was `{sem.font.display}`, so that it
 * followed the theme. An alias only works where indirection stays live *and*
 * nothing re-declares the target in a narrower scope, and this set makes
 * neither assumption. On native it is a snapshot — a stored field at the
 * default slice that no applier corrects. On the web it is a snapshot too,
 * just a less obvious one: a custom property's `var()`s are substituted in the
 * declaring element's context, so one declared in `:root` arrives inside a
 * nested `[data-theme]` scope already resolved against the outer theme. A
 * facet that needs to follow an axis is now stated *on* that axis with a
 * primitive value, which is the same rule the rest of the set already followed.
 *
 * It also enforces *completeness*, which is what stops a seventh theme from
 * half-existing: every axis value must define the full set its default defines,
 * and a high-contrast delta may only override names that exist in the baseline.
 *
 * And it enforces two things about *values*, which is what keeps the set
 * portable now that there is more than one emitter to keep honest: every
 * `$type` is either a DTCG type or a declared exception, and no value anywhere
 * contains CSS source text.
 *
 * One rule is deliberately not here. The typography composites are checked in
 * `typography.mjs`, because they are expanded by a preprocessor and there are
 * none left in the tree this file is handed.
 */
import { AXES, DEFAULTS, ROOTS } from "./axes.mjs";

const REF = /\{([^}]+)\}/g;
const PURE_REF = /^\s*\{[^}]+\}\s*$/;

/** The DTCG type vocabulary. Anything else needs a declaration — see below. */
const DTCG_TYPES = new Set([
  "color",
  "dimension",
  "duration",
  "cubicBezier",
  "fontFamily",
  "fontWeight",
  "number",
  "strokeStyle",
  "border",
  "transition",
  "shadow",
  "gradient",
  "typography",
]);

/**
 * How a group declares a `$type` the spec does not have.
 *
 * The set has exactly one — `textTransform`, because casing is a real theme
 * decision and the spec has nowhere to put it. The declaration is what keeps
 * that an exception instead of an open door: it has to name the type, say why
 * the spec's own vocabulary will not do, and list how the type lands on each
 * platform. "How does this cross platforms?" is the question a non-standard
 * type has to answer, so the gate asks it at the point the type is invented
 * rather than at the point a second emitter is written.
 */
const DECLARATION = "portfolio.nonStandardType";

/**
 * CSS source text, in any of the three shapes it tries to come back as.
 *
 * Phase A turned 264 primitive literals from CSS strings into data, and this
 * is the gate that stops the 265th from being a string again. It reads every
 * string *inside* a structured value, so `{ value: 16, unit: "px" }` passes —
 * `px` is a unit named as data — while `"16px"` does not.
 */
const CSS_FUNCTION = /[()]/;
const GLUED_UNIT =
  /^-?(?:\d+|\d*\.\d+)(px|rem|em|ch|ex|%|vw|vh|vmin|vmax|ms|s|deg|turn|fr|pt)$/;

/** Every string leaf inside one value, with the field path that reached it. */
function* stringsIn(value, path = []) {
  if (typeof value === "string") yield { value, path };
  else if (Array.isArray(value)) {
    for (const [index, item] of value.entries())
      yield* stringsIn(item, [...path, String(index)]);
  } else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value))
      yield* stringsIn(item, [...path, key]);
  }
}

/** Yield `{ path, token }` for every leaf with a `$value`. */
export function* walkTokens(node, path = []) {
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith("$") || value === null || typeof value !== "object")
      continue;
    if ("$value" in value) yield { path: [...path, key], token: value };
    else yield* walkTokens(value, [...path, key]);
  }
}

const refsIn = (value) =>
  [...String(value).matchAll(REF)].map((m) => m[1].trim());
const lookup = (tree, path) =>
  path
    .split(".")
    .reduce((node, key) => (node == null ? undefined : node[key]), tree);

/** Leaf names (dot-joined, relative to the slice root) defined under a subtree. */
function leafNames(slice) {
  return new Set(
    [...walkTokens(slice ?? {})].map(({ path }) => path.join("."))
  );
}

export function validate(tokens) {
  /** @type {{rule: string, token: string, detail: string}[]} */
  const problems = [];
  const fail = (rule, token, detail) => problems.push({ rule, token, detail });

  // ---- layer rules -------------------------------------------------------
  for (const { path, token } of walkTokens(tokens)) {
    const id = path.join(".");
    const root = ROOTS[path[0]];
    if (!root) {
      fail(
        "unknown-root",
        id,
        `"${path[0]}" is not a token root declared in axes.mjs`
      );
      continue;
    }
    const value = token.$value;
    const refs = refsIn(value);

    if (root.layer === "primitive") {
      for (const { value: text, path: field } of stringsIn(value)) {
        const where = field.length ? ` (${field.join(".")})` : "";
        if (text.includes("var(")) {
          fail(
            "value-holds-css-syntax",
            id,
            `${JSON.stringify(text)}${where} reaches for a CSS variable; a token that names one only resolves inside a stylesheet. Name the thing and let the CSS emitter alias it — see WEB_FONT_ALIAS in tokens/lib/transforms.mjs`
          );
        } else if (CSS_FUNCTION.test(text)) {
          fail(
            "value-holds-css-syntax",
            id,
            `${JSON.stringify(text)}${where} is CSS source text, not data; author the parts and let an emitter assemble them`
          );
        } else if (GLUED_UNIT.test(text)) {
          fail(
            "value-holds-css-syntax",
            id,
            `${JSON.stringify(text)}${where} glues a number to a unit; a dimension is { value, unit } so a non-CSS target can read the number`
          );
        }
      }
      if (refs.length) {
        fail(
          "primitive-holds-reference",
          id,
          `primitives are raw scales and must be literal, but this references ${refs.map((r) => `{${r}}`).join(", ")}`
        );
      }
    } else {
      if (!PURE_REF.test(String(value))) {
        fail(
          root.layer === "semantic"
            ? "semantic-holds-literal"
            : "component-holds-literal",
          id,
          `${root.layer} tokens must be a single reference, got ${JSON.stringify(value)}`
        );
      }
      for (const ref of refs) {
        const target = ROOTS[ref.split(".")[0]];
        if (!target) {
          fail(
            "broken-reference",
            id,
            `{${ref}} does not start at a known token root`
          );
          continue;
        }
        if (lookup(tokens, ref) === undefined) {
          fail("broken-reference", id, `{${ref}} does not resolve to a token`);
          continue;
        }
        if (root.layer === "semantic") {
          if (target.axisDepth > 0) {
            fail(
              "semantic-references-axis-scoped",
              id,
              `{${ref}} is scoped to the ${target.axes.join("/")} axis; a semantic token must resolve to a primitive, so reference a \`prim.*\` value directly`
            );
          } else if (target.layer === "semantic") {
            fail(
              "semantic-references-semantic",
              id,
              `{${ref}} is another semantic token; a semantic name resolves to a primitive in one hop or it is not a value. If this name has to follow an axis, state it on that axis's root with a \`{prim.*}\` value \u2014 see the header for why an alias is a snapshot on every target, the web included`
            );
          } else if (target.layer === "component") {
            fail(
              "semantic-references-component",
              id,
              `{${ref}} points down a layer, into the component layer`
            );
          }
        }
        if (root.layer === "component") {
          if (target.layer === "primitive") {
            fail(
              "component-references-primitive",
              id,
              `{${ref}} skips the semantic layer — component tokens must go through \`sem.*\` so they follow every axis`
            );
          } else if (target.layer === "component") {
            fail(
              "component-references-component",
              id,
              `{${ref}} chains component tokens; keep the component layer flat`
            );
          } else if (target.axisDepth > 0) {
            fail(
              "component-references-axis-scoped",
              id,
              `{${ref}} bakes in a single ${target.axes.join("/")} value; reference the axis-free \`sem.*\` name`
            );
          }
        }
      }
    }
  }

  // ---- the type vocabulary -----------------------------------------------
  /* Walked separately from the layer rules because a `$type` is inherited from
     an ancestor group, and a leaf-only walk cannot see it.

     Declarations are gathered over the whole tree first rather than inherited
     down a subtree. A non-standard type is a statement about the token set —
     "this vocabulary has one more type than the spec, and here is how it
     travels" — so it is declared once, next to the primitive ramp that defines
     the type's values, and holds wherever the type is used. Scoping it to the
     declaring subtree would have meant repeating the same block in all six
     expression files, which is how a declaration stops being read. */
  const declared = new Set();
  (function declarations(node, path = []) {
    const declaration = node.$extensions?.[DECLARATION];
    if (declaration) {
      const id = path.join(".") || "(root)";
      const { type, reason, platforms } = declaration;
      if (!type) {
        fail(
          "incomplete-type-declaration",
          id,
          `a ${DECLARATION} block must name the "type" it declares`
        );
      } else {
        declared.add(type);
        if (DTCG_TYPES.has(type)) {
          fail(
            "needless-type-declaration",
            id,
            `"${type}" is a DTCG type — it needs no declaration`
          );
        }
      }
      if (!reason) {
        fail(
          "incomplete-type-declaration",
          id,
          `a ${DECLARATION} block must give a "reason" the DTCG vocabulary will not do`
        );
      }
      if (!platforms || !Object.keys(platforms).length) {
        fail(
          "incomplete-type-declaration",
          id,
          `a ${DECLARATION} block must list "platforms" — how the type lands on each target. A type nobody can emit is not a token type`
        );
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith("$") || value === null || typeof value !== "object")
        continue;
      if (!("$value" in value)) declarations(value, [...path, key]);
    }
  })(tokens);

  (function types(node, path = [], inherited) {
    const type = node.$type ?? inherited;
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith("$") || value === null || typeof value !== "object")
        continue;
      const here = [...path, key];
      if ("$value" in value) {
        const leaf = value.$type ?? type;
        if (leaf === undefined) {
          fail(
            "untyped-token",
            here.join("."),
            "every token needs a $type, on the leaf or on a group above it — it is what tells an emitter how to serialize the value"
          );
        } else if (!DTCG_TYPES.has(leaf) && !declared.has(leaf)) {
          fail(
            "undeclared-token-type",
            here.join("."),
            `"${leaf}" is not a DTCG type. If the spec genuinely has nowhere to put it, declare it with a "${DECLARATION}" block on the group that defines its values`
          );
        }
      } else {
        types(value, here, type);
      }
    }
  })(tokens);

  // ---- completeness ------------------------------------------------------
  const baseline = leafNames(
    tokens.semColor?.[DEFAULTS.theme]?.[DEFAULTS.appearance]?.[
      DEFAULTS.contrast
    ]
  );
  for (const theme of AXES.theme.values) {
    for (const appearance of AXES.appearance.values) {
      const full = tokens.semColor?.[theme]?.[appearance]?.[DEFAULTS.contrast];
      const slice = `semColor.${theme}.${appearance}.${DEFAULTS.contrast}`;
      if (!full) {
        fail(
          "incomplete-axis-value",
          slice,
          `theme "${theme}" does not define its ${appearance} baseline`
        );
        continue;
      }
      const have = leafNames(full);
      for (const name of baseline) {
        if (!have.has(name)) {
          fail(
            "incomplete-axis-value",
            `${slice}.${name}`,
            `every theme must define the full semantic colour contract; "${name}" is missing`
          );
        }
      }
      // High contrast is a delta set, so it needs no completeness check — but it
      // may only override names the baseline actually has.
      for (const name of leafNames(
        tokens.semColor?.[theme]?.[appearance]?.high
      )) {
        if (!baseline.has(name)) {
          fail(
            "unknown-delta-token",
            `semColor.${theme}.${appearance}.high.${name}`,
            `high-contrast deltas may only override baseline names; "${name}" is not one`
          );
        }
      }
    }
  }

  for (const [root, axis] of [
    ["semDim", "density"],
    ["semExpr", "theme"],
  ]) {
    const required = leafNames(tokens[root]?.[DEFAULTS[axis]]);
    for (const value of AXES[axis].values) {
      const have = leafNames(tokens[root]?.[value]);
      if (have.size === 0) {
        fail(
          "incomplete-axis-value",
          `${root}.${value}`,
          `${axis} value "${value}" defines no tokens`
        );
        continue;
      }
      for (const name of required) {
        if (!have.has(name)) {
          fail(
            "incomplete-axis-value",
            `${root}.${value}.${name}`,
            `every ${axis} value must define the full set; "${name}" is missing`
          );
        }
      }
    }
  }

  return problems;
}

export function reportProblems(problems) {
  const byRule = new Map();
  for (const p of problems) {
    if (!byRule.has(p.rule)) byRule.set(p.rule, []);
    byRule.get(p.rule).push(p);
  }
  const lines = [];
  for (const [rule, items] of [...byRule].sort()) {
    lines.push(`\n  ${rule}  (${items.length})`);
    for (const { token, detail } of items.slice(0, 12))
      lines.push(`    ${token}\n      ${detail}`);
    if (items.length > 12) lines.push(`    … and ${items.length - 12} more`);
  }
  return lines.join("\n");
}
