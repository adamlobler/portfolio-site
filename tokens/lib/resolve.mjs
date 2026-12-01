/**
 * The platform-agnostic model.
 *
 * Every emitter before this one read `dictionary.allTokens` directly and knew
 * its own target's shape. That worked while the only target was CSS. With three
 * more, the thing worth having exactly once is the *structure*: which values are
 * literals, which are references, which names vary on which axis, and which
 * slice a value belongs to. None of that is web-specific, and none of it should
 * be rediscovered per emitter.
 *
 * So this file answers one question — "what is in this token set, arranged how?"
 * — and the emitters answer the other one: "what does that look like in my
 * syntax?" The CSS emitters keep their own path through `formats.mjs` for one
 * reason: their output is committed and byte-compared, and a refactor that
 * moved them onto this model would make that comparison meaningless on the very
 * commit that should prove it. They share the axis grouping (`axisBlocks`) and
 * nothing else.
 *
 * The shape this produces is the CSS block strategy, stated as data:
 *
 *   primitives   the literals, once
 *   canonical    every semantic name at its default axis slice — the `:root` block
 *   slices       per axis value, only the names that slice actually states
 *   components   pure references into `canonical`'s vocabulary
 *
 * A platform with no cascade reproduces the cascade by starting from
 * `canonical` and applying the slices it has selected. That is what the Swift
 * emitter does, and it is why the native output is 35 small blocks rather than
 * 144 flattened worlds.
 */
import { ROOTS, AXES, DEFAULTS, selectorFor } from "./axes.mjs";
import { tokenName, hasRef } from "./naming.mjs";

/**
 * Group a root's tokens into one block per axis combination.
 *
 * Insertion order is the source order of the JSON, which is the order the
 * committed CSS is in — so this is shared with `cssAxisBlocks` rather than
 * reimplemented, and a change to the grouping cannot move the CSS and the
 * native output apart.
 */
export function axisBlocks(tokens, root) {
  const { axisDepth, axes } = ROOTS[root];
  const blocks = new Map();
  for (const token of tokens) {
    const coords = token.path.slice(1, 1 + axisDepth);
    const key = coords.join("/");
    if (!blocks.has(key)) blocks.set(key, { coords, tokens: [] });
    blocks.get(key).tokens.push(token);
  }
  return [...blocks.values()].map(({ coords, tokens }) => ({
    coords,
    tokens,
    /** `{ theme: "glass", appearance: "dark", contrast: "normal" }`. */
    axes: Object.fromEntries(coords.map((value, i) => [axes[i], value])),
    label: coords.map((value, i) => `${axes[i]}: ${value}`).join(", "),
    selector: selectorFor(root, coords),
  }));
}

/** The authored value — a `{reference}` string, or structured data. */
const authored = (token) => token.original?.$value ?? token.$value;

/**
 * One token, platform-independently.
 *
 * `reference` and `value` are both kept, and that is the point. A reference is
 * what a platform with live indirection emits (CSS `var()`, a Tokens Studio
 * `{path}`, a Swift `Primitives.x`); the resolved value is what a platform
 * without it needs. Emitting only the resolved value would flatten the layers
 * away on every target but the web, and the layers *are* the system.
 */
function entry(token) {
  const raw = authored(token);
  return {
    name: tokenName(token.path),
    path: token.path,
    type: token.$type ?? null,
    reference: typeof raw === "string" && hasRef(raw) ? raw : null,
    value: token.$value,
  };
}

/** `{a.b.c}` → `a-b-c`, the name the reference resolves to. */
export const refName = (reference) =>
  reference
    .trim()
    .replace(/^\{|\}$/g, "")
    .split(".")
    .join("-");

export function platformModel(tokens) {
  const primitives = [];
  const canonical = [];
  const components = [];
  const perRoot = new Map();

  for (const token of tokens) {
    const root = ROOTS[token.path[0]];
    if (!root) continue;
    if (token.path[0] === "prim") primitives.push(entry(token));
    else if (token.path[0] === "sem") canonical.push(entry(token));
    else if (token.path[0] === "cmp") components.push(entry(token));
    else {
      if (!perRoot.has(token.path[0])) perRoot.set(token.path[0], []);
      perRoot.get(token.path[0]).push(token);
    }
  }

  const byName = new Map(canonical.map((item) => [item.name, item]));
  const slices = [];
  /** name → the axes it varies on, unioned across roots. See `jsonGraph`. */
  const varies = new Map();
  /** name → the root that owns it, so overlap between roots can be refused. */
  const owner = new Map();

  for (const [root, list] of perRoot) {
    const names = new Set(list.map((token) => tokenName(token.path)));
    for (const name of names) {
      if (!byName.has(name)) {
        /* The canonical slice is built by merging the default value of every
           axis, so a name that is missing from it is a name some *other* axis
           value invented — and on a platform with no `:root` fallback there
           would be nothing to fall back to. On the web it is already a bug
           (the token is undefined until that `data-*` is set); here it would
           be an uninitialised struct field, so it fails the build instead. */
        throw new Error(
          `Token "${name}" exists in ${root} but not in the canonical slice. ` +
            `Every axis-varying name must also be stated at the default slice ` +
            `(${JSON.stringify(DEFAULTS)}), or no platform can give it a baseline.`
        );
      }
      const previous = owner.get(name);
      if (previous && previous !== root) {
        /* Two roots setting one name is a cascade race on the web — which block
           wins is a specificity accident — and on native it is two appliers
           overwriting each other in emit order. Neither is a thing to discover
           from a screenshot. */
        throw new Error(
          `Token "${name}" is set by both ${previous} and ${root}. ` +
            `A semantic name must vary on one root's axes only.`
        );
      }
      owner.set(name, root);
      const axes = varies.get(name) ?? [];
      for (const axis of ROOTS[root].axes ?? []) {
        if (!axes.includes(axis)) axes.push(axis);
      }
      varies.set(name, axes);
    }

    for (const block of axisBlocks(list, root)) {
      slices.push({
        root,
        axes: block.axes,
        selector: block.selector,
        label: block.label,
        /**
         * A `high` contrast block states only what high contrast changes and
         * wins on specificity; every other block is complete for its root. The
         * flag is derived rather than hardcoded so a future partial block
         * anywhere else is described correctly without a code change.
         */
        complete: block.tokens.length === names.size,
        tokens: block.tokens.map(entry),
      });
    }
  }

  return {
    primitives,
    canonical,
    slices,
    components,
    varies,
    /** Root → the names it owns, in case an emitter wants to group by axis. */
    rootNames: Object.fromEntries(
      [...perRoot.keys()].map((root) => [
        root,
        [...owner].filter(([, r]) => r === root).map(([name]) => name),
      ])
    ),
    axes: AXES,
    defaults: DEFAULTS,
  };
}
