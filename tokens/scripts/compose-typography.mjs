#!/usr/bin/env node
/**
 * One-shot codemod: the type ramp's loose facets → DTCG `typography` composites.
 *
 * Before: `semDim.<density>.text.<step>.size` held the size, and
 * `sem.text.<step>.{leading,weight,tracking,family?}` held the rest — two
 * files, two axes, and a facet set that was not uniform (`h1`–`h6` named a
 * family, the seven body steps left it to be inherited from
 * `cmp.page.font-family`).
 *
 * After: one composite per step per density carrying all five fields, and
 * `sem.text` reduced to the prose that explains the ramp. The seven body steps
 * gain an explicit `{sem.font.body}` — the one deliberate change in behaviour,
 * and the reason `git diff styles/tokens/` is not quite empty after this phase.
 *
 * Reads the old shape out of the files it is about to rewrite, so it can only
 * be run once; kept in the tree because the *derivation* is the interesting
 * part — it says where every composite field came from.
 *
 *   node tokens/scripts/compose-typography.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const BASE = "tokens/semantic/invariant/base.json";
const DENSITIES = ["compact", "comfortable", "spacious"];
const densityFile = (d) => `tokens/semantic/density/${d}.json`;

/** The family a step with no authored one was inheriting from the page. */
const INHERITED_FAMILY = "{sem.font.body}";

/**
 * The span of `"<key>": { … }` inside `text`, including the member's own
 * indentation and its trailing comma. Brace-counted rather than parsed,
 * because the files are hand-formatted and the rest of each one has to come
 * back byte-identical.
 */
function memberSpan(source, key, indent) {
  const open = `${" ".repeat(indent)}"${key}": {`;
  const start = source.indexOf(open);
  if (start === -1) throw new Error(`no "${key}" member at indent ${indent}`);
  let depth = 0;
  let i = source.indexOf("{", start);
  for (; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}" && (depth -= 1) === 0) break;
  }
  let end = i + 1;
  if (source[end] === ",") end += 1;
  return { start, end };
}

const json = (file) => JSON.parse(readFileSync(file, "utf8"));

/**
 * `JSON.stringify`, but with non-ASCII escaped back to `\uXXXX`. The files
 * being rewritten spell their em dashes that way and the rest of each one has
 * to come back byte-identical, so the new members match rather than diverge.
 */
const str = (value) =>
  JSON.stringify(value).replace(
    /[^\x20-\x7e]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`
  );

// ---- read the old shape ---------------------------------------------------
const invariant = json(BASE).sem.text;
const steps = Object.keys(invariant).filter((k) => !k.startsWith("$"));
const sizes = Object.fromEntries(
  DENSITIES.map((d) => [
    d,
    Object.fromEntries(
      Object.entries(json(densityFile(d)).semDim[d].text)
        .filter(([k]) => !k.startsWith("$"))
        .map(([step, node]) => [step, node.size.$value])
    ),
  ])
);

// ---- write the composites -------------------------------------------------
const RAMP_NOTE =
  "Each step is one `typography` composite, so a reader asking what `%STEP%` is gets the whole answer in one place instead of half of it here and half in the invariant set. Only `size` differs between the three densities, so only `size` is emitted into `[data-density]` — the build hoists the other four facets into `:root`, where they are declared once and shared.";

for (const density of DENSITIES) {
  const file = densityFile(density);
  let source = readFileSync(file, "utf8");
  const { start, end } = memberSpan(source, "text", 6);
  const old = JSON.parse(
    `{${source.slice(start, end).replace(/,$/, "")}}`
  ).text;

  const lines = [
    '      "text": {',
    '        "$type": "typography",',
    `        "$description": ${str(
      old.$description.replace(
        /Only `size` varies here; leading, weight and tracking are set once in the invariant ramp\./,
        RAMP_NOTE.replace("%STEP%", "h2")
      )
    )},`,
  ];
  steps.forEach((step, index) => {
    const facets = invariant[step];
    lines.push(
      `        "${step}": {`,
      '          "$value": {',
      `            "fontSize":      ${str(sizes[density][step])},`,
      `            "lineHeight":    ${str(facets.leading.$value)},`,
      `            "fontWeight":    ${str(facets.weight.$value)},`,
      `            "letterSpacing": ${str(facets.tracking.$value)},`,
      `            "fontFamily":    ${str(facets.family?.$value ?? INHERITED_FAMILY)}`,
      "          }",
      `        }${index === steps.length - 1 ? "" : ","}`
    );
  });
  lines.push("      },");

  source =
    source.slice(0, start) + lines.join("\n") + "\n" + source.slice(end + 1);
  writeFileSync(file, source);
  console.log(`✓ ${file} — ${steps.length} composites`);
}

// ---- reduce sem.text to its prose -----------------------------------------
{
  let source = readFileSync(BASE, "utf8");
  const { start, end } = memberSpan(source, "text", 4);
  const note =
    "The type ramp's prose. The steps themselves are authored as `typography` composites on the density axis — `semDim.<density>.text.*` — because how big body copy sets is part of how dense a page is, not a constant. What lands *here* is whichever facets of those composites turn out not to vary on density: today that is leading, weight, tracking and family, hoisted by the build rather than hand-maintained, which is why this group looks empty in the source and full in `semantic-root.css`. Leading is a unitless ratio so one value holds across all three size slices; weight, tracking and family resolve through `--sem-weight-*` / `--sem-tracking-*` / `--sem-font-*`, which the expression axis owns.";
  const replacement = `    "text": {\n      "$description": ${str(note)}\n    },`;
  source = source.slice(0, start) + replacement + "\n" + source.slice(end + 1);
  writeFileSync(BASE, source);
  console.log(`✓ ${BASE} — sem.text reduced to prose`);
}
