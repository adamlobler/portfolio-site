/**
 * The Tokens Studio export — `tokens/generated/figma/`.
 *
 * This emitter exists to make one argument, and it is worth stating plainly
 * because the argument is the whole reason the axis model is shaped the way it
 * is: **the four axes are not a CSS trick.** On the web an axis is a `data-*`
 * attribute and a block of custom properties that the cascade picks between.
 * In Figma there is no cascade — but there are *token sets*, and Tokens Studio
 * resolves a reference against whichever sets are enabled. Those are the same
 * mechanism with different nouns, so the axes arrive intact: one set per axis
 * value, one theme per axis selection, references still live.
 *
 * Three things the translation does not survive cleanly, all of them stated
 * here rather than discovered in Figma:
 *
 * 1. **Colour is one dropdown, not three.** Theme, appearance and contrast are
 *    independent axes on the web because specificity lets three attributes
 *    combine. Tokens Studio's theme model has one option per group and no
 *    notion of a block that only states its differences, so the 24 colour
 *    worlds arrive as 24 options in a single `color` group, and the `high`
 *    option enables its `normal` set underneath it in set order. Density and
 *    expression, which vary on one axis each, map one-to-one.
 * 2. **OKLCH becomes clamped sRGB hex.** See `figmaColor` in `transforms.mjs`.
 * 3. **A font stack becomes one family.** Figma applies a font; it does not
 *    fall back.
 *
 * Sets are emitted into one file, not 35. Tokens Studio reads both shapes; a
 * repo that committed 35 files would be committing the axis matrix to the file
 * system, and the matrix already lives in `tokens/lib/axes.mjs`.
 */
import { AXES } from "./axes.mjs";
import { tokenRefPath } from "./naming.mjs";
import { platformModel } from "./resolve.mjs";
import { toFigma } from "./transforms.mjs";

/**
 * DTCG type → Tokens Studio type.
 *
 * The sibling of `TAILWIND_MAP` in `formats.mjs`, and the comparison is the
 * point: both are a short table mapping one neutral vocabulary onto one
 * platform's namespaces, and neither is allowed to leak back into the tokens.
 * Where DTCG is more precise than Tokens Studio the type lands on `other` and
 * the real type travels in the description, so nothing is silently dropped.
 */
const FIGMA_TYPE = {
  color: () => "color",
  shadow: () => "boxShadow",
  fontFamily: () => "fontFamilies",
  fontWeight: () => "fontWeights",
  textTransform: () => "textCase",
  strokeStyle: () => "other",
  duration: () => "other",
  cubicBezier: () => "other",
  number: (key) =>
    /leading/.test(key)
      ? "lineHeights"
      : /opacity/.test(key)
        ? "opacity"
        : "number",
  /**
   * Dimensions carry no hint of what they measure, so the only honest source
   * is the name — which is exactly why the names are the neutral design terms
   * they are. `space`, `radius`, `stroke`, `measure` and `tracking` each land
   * on a Figma namespace without a translation table per platform.
   */
  dimension: (key) => {
    if (/(^|-)(font-)?tracking(-|$)/.test(key)) return "letterSpacing";
    if (/font-size/.test(key)) return "fontSizes";
    if (/^(text|prose)-.*-size$/.test(key)) return "fontSizes";
    if (/-(title|label|desc)-size$/.test(key)) return "fontSizes";
    if (/(^|-)radius(-|$)/.test(key)) return "borderRadius";
    if (
      /(^|-)(stroke|border|ring|indicator|divider)-?width$|^stroke-\d|^stroke-(hairline|thin|thick|heavy)$/.test(
        key
      )
    )
      return "borderWidth";
    if (/(^|-)(space|gap|pad|inline|stack|section|offset)(-|$)/.test(key))
      return "spacing";
    if (/(measure|max-width|container|height|size)(-|$)|(-|^)size$/.test(key))
      return "sizing";
    return "dimension";
  },
};

/** The DTCG type, kept wherever Tokens Studio has no equivalent for it. */
const describeType = (type, figmaType) =>
  figmaType === "other" ? `DTCG ${type}` : null;

function figmaType(type, key) {
  const rule = FIGMA_TYPE[type];
  if (!rule) {
    /* A new `$type` with no row here would otherwise arrive in Figma as
       `undefined` and be dropped on import — a token that exists on the web and
       silently does not exist in the design file is the exact failure this
       whole phase is meant to make impossible. */
    throw new Error(
      `No Tokens Studio type for DTCG "${type}" (e.g. ${key}). Add a row to FIGMA_TYPE in tokens/lib/figma.mjs.`
    );
  }
  return rule(key);
}

/** Write `{ value, type }` into a nested tree at the dotted path. */
function place(tree, path, leaf) {
  const parts = path.split(".");
  let node = tree;
  for (const part of parts.slice(0, -1)) node = node[part] ??= {};
  node[parts.at(-1)] = leaf;
}

function setFor(entries) {
  const tree = {};
  for (const entry of [...entries].sort((a, b) =>
    a.name.localeCompare(b.name)
  )) {
    const path = tokenRefPath(entry.path);
    const key = path.split(".").slice(1).join("-");
    const type = figmaType(entry.type, key);
    const description = describeType(entry.type, type);
    place(tree, path, {
      /* A reference stays a reference. Tokens Studio resolves `{sem.surface
         .base}` against the enabled sets, so the layers stay live in Figma the
         same way `var()` keeps them live in the browser — swap the enabled
         colour set and every component token follows. */
      value: entry.reference ?? toFigma(entry.value, entry.type),
      type,
      ...(description ? { description } : {}),
    });
  }
  return tree;
}

/**
 * What one token is called in a Tokens Studio file, for `graph.json`.
 *
 * Exported so the inspector can say "and this is the same token in Figma"
 * without a second copy of the type table living in the page.
 */
export function figmaAnnotation({ path, type }) {
  const dotted = tokenRefPath(path);
  return {
    path: dotted,
    type: figmaType(type, dotted.split(".").slice(1).join("-")),
  };
}

const colorSetName = ({ theme, appearance, contrast }) =>
  `semantic/color/${theme}/${appearance}/${contrast}`;

/** Every set, in the order Tokens Studio should resolve them. */
function buildSets(model) {
  const sets = {};
  sets.primitives = setFor(model.primitives);

  /* The semantics that vary on no axis at all. On the web they are part of the
     `:root` block and indistinguishable from the default slice; here they have
     to be their own set, because every axis set is swapped and these are not. */
  const invariant = model.canonical.filter(
    (entry) => (model.varies.get(entry.name) ?? []).length === 0
  );
  sets["semantic/invariant"] = setFor(invariant);

  for (const slice of model.slices) {
    const name =
      slice.root === "semColor"
        ? colorSetName(slice.axes)
        : slice.root === "semDim"
          ? `semantic/density/${slice.axes.density}`
          : `semantic/expression/${slice.axes.theme}`;
    sets[name] = setFor(slice.tokens);
  }

  sets.component = setFor(model.components);
  return sets;
}

/**
 * One Tokens Studio theme per axis selection.
 *
 * `source` rather than `enabled` for the primitives: Tokens Studio uses a
 * source set to resolve references without creating a Figma style for every
 * token in it. That distinction is the tool's version of the rule the validator
 * enforces on the web — primitives exist to be referenced, not consumed.
 */
function buildThemes(model) {
  const themes = [];
  const common = {
    primitives: "source",
    "semantic/invariant": "enabled",
    component: "enabled",
  };
  const emitted = new Set(
    model.slices
      .filter((s) => s.root === "semColor")
      .map((s) => colorSetName(s.axes))
  );

  for (const slice of model.slices.filter((s) => s.root === "semColor")) {
    const { theme, appearance, contrast } = slice.axes;
    if (!slice.complete) continue; // the `high` delta rides along with its base
    for (const level of AXES.contrast.values) {
      const sets = {
        ...common,
        [colorSetName({ theme, appearance, contrast })]: "enabled",
      };
      const delta = colorSetName({ theme, appearance, contrast: level });
      /* A theme that states no deltas for a contrast level simply has no set
         for it, and the option is then the base palette under another name. */
      if (level !== contrast && emitted.has(delta)) sets[delta] = "enabled";
      themes.push({
        id: `color-${theme}-${appearance}-${level}`,
        name: `${theme} · ${appearance} · ${level}`,
        group: "color",
        selectedTokenSets: sets,
      });
    }
  }
  for (const density of AXES.density.values) {
    themes.push({
      id: `density-${density}`,
      name: density,
      group: "density",
      selectedTokenSets: {
        ...common,
        [`semantic/density/${density}`]: "enabled",
      },
    });
  }
  for (const theme of AXES.theme.values) {
    themes.push({
      id: `expression-${theme}`,
      name: theme,
      group: "expression",
      selectedTokenSets: {
        ...common,
        [`semantic/expression/${theme}`]: "enabled",
      },
    });
  }
  return themes;
}

const METADATA_NOTE =
  "GENERATED by `yarn tokens`. Set order is resolution order: primitives are a " +
  "source set, the axis sets override the invariants, and a `high` contrast set " +
  "is a delta that must sit after the `normal` set it modifies. The `color` theme " +
  "group carries 24 options rather than three dropdowns because Tokens Studio " +
  "picks one option per group and has no notion of a partial overriding set — " +
  "theme, appearance and contrast are independent axes in the source and in the " +
  "CSS, and this is the one place they collapse.";

/** Everything, built once, so the three files cannot disagree. */
function payload(tokens) {
  const model = platformModel(tokens);
  const sets = buildSets(model);
  return {
    sets,
    themes: buildThemes(model),
    metadata: { tokenSetOrder: Object.keys(sets), $description: METADATA_NOTE },
  };
}

/**
 * `tokens.json` — the sets, plus `$themes` and `$metadata` inline.
 *
 * Tokens Studio's single-file import wants the themes inside this file and its
 * multi-file import wants them beside it, so both are emitted from one builder.
 * The duplication is deliberate: one of the two shapes always matches whichever
 * import path a reader reaches for, and neither can drift from the other.
 */
export const figmaSets = ({ dictionary }) => {
  const { sets, themes, metadata } = payload(dictionary.allTokens);
  return `${JSON.stringify({ ...sets, $themes: themes, $metadata: metadata }, null, 2)}\n`;
};

export const figmaThemes = ({ dictionary }) =>
  `${JSON.stringify(payload(dictionary.allTokens).themes, null, 2)}\n`;

export const figmaMetadata = ({ dictionary }) =>
  `${JSON.stringify(payload(dictionary.allTokens).metadata, null, 2)}\n`;
