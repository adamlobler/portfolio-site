/**
 * Typography composites, and how they become CSS custom properties.
 *
 * The type ramp used to be authored as loose facets — `size` on the density
 * axis, `leading` / `weight` / `tracking` / `family` in the invariant set —
 * because that is the shape Tailwind v4's `--text-*` modifier syntax consumes.
 * It was the one place in the whole token set where a framework dictated the
 * token *vocabulary* rather than just reading it, and it had two costs: the
 * facet set was not uniform (`h1`–`h6` carried a family, the seven body steps
 * inherited one by omission), and no consumer could ask "what is step `h2`?"
 * without knowing which of two files to look in.
 *
 * So a step is now authored as DTCG `typography` composites, and this module
 * projects them back out:
 *
 *   semDim.comfortable.text.h1  →  --sem-text-h1-size
 *                                  --sem-text-h1-leading
 *   semExpr.violet.text.h1      →  --sem-text-h1-weight
 *                                  --sem-text-h1-tracking
 *                                  --sem-text-h1-family
 *
 * **A step spans roots, and that is the point.** How big `h1` sets is part of
 * how dense a page is; what it sets *in* is part of what a theme looks like.
 * Those are two different axes, so they are two different composites, and each
 * one's fields point straight at a primitive. The alternative — one composite
 * on the density axis whose weight, tracking and family alias `{sem.weight.*}`
 * and friends — is what this set used to do, and an alias is not a value: it
 * reads as live indirection on the web and freezes at the default slice
 * everywhere else, including inside a nested `[data-theme]` scope on the web
 * itself, where a custom property arrives already substituted. `validate.mjs`
 * now refuses it outright.
 *
 * The projection is not a flat split. A composite authored on an axis would
 * otherwise push all of its fields into every one of that axis's blocks, and
 * some of them are the same in every axis value — `leading` is identical in
 * all three densities, so emitting it per block would be 26 lines of CSS
 * saying nothing. So each facet is placed in the narrowest block that can
 * hold it:
 *
 *   - a facet that differs between axis values stays on the axis, and is
 *     emitted once per axis block;
 *   - a facet that is the same in every axis value is *hoisted* into the
 *     axis-free `sem.*` tree and emitted once, into `:root`.
 *
 * Which facets those are is read off the authored references rather than
 * declared, so the ramp pays for exactly the variation it uses: give
 * `spacious` a looser `lineHeight` and `--sem-text-*-leading` moves into the
 * density blocks on the next build, with nothing else to change.
 *
 * Varying-ness is decided per facet *per root*, not per step. The density axis
 * either owns `size` or it does not; `overline` happening to set 10px at all
 * three densities does not make its size an invariant, it makes it a step that
 * does not resize yet. Deciding this per step would move single declarations
 * in and out of `:root` as sizes are tuned, which is churn with no meaning.
 *
 * The expansion runs as a preprocessor, before the canonical-slice pass and
 * before the architecture validator, so everything downstream — the layer
 * rules, both CSS emitters, the `@theme inline` generator, the inspector graph
 * and the TypeScript manifest — goes on seeing plain facet tokens and needed
 * no changes at all.
 */
import { ROOTS, DEFAULTS } from "./axes.mjs";

/**
 * The five fields of a step, their CSS custom-property suffix, and the DTCG
 * type each facet carries once it is on its own.
 *
 * The order is the order the facets are declared in, which makes it the order
 * they appear in the generated CSS. It reads down a step the way a type spec
 * does — how big, how leaded, how heavy, how tracked, in what.
 */
export const TYPOGRAPHY_FACETS = [
  { field: "fontSize", facet: "size", type: "dimension" },
  { field: "lineHeight", facet: "leading", type: "number" },
  { field: "fontWeight", facet: "weight", type: "fontWeight" },
  { field: "letterSpacing", facet: "tracking", type: "dimension" },
  { field: "fontFamily", facet: "family", type: "fontFamily" },
];

const FIELDS = new Set(TYPOGRAPHY_FACETS.map((f) => f.field));
const PURE_REF = /^\s*\{[^}]+\}\s*$/;

/**
 * Every `typography` leaf in the tree, with the group `$type` it inherits
 * taken into account — a group-level `$type` is how all three density files
 * declare theirs, and it does not survive onto the leaf on its own.
 */
function* composites(node, path = [], inherited = undefined) {
  const type = node.$type ?? inherited;
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith("$") || value === null || typeof value !== "object")
      continue;
    if ("$value" in value) {
      if ((value.$type ?? type) === "typography")
        yield { path: [...path, key], token: value };
    } else {
      yield* composites(value, [...path, key], type);
    }
  }
}

/** The fields one composite states, in `TYPOGRAPHY_FACETS` order. */
const statedFields = (token) =>
  TYPOGRAPHY_FACETS.filter(({ field }) => field in token.$value);

/**
 * The composite gate.
 *
 * This is a rule about the authored composites, so it cannot live in
 * `validate.mjs` with the rest: the validator runs on the preprocessed tree,
 * by which point there are no composites left to check. It runs here instead,
 * one step earlier, and fails the build the same way.
 *
 * Completeness is still the point, but it is now a property of a *step* rather
 * than of a token. A step is five fields; which root states each of them is a
 * question about which axis the facet varies on, and the answer differs per
 * facet. So the gate checks the partition: every step's fields, unioned across
 * every root that mentions it, are exactly the five, each stated once.
 *
 * `validate.mjs`'s `incomplete-axis-value` is the other half of this and
 * neither rule subsumes the other: the union gate cannot see that *violet
 * forgot `h5` entirely*, because glass still supplies all five fields for that
 * step, and the completeness rule cannot see that nothing anywhere states a
 * family. The 234 facets the theme axis now carries are only safe because both
 * rules run.
 */
function problemsIn(found) {
  const problems = [];
  const fail = (rule, token, detail) => problems.push({ rule, token, detail });

  /* ---- stage 1: each composite on its own ---- */
  const wellFormed = [];
  for (const entry of found) {
    const { path, token } = entry;
    const id = path.join(".");
    const value = token.$value;
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      fail(
        "typography-not-a-composite",
        id,
        `a typography token is an object of the ramp's ${TYPOGRAPHY_FACETS.length} fields, got ${JSON.stringify(value)}`
      );
      continue;
    }
    for (const field of Object.keys(value)) {
      if (!FIELDS.has(field)) {
        fail(
          "typography-unknown-field",
          id,
          `"${field}" is not one of the ramp's fields (${[...FIELDS].join(", ")})`
        );
      }
    }
    const stated = statedFields(token);
    if (stated.length === 0) {
      fail(
        "typography-empty-composite",
        id,
        `a composite that states none of the ramp's fields is a group, not a step`
      );
      continue;
    }
    for (const { field } of stated) {
      if (!PURE_REF.test(String(value[field]))) {
        fail(
          "typography-field-holds-literal",
          id,
          `"${field}" must be a single reference into the layer below, got ${JSON.stringify(value[field])}`
        );
      }
    }
    wellFormed.push(entry);
  }

  /* ---- stage 2: each step, across every root that states part of it ---- */

  /** step → field → Set<root>. `text.h1` under semDim and semExpr is one step. */
  const byStep = new Map();
  /** root → the field set its first composite stated, and where. */
  const rootFields = new Map();

  for (const { path, token, root } of wellFormed) {
    const step = path.slice(1 + ROOTS[root].axisDepth).join(".");
    if (!byStep.has(step)) byStep.set(step, new Map());
    const fields = byStep.get(step);
    const stated = statedFields(token);
    for (const { field } of stated) {
      if (!fields.has(field)) fields.set(field, new Set());
      fields.get(field).add(root);
    }

    /* A root owns a facet for the whole ramp or not at all — varying-ness is
       decided per facet per root, and a root whose steps disagree about which
       facets they carry has no well-defined set to decide it over. */
    const signature = stated.map(({ field }) => field).join(", ");
    if (!rootFields.has(root)) {
      rootFields.set(root, { signature, id: path.join(".") });
    } else if (rootFields.get(root).signature !== signature) {
      const first = rootFields.get(root);
      fail(
        "typography-uneven-root",
        path.join("."),
        `states ${signature}, but ${first.id} states ${first.signature} — a root owns a facet for the whole ramp or not at all`
      );
    }
  }

  for (const [step, fields] of [...byStep].sort()) {
    for (const { field } of TYPOGRAPHY_FACETS) {
      const roots = fields.get(field);
      if (!roots) {
        fail(
          "typography-step-missing-field",
          step,
          `nothing states "${field}". The roots that state a step's fields may differ — size on the density axis, family on the theme axis — but the union has to be complete, because "it inherits the page family" is a web answer to a question Figma and Swift also ask`
        );
      } else if (roots.size > 1) {
        fail(
          "typography-step-field-twice",
          step,
          `"${field}" is stated by ${[...roots].sort().join(" and ")}. Two roots setting one facet is a cascade race on the web and two appliers overwriting each other on native — pick the one axis the facet actually varies on`
        );
      }
    }
  }

  return problems;
}

/** Walk `path`, creating plain groups as needed, and return the last one. */
function ensureGroup(tree, path) {
  let node = tree;
  for (const key of path) node = node[key] ??= {};
  return node;
}

/** `{ size: {...}, leading: {...} }` for the facets named in `fields`. */
function facetsOf(composite, fields) {
  const out = {};
  for (const { field, facet, type } of fields) {
    out[facet] = { $value: composite.$value[field], $type: type };
  }
  return out;
}

/** Replace the leaf at `path` with a group of facet tokens. */
function replaceLeaf(tree, path, group) {
  const parent = path.slice(0, -1).reduce((node, key) => node[key], tree);
  const key = path[path.length - 1];
  const kept = parent[key].$description;
  parent[key] = kept ? { $description: kept, ...group } : group;
}

/**
 * Expand every `typography` composite into facet tokens, hoisting the facets
 * that do not vary on their root's axis into the axis-free `sem.*` tree.
 *
 * Registered as a Style Dictionary preprocessor, ahead of `canonical-semantics`
 * — the canonical pass lifts the default axis slice into `sem.*`, and it has to
 * find facets there, not composites.
 */
export function expandTypography(tokens) {
  const found = [...composites(tokens)];

  /* Resolved before the gate, because the gate keys steps by the path past a
     root's axis coordinates and cannot do that without knowing the root. */
  for (const composite of found) {
    const root = composite.path[0];
    if (!ROOTS[root]) {
      throw new Error(
        `Typography composite ${composite.path.join(".")} is not under a token root declared in axes.mjs`
      );
    }
    composite.root = root;
  }

  const problems = problemsIn(found);
  if (problems.length) {
    throw new Error(
      `Typography composites: ${problems.length} problem(s).\n` +
        problems
          .map(
            ({ rule, token, detail }) =>
              `  ${rule}\n    ${token}\n      ${detail}`
          )
          .join("\n")
    );
  }
  if (!found.length) return tokens;

  const byRoot = new Map();
  for (const composite of found) {
    if (!byRoot.has(composite.root)) byRoot.set(composite.root, []);
    byRoot.get(composite.root).push(composite);
  }

  for (const [root, list] of byRoot) {
    const { axisDepth, axes = [] } = ROOTS[root];

    /* Only the fields this root's composites actually state are in play. The
       rest belong to another root, and judging their varying-ness here would
       read `undefined` as a value every axis value agrees on — which is how a
       facet another root owns would get hoisted as `undefined`. */
    const statedHere = TYPOGRAPHY_FACETS.filter(({ field }) =>
      list.some(({ token }) => field in token.$value)
    );

    /* Axis-free composites have nowhere to hoist to and nothing to compare
       against: every facet simply stays where it was written. */
    if (axisDepth === 0) {
      for (const { path, token } of list) {
        replaceLeaf(tokens, path, facetsOf(token, statedHere));
      }
      continue;
    }

    /* Which facets does this axis own? One pass over every step, collecting
       the distinct authored reference per step per facet. */
    const refs = new Map();
    for (const { path, token } of list) {
      const step = path.slice(1 + axisDepth).join(".");
      if (!refs.has(step)) refs.set(step, new Map());
      const byFacet = refs.get(step);
      for (const { field, facet } of statedHere) {
        if (!byFacet.has(facet)) byFacet.set(facet, new Set());
        byFacet.get(facet).add(token.$value[field]);
      }
    }
    const onAxis = new Set(
      statedHere
        .filter(({ facet }) =>
          [...refs.values()].some((byFacet) => byFacet.get(facet).size > 1)
        )
        .map(({ facet }) => facet)
    );

    const axial = statedHere.filter(({ facet }) => onAxis.has(facet));
    const invariant = statedHere.filter(({ facet }) => !onAxis.has(facet));
    const defaultCoords = axes.map((axis) => DEFAULTS[axis]).join(".");

    for (const { path, token } of list) {
      const coords = path.slice(1, 1 + axisDepth).join(".");
      const step = path.slice(1 + axisDepth);
      /* The hoisted copy is taken from the default slice, which is also the
         slice the canonical pass lifts — so `:root` stays one coherent
         design rather than a mix of slices. */
      if (invariant.length && coords === defaultCoords) {
        Object.assign(
          ensureGroup(tokens, ["sem", ...step]),
          facetsOf(token, invariant)
        );
      }
      replaceLeaf(tokens, path, facetsOf(token, axial));
    }
  }

  return tokens;
}
