#!/usr/bin/env node
/**
 * Gate: nothing sets a font size outside the type ramp.
 *
 * Size lives on the density axis (`semDim.<density>.text.*.size`), so a page
 * follows `data-density` only for as long as every word on it reads a ramp
 * token. One hard-coded `text-[18px]` is invisible — it looks right at the
 * density it was written at, and silently refuses to move at the other two.
 * That is exactly how every case study ended up frozen while the rest of the
 * site resized: three arbitrary values on one `<article>`.
 *
 * Nothing else could catch it. The classes are valid Tailwind, the types are
 * fine, ESLint has no opinion, and the page looks correct until someone flips
 * an axis. So it is checked here.
 *
 *   node scripts/check-type-scale.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { relative, join } from "node:path";

const root = new URL("..", import.meta.url).pathname;

const SOURCE_ROOTS = ["app", "components", "content", "lib"];
const SOURCE_EXTENSIONS = /\.(tsx?|jsx?|mdx)$/;
/** Hand-written CSS only. `styles/tokens/*` is generated — it *is* the ramp. */
const STYLESHEETS = ["styles/globals.css", "styles/recipes.css"];

/**
 * An arbitrary font size: `text-[18px]`, and the same behind any run of
 * modifiers — `prose-p:text-[18px]`, `md:text-[1.125rem]`,
 * `prose-em:lg:text-[14px]`. Lengths only: `text-[var(--…)]` is reaching for a
 * token and `text-[#fff]` is a colour, so neither is a hit.
 */
const ARBITRARY = /\btext-\[\s*[\d.]+(px|r?em|pt|ch|vw|vh)\s*\]/g;
/**
 * Tailwind's built-in scale. The build deletes this namespace (see the
 * `--text-*: initial` reset in tokens/lib/formats.mjs), so these classes mint
 * nothing at all and fail silently rather than loudly — which is worse than a
 * wrong size. The `-` lookbehind keeps `max-w-3xl`, `max-w-xs` and friends out.
 */
const BUILT_IN = /(?<![\w-])text-(xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/g;
/** A raw declaration in hand-written CSS that is not built from a token. */
const RAW_FONT_SIZE = /font-size\s*:\s*([^;]+);/g;

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (SOURCE_EXTENSIONS.test(entry)) yield path;
  }
}

/**
 * Comments and fenced code are prose, not markup. Blanked rather than removed
 * so line numbers still point at the real file.
 */
function stripNonCode(source) {
  const blank = (text) => text.replace(/[^\n]/g, " ");
  return source
    .replace(/```[\s\S]*?```/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(
      /(^|[^:])\/\/[^\n]*/g,
      (match, prefix) => prefix + blank(match.slice(prefix.length))
    );
}

const problems = [];
const report = (where, found, hint) => problems.push({ where, found, hint });

for (const dir of SOURCE_ROOTS) {
  for (const file of walk(join(root, dir))) {
    const lines = stripNonCode(readFileSync(file, "utf8")).split("\n");
    lines.forEach((line, index) => {
      const where = `${relative(root, file)}:${index + 1}`;
      for (const [found] of line.matchAll(ARBITRARY))
        report(
          where,
          found,
          "a fixed size — use a ramp class (text-body1, text-h2, …)"
        );
      for (const [found] of line.matchAll(BUILT_IN))
        report(
          where,
          found,
          "Tailwind's own scale is removed from this build; it mints nothing"
        );
    });
  }
}

for (const sheet of STYLESHEETS) {
  const lines = readFileSync(join(root, sheet), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, (text) => text.replace(/[^\n]/g, " "))
    .split("\n");
  /** A declaration may be wrapped over several lines by Prettier. */
  const source = lines.join("\n");
  for (const match of source.matchAll(RAW_FONT_SIZE)) {
    const value = match[1].replace(/\s+/g, " ").trim();
    if (/var\(--(cmp|sem|btn)-/.test(value)) continue;
    const line = source.slice(0, match.index).split("\n").length;
    report(
      `${sheet}:${line}`,
      `font-size: ${value}`,
      "build it from a --cmp-* or --sem-* token"
    );
  }
}

if (problems.length) {
  console.error(
    `\n✗ type scale: ${problems.length} font size(s) set outside the ramp.\n` +
      problems
        .map(
          ({ where, found, hint }) =>
            `    ${where}\n      ${found}\n        ${hint}`
        )
        .join("\n") +
      `\n\n  These look right at the density they were written at and refuse to move\n` +
      `  at the other two. Point them at a semantic or component token instead.\n`
  );
  process.exit(1);
}

console.log(
  `✓ type scale: every font size in ${SOURCE_ROOTS.join("/")} and ` +
    `${STYLESHEETS.length} stylesheet(s) goes through the ramp.`
);
