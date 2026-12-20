#!/usr/bin/env node
/**
 * The token build.
 *
 * Reads `tokens/**\/*.json` (DTCG `$value` / `$type`), enforces the three-layer
 * architecture, gates every theme on contrast, then emits:
 *
 *   styles/tokens/primitives.css        raw scales, `:root`
 *   styles/tokens/semantic-root.css     axis-free defaults + invariants, `:root`
 *   styles/tokens/semantic-color.css    theme x appearance (+ high-contrast deltas)
 *   styles/tokens/semantic-density.css  [data-density]
 *   styles/tokens/expression.css        [data-theme]
 *   styles/tokens/component.css         component tokens, `:root`
 *   styles/tokens/theme.css             the generated `@theme inline` block
 *   tokens/generated/tokens.ts          typed vocabulary + axis manifest
 *   tokens/generated/graph.json         layer + axis + reference graph, for the inspector
 *   tokens/generated/values.json        resolved values per axis slice, structured
 *   tokens/generated/figma/*.json       Tokens Studio sets, themes and set order
 *   tokens/generated/swift/DesignTokens.swift   the native projection
 *
 * The last three are the point of the whole arrangement: the same values, in
 * three platforms that share no value syntax. `scripts/check-platforms.mjs`
 * resolves one token out of each and refuses to take their agreement on trust.
 *
 * Flags:
 *   --check        validate, gate, and check the committed output for drift,
 *                  write nothing (CI, and `yarn tokens:check`)
 *   --strict-apca  promote advisory APCA warnings to build failures
 */
import { readFile } from "node:fs/promises";
import StyleDictionary from "style-dictionary";
import { AXES } from "./lib/axes.mjs";
import { tokenName } from "./lib/naming.mjs";
import { canonicalSemantics } from "./lib/preprocess.mjs";
import { expandTypography } from "./lib/typography.mjs";
import { validate, reportProblems, walkTokens } from "./lib/validate.mjs";
import { checkContrast, reportContrast } from "./lib/contrast.mjs";
import {
  cssBlock,
  cssAxisBlocks,
  cssThemeInline,
  jsonGraph,
  tsManifest,
} from "./lib/formats.mjs";
import { jsonValues } from "./lib/values.mjs";
import { figmaSets, figmaThemes, figmaMetadata } from "./lib/figma.mjs";
import { swiftTokens } from "./lib/swift.mjs";

const argv = new Set(process.argv.slice(2));
const CHECK_ONLY = argv.has("--check");
const STRICT_APCA = argv.has("--strict-apca");

const byRoot = (root) => (token) => token.path[0] === root;

const THEME_DESCRIPTIONS = {
  violet: "Refined brand violet on cool grey. Soft radii, soft shadows.",
  slate: "Neutral editorial. Serif display, ink-blue accent, almost no shadow.",
  brutalist: "Zero radius, hard offset shadows, heavy mono, black hairlines.",
  terminal:
    "CRT phosphor. Mono throughout, dashed rules, glow instead of shadow.",
  solar: "Warm stone and low-sun amber. Large radii, glow shadows.",
  glass:
    "Translucent surfaces and backdrop blur. High contrast turns it opaque.",
  meridian:
    "Warm near-black and off-white, light serif, mono capitals, flat pills.",
  linen: "Cream and deep navy, taupe accent, geometric sans, quiet pills.",
};

const sd = new StyleDictionary({
  usesDtcg: true,
  // Name collisions are the *architecture*, not a bug: every axis block emits the
  // same variable names on purpose, which is the whole reason 24 colour worlds
  // cost 24 short blocks instead of a cartesian product. Style Dictionary cannot
  // know that, so its collision warning is silenced here rather than printed on
  // every build. Broken references still throw.
  log: {
    warnings: "disabled",
    verbosity: "default",
    errors: { brokenReferences: "throw" },
  },
  source: [
    "tokens/primitives/*.json",
    "tokens/semantic/**/*.json",
    "tokens/component/*.json",
  ],
  /**
   * Order matters. `typography-composites` splits the ramp's DTCG composites
   * into facet tokens; `canonical-semantics` then lifts the default axis slice
   * into `sem.*` and has to find facets there, not composites.
   */
  preprocessors: ["typography-composites", "canonical-semantics"],
  hooks: {
    preprocessors: {
      "typography-composites": expandTypography,
      "canonical-semantics": canonicalSemantics,
    },
    transforms: {
      "name/axis-stripped": {
        type: "name",
        transform: (token) => tokenName(token.path),
      },
    },
    formats: {
      "css/block": cssBlock,
      "css/axis-blocks": cssAxisBlocks,
      "css/theme-inline": cssThemeInline,
      "json/graph": jsonGraph,
      "ts/manifest": tsManifest,
      "json/values": jsonValues,
      "figma/tokens-studio": figmaSets,
      "figma/themes": figmaThemes,
      "figma/metadata": figmaMetadata,
      "swift/tokens": swiftTokens,
    },
  },
  platforms: {
    css: {
      transforms: ["name/axis-stripped"],
      buildPath: "styles/tokens/",
      files: [
        {
          destination: "primitives.css",
          format: "css/block",
          filter: byRoot("prim"),
          options: {
            selector: ":root",
            note: "Primitive layer — raw scales with no meaning. Never consume these directly; the validator fails the build if a component token tries.",
          },
        },
        {
          destination: "semantic-root.css",
          format: "css/block",
          filter: byRoot("sem"),
          options: {
            selector: ":root",
            note: "Semantic defaults. Everything a theme would set, pre-set to the default axis slice, plus the semantics that vary on no axis at all. This block is why the page is fully themed with zero data-* attributes — no FOUC, no JS.",
          },
        },
        {
          destination: "semantic-color.css",
          format: "css/axis-blocks",
          filter: byRoot("semColor"),
          options: {
            root: "semColor",
            note: "Colour semantics: theme x appearance. High-contrast blocks are deltas that win on specificity, so they state only what they change.",
          },
        },
        {
          destination: "semantic-density.css",
          format: "css/axis-blocks",
          filter: byRoot("semDim"),
          options: {
            root: "semDim",
            note: "Dimension semantics. These vary on density and nothing else — no colour, no type.",
          },
        },
        {
          destination: "expression.css",
          format: "css/axis-blocks",
          filter: byRoot("semExpr"),
          options: {
            root: "semExpr",
            note: "Expression semantics: radius, stroke, shadow language, type family, weight, tracking, blur \u2014 and the type ramp's own weight, tracking and family, one set per step. These vary on theme alone, and they are the reason brutalist / terminal / solar / glass are themes rather than palettes. The ramp is here rather than aliasing the names above it because a semantic pointing at a semantic is live only on the web, and only outside a nested `[data-theme]` scope: see the note on component.css below, which is the same trap from the other end.",
          },
        },
        {
          destination: "component.css",
          format: "css/block",
          filter: byRoot("cmp"),
          options: {
            selector: ":root,\n[data-cmp-scope]",
            note: "Component layer. Every value is a var() into the semantic layer, so this block varies on NO axis and is emitted once — flipping any data-* attribute re-resolves all of it through the cascade. That indirection is what turns 144 theoretical combinations into ~35 blocks of CSS.\n\nEmitted under a selector *list* rather than `:root` alone. A custom property declared on `:root` has already substituted its var() in `:root`'s context, so a nested `data-theme` has nothing left to re-resolve — the trap `.theme-swatch` dodges in recipes.css by reading `--sem-*` directly. An element carrying `data-cmp-scope` re-declares this identical block, which substitutes in *its* context instead, so a nested preview can paint a whole other theme through the component layer. It costs one block, not one per axis combination, and it is total rather than partial: the validator forbids a literal here, so every value is a bare reference and re-declaring re-resolves theme, appearance, contrast and density at once.",
          },
        },
        {
          destination: "theme.css",
          format: "css/theme-inline",
          filter: byRoot("sem"),
          options: {
            note: "Generated off the semantic layer: every semantic token becomes a Tailwind utility, so the token name IS the class name and the two cannot drift.",
          },
        },
      ],
    },
    ts: {
      transforms: ["name/axis-stripped"],
      buildPath: "tokens/generated/",
      files: [
        {
          destination: "tokens.ts",
          format: "ts/manifest",
          filter: () => true,
          options: { themeDescriptions: THEME_DESCRIPTIONS },
        },
        {
          destination: "graph.json",
          format: "json/graph",
          filter: () => true,
          options: {
            note: "Every token's layer, the axes it varies on, its authored reference per axis slice, and what it is called on each platform. Read by the token inspector at /theming; resolved values are read from the live CSS, not from here.",
          },
        },
      ],
    },
    /**
     * The three platforms that make the architecture prove it is not a CSS
     * trick. None of them shares a value syntax with the web and none of them
     * parses one: they read the same authored structures and serialize them
     * their own way, which is only possible because no token contains CSS.
     *
     * Each is its own platform rather than three more files on `ts`, so that it
     * can grow its own transforms and so `--check` names them one by one when
     * one of them drifts.
     */
    json: {
      transforms: ["name/axis-stripped"],
      buildPath: "tokens/generated/",
      files: [
        {
          destination: "values.json",
          format: "json/values",
          filter: () => true,
          options: {
            note: "GENERATED by `yarn tokens`. The resolved token set with no platform's syntax applied: primitives once, the canonical semantic slice once, then one entry per axis slice stating only what that slice changes. Every token keeps both its authored reference and its resolved value, because a platform with live indirection needs the first and a platform without one needs the second.",
          },
        },
      ],
    },
    figma: {
      transforms: ["name/axis-stripped"],
      buildPath: "tokens/generated/figma/",
      files: [
        {
          destination: "tokens.json",
          format: "figma/tokens-studio",
          filter: () => true,
        },
        {
          destination: "$themes.json",
          format: "figma/themes",
          filter: () => true,
        },
        {
          destination: "$metadata.json",
          format: "figma/metadata",
          filter: () => true,
        },
      ],
    },
    swift: {
      transforms: ["name/axis-stripped"],
      buildPath: "tokens/generated/swift/",
      files: [
        {
          destination: "DesignTokens.swift",
          format: "swift/tokens",
          filter: () => true,
        },
      ],
    },
  },
});

/**
 * Gate 0 — the preprocessors. The typography expander refuses an incomplete
 * *step* — the roots stating a step's five facets may differ, but their union
 * has to be exactly the five, each stated once — and it runs in here rather
 * than beside the gates below because the tree it checks does not survive
 * into them.
 */
try {
  await sd.hasInitialized;
} catch (error) {
  console.error(`\n\u2717 ${error.message}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Gate 1 — the architecture. Runs on the preprocessed tree, before any CSS is
// written, so a layering mistake can never reach disk.
// ---------------------------------------------------------------------------
const problems = validate(sd.tokens);
if (problems.length) {
  console.error(
    `\n✗ Token architecture: ${problems.length} violation(s).${reportProblems(problems)}\n`
  );
  process.exit(1);
}
const counts = { primitive: 0, semantic: 0, component: 0 };
for (const { path } of walkTokens(sd.tokens)) {
  if (path[0] === "prim") counts.primitive += 1;
  else if (path[0] === "cmp") counts.component += 1;
  else counts.semantic += 1;
}
console.log(
  `✓ Architecture: ${counts.primitive} primitive, ${counts.semantic} semantic, ${counts.component} component tokens — layer rules hold.`
);

// ---------------------------------------------------------------------------
// Gate 2 — contrast, across all 24 colour worlds.
// ---------------------------------------------------------------------------
const { failures, warnings, regressions, checked } = checkContrast(sd.tokens, {
  strictApca: STRICT_APCA,
});
if (failures.length) {
  console.error(
    `\n✗ Contrast gate: ${failures.length} of ${checked} pairs below threshold.\n` +
      `${reportContrast(failures)}\n`
  );
  process.exit(1);
}
/* After the WCAG gate, because a WCAG failure is the stronger statement and
   should be the first thing on screen. */
const backwards = regressions.filter((r) => r.severity === "fail");
if (backwards.length) {
  console.error(
    `\n✗ Contrast direction: ${backwards.length} pair(s) are less legible under ` +
      `high contrast and land below target.\n${reportContrast(backwards)}\n`
  );
  process.exit(1);
}
console.log(
  `✓ Contrast: ${checked} pairs across ${AXES.theme.values.length} themes x ` +
    `${AXES.appearance.values.length} appearances x ${AXES.contrast.values.length} contrast levels pass WCAG.`
);
console.log(
  "✓ Contrast direction: high contrast never drops a pair below its target."
);
if (warnings.length) {
  console.warn(
    `\n⚠ APCA advisory: ${warnings.length} pair(s) pass WCAG but fall short of the APCA target.\n` +
      `${reportContrast(warnings)}\n  (run with --strict-apca to fail the build on these)\n`
  );
}
/* Its own section, deliberately after the APCA wall and never inside it. A
   41-line advisory list is where the brutalist regression hid for as long as
   it did; a direction problem folded into that list is a direction problem
   nobody reads. */
const spent = regressions.filter((r) => r.severity === "warn");
if (spent.length) {
  console.warn(
    `\n⚠ Contrast direction advisory: ${spent.length} pair(s) score lower under ` +
      `high contrast but stay above target.\n${reportContrast(spent)}\n`
  );
}

if (CHECK_ONLY) {
  // -------------------------------------------------------------------------
  // Gate 3 — drift. The generated CSS and the TS manifest are committed, so the
  // two gates above can pass while the files on disk are from an older version
  // of the JSON: the site then renders values nobody can find in the sources.
  // Formatting through the same `formatAllPlatforms` path the writer uses means
  // this gate cannot disagree with `yarn tokens` about what the output *should*
  // be — it only refuses to write it.
  // -------------------------------------------------------------------------
  // Formatting prints Style Dictionary's own per-file `✔︎ <path>` lines, which
  // claim a write that `--check` never performs. Swallowed here so the only
  // thing this mode says about the generated files is the verdict below.
  const log = console.log;
  console.log = () => {};
  let platforms;
  try {
    platforms = await sd.formatAllPlatforms();
  } finally {
    console.log = log;
  }
  const stale = [];
  for (const outputs of Object.values(platforms)) {
    for (const { destination, output } of outputs) {
      if (!destination || typeof output !== "string") continue;
      let onDisk = null;
      try {
        onDisk = await readFile(destination, "utf8");
      } catch {
        // Missing counts as drift, not as an error: a fresh checkout that lost a
        // generated file should fail the same way a stale one does.
      }
      if (onDisk !== output) {
        stale.push(`${destination}${onDisk === null ? " (missing)" : ""}`);
      }
    }
  }
  if (stale.length) {
    console.error(
      `\n✗ Token drift: ${stale.length} generated file(s) do not match the JSON sources.\n` +
        stale.map((file) => `  ${file}`).join("\n") +
        `\n\n  Run \`yarn tokens\` and commit the result.\n`
    );
    process.exit(1);
  }
  console.log(
    `✓ No drift: all ${Object.values(platforms).flat().length} generated files match the JSON sources.`
  );
  console.log("\n--check: all gates passed, no files written.");
  process.exit(0);
}

await sd.buildAllPlatforms();
