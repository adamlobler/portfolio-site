#!/usr/bin/env node
/**
 * Gate: the type ramp resolves to primitives, and still follows the theme.
 *
 * The ramp's weight, tracking and family used to be stated once, in the
 * density composites, as `{sem.weight.display}` and friends. That was one
 * statement of two different things: *which role a step takes* (`h2` sets in
 * display weight, `body2` in strong) and *how the answer reaches the theme*.
 * The second half was wrong — a semantic pointing at a semantic is live
 * indirection on the web only, and a frozen snapshot on every other target and
 * inside any nested `[data-theme]` scope — so the facets moved onto the theme
 * axis, where each one points straight at a primitive.
 *
 * That fixes the value and costs the role: the mapping is now stated six times
 * as resolved primitives, and nothing in the JSON says *why* `h5` is heavy. So
 * the two invariants the move depends on are checked here instead:
 *
 *   1. No semantic token resolves through another semantic token. `validate.mjs`
 *      enforces this on the tree it is handed; this reads it off the emitted
 *      artifact, which is the thing other platforms actually consume.
 *   2. Every theme's ramp agrees with its own role vocabulary — `text.h2.weight`
 *      is that theme's `weight.display`, not a primitive someone typed. Without
 *      this, a facet pinned to one primitive in a single theme passes every
 *      other gate and silently stops following the theme; so does a future edit
 *      that hoists a facet back into the invariant set.
 *
 * It imports nothing from `tokens/lib/`, on purpose: a gate that shares the
 * emitter's code can only confirm the emitter agrees with itself.
 *
 *   node scripts/check-ramp-roles.mjs
 */
import { readFileSync } from "node:fs";

const VALUES = "tokens/generated/values.json";

/**
 * Which role each step of the ramp takes, for weight, tracking and family.
 *
 * The same in all six themes — that is the claim. What differs between themes
 * is what each theme calls `display` weight, not which steps use it.
 */
const STEP_ROLES = {
  overline: { weight: "strong", tracking: "caps", family: "body" },
  caption: { weight: "emphasis", tracking: "body", family: "body" },
  button: { weight: "emphasis", tracking: "body", family: "body" },
  body2: { weight: "strong", tracking: "body", family: "body" },
  body1: { weight: "body", tracking: "body", family: "body" },
  subtitle2: { weight: "body", tracking: "body", family: "body" },
  subtitle1: { weight: "body", tracking: "body", family: "body" },
  h6: { weight: "strong", tracking: "display", family: "display" },
  h5: { weight: "display", tracking: "display", family: "display" },
  h4: { weight: "display", tracking: "display", family: "display" },
  h3: { weight: "display", tracking: "display", family: "display" },
  h2: { weight: "display", tracking: "display", family: "display" },
  h1: { weight: "display", tracking: "display", family: "display" },
};

/** facet suffix → the semantic group the role is named in. */
const FACET_GROUP = { weight: "weight", tracking: "tracking", family: "font" };

const doc = JSON.parse(readFileSync(VALUES, "utf8"));
const problems = [];
const fail = (rule, subject, detail) =>
  problems.push({ rule, subject, detail });

// ---------------------------------------------------------------------------
// 1 — no semantic resolves through another semantic.
// ---------------------------------------------------------------------------

const isSemanticRef = (reference) =>
  typeof reference === "string" && /^\{sem\./.test(reference.trim());

for (const [name, entry] of Object.entries(doc.layers.semanticCanonical)) {
  if (isSemanticRef(entry.reference)) {
    fail(
      "semantic-alias",
      name,
      `resolves through ${entry.reference}. A semantic name reaches a primitive in one hop or it is not a value — state it on the axis it varies on.`
    );
  }
}
for (const slice of doc.layers.semanticSlices) {
  for (const [name, entry] of Object.entries(slice.tokens)) {
    if (isSemanticRef(entry.reference)) {
      fail(
        "semantic-alias",
        `${slice.root} (${Object.values(slice.axes).join("/")}) ${name}`,
        `resolves through ${entry.reference}.`
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 2 — every theme's ramp agrees with its own role vocabulary.
// ---------------------------------------------------------------------------

/**
 * The `semExpr` slice for one theme, merged over the canonical baseline, so a
 * facet is read from the theme that states it rather than from `:root`.
 */
function themeTokens(theme) {
  const slice = doc.layers.semanticSlices.find(
    (candidate) =>
      candidate.root === "semExpr" && candidate.axes.theme === theme
  );
  if (!slice) throw new Error(`no semExpr slice for theme "${theme}"`);
  return { ...doc.layers.semanticCanonical, ...slice.tokens };
}

const themes = doc.axes.theme.values;
let checked = 0;

for (const theme of themes) {
  const tokens = themeTokens(theme);
  for (const [step, roles] of Object.entries(STEP_ROLES)) {
    for (const [facet, role] of Object.entries(roles)) {
      const stepName = `sem-text-${step}-${facet}`;
      const roleName = `sem-${FACET_GROUP[facet]}-${role}`;
      const stepEntry = tokens[stepName];
      const roleEntry = tokens[roleName];
      if (!stepEntry) {
        fail("ramp-facet-missing", `${theme} ${stepName}`, `is not stated`);
        continue;
      }
      if (!roleEntry) {
        fail("role-missing", `${theme} ${roleName}`, `is not stated`);
        continue;
      }
      checked += 1;
      if (stepEntry.reference !== roleEntry.reference) {
        fail(
          "ramp-role-drift",
          `${theme} ${stepName}`,
          `is ${stepEntry.reference}, but this theme's ${role} ${facet} is ${roleEntry.reference}. The ramp's roles are the same in every theme; only what a theme calls a role differs.`
        );
      }
    }
  }
}

/* A facet of the ramp that stopped varying on the theme would pass every check
   above — each theme would agree with its own role, all six roles being equal.
   The ramp exists to follow the theme, so at least one step must differ. */
for (const facet of Object.keys(FACET_GROUP)) {
  const seen = new Set(
    themes.map((theme) => themeTokens(theme)[`sem-text-h1-${facet}`]?.reference)
  );
  if (seen.size === 1) {
    fail(
      "ramp-frozen",
      `sem.text.h1.${facet}`,
      `is ${[...seen][0]} in all ${themes.length} themes. Either the themes have stopped differing, or the facet has been hoisted out of the theme axis and no longer follows it.`
    );
  }
}

// ---------------------------------------------------------------------------

if (problems.length) {
  const byRule = new Map();
  for (const problem of problems) {
    if (!byRule.has(problem.rule)) byRule.set(problem.rule, []);
    byRule.get(problem.rule).push(problem);
  }
  console.error(`\n✗ Type ramp: ${problems.length} problem(s).`);
  for (const [rule, items] of [...byRule].sort()) {
    console.error(`\n  ${rule}  (${items.length})`);
    for (const { subject, detail } of items.slice(0, 12))
      console.error(`    ${subject}\n      ${detail}`);
    if (items.length > 12) console.error(`    … and ${items.length - 12} more`);
  }
  console.error("");
  process.exit(1);
}

console.log(
  `✓ Type ramp: no semantic aliases, and ${checked} facets across ${themes.length} themes match their theme's own roles.`
);
