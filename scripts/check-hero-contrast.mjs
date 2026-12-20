#!/usr/bin/env node
/**
 * Gate: the hero's contrast ceiling leaves an animation worth painting.
 *
 * The hero is the one place on the site where text sits on a *moving*
 * backdrop. `lib/hero/contrast.ts` handles the legibility half at runtime —
 * it bounds the canvas's alpha so the headline clears 4.5:1 whatever the
 * treatment painted — which means the headline cannot go illegible. What it
 * can do instead is go invisible: a theme whose backdrop and text sit close
 * together in luminance drives the ceiling towards zero, and the hero quietly
 * degrades to the static gradient with no error anywhere.
 *
 * So the ceiling is computed here too, from the same generated CSS the
 * browser reads, and a theme that would be left with less than `FLOOR` of its
 * animation fails the build. The runtime keeps the hero readable; this keeps
 * it worth looking at.
 *
 *   node scripts/check-hero-contrast.mjs
 */
import { readFileSync } from "node:fs";
import { converter } from "culori";

import { AXES } from "../tokens/lib/axes.mjs";

/** Must match `MIN_RATIO` in `lib/hero/palette.ts`. */
const MIN_RATIO = 4.5;
/** Must match `WASH_RATIO` in `lib/hero/palette.ts`. */
const WASH_RATIO = 3;

/**
 * The least canvas a theme may be left with. Below this the treatment is a
 * faint haze over the gradient and the hero has lost its point — which is a
 * design decision to make deliberately, by moving this number, not something
 * to discover in a screenshot six themes later.
 */
const FLOOR = 0.2;

const root = new URL("..", import.meta.url).pathname;
const toRgb = converter("rgb");
const read = (file) =>
  readFileSync(root + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const declarations = (body) =>
  Object.fromEntries(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [
      m[1],
      m[2].trim(),
    ])
  );

const primitives = declarations(read("styles/tokens/primitives.css"));
const blocks = Object.fromEntries(
  [
    ...read("styles/tokens/semantic-color.css").matchAll(
      /([^{}]+)\{([^}]*)\}/g
    ),
  ].map((m) => [m[1].trim(), declarations(m[2])])
);

/** `var(--prim-…)` chains down to the literal the primitive layer holds. */
function resolve(value) {
  let current = value;
  for (let i = 0; i < 10 && current.startsWith("var("); i += 1) {
    current = primitives[current.slice(4, -1).trim()] ?? current;
  }
  return current;
}

function parse(value) {
  const c = toRgb(resolve(value));
  if (!c) throw new Error(`Cannot parse colour ${JSON.stringify(value)}`);
  const q = (n) => Math.max(0, Math.min(255, Math.round(n * 255)));
  return { rgb: [q(c.r), q(c.g), q(c.b)], alpha: c.alpha ?? 1 };
}

const over = ({ rgb, alpha }, under) =>
  alpha >= 1
    ? rgb
    : rgb.map((v, i) => Math.round(v * alpha + under[i] * (1 - alpha)));

const srgbToLin = (c) =>
  c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const luminance = ([r, g, b]) =>
  0.2126 * srgbToLin(r / 255) +
  0.7152 * srgbToLin(g / 255) +
  0.0722 * srgbToLin(b / 255);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The port of `worstRatio` from `lib/hero/contrast.ts` — same two extremes. */
function worstRatio(backdrop, text, alpha) {
  const mix = (c) => (1 - alpha) * c;
  const dark = luminance(backdrop.map(mix));
  const light = luminance(backdrop.map((c) => mix(c) + 255 * alpha));
  const ink = luminance(text);
  if (ink >= dark && ink <= light) return 1;
  return Math.min(ratio(ink, dark), ratio(ink, light));
}

function inkCeiling(backdrop, text, minRatio) {
  if (worstRatio(backdrop, text, 1) >= minRatio) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (worstRatio(backdrop, text, mid) >= minRatio) lo = mid;
    else hi = mid;
  }
  return lo;
}

const ROOT = { light: [255, 255, 255], dark: [0, 0, 0] };
const rows = [];
const failures = [];

for (const theme of AXES.theme.values) {
  for (const appearance of AXES.appearance.values) {
    for (const contrast of AXES.contrast.values) {
      const selector =
        `[data-theme="${theme}"][data-appearance="${appearance}"]` +
        (contrast === AXES.contrast.default
          ? ""
          : `[data-contrast="${contrast}"]`);
      /** `high` is a delta set, so unchanged names fall back to the baseline. */
      const vars = {
        ...blocks[`[data-theme="${theme}"][data-appearance="${appearance}"]`],
        ...(blocks[selector] ?? {}),
      };
      const value = (name) => {
        const raw = vars[name];
        if (!raw) throw new Error(`No ${name} in ${selector}`);
        return parse(raw);
      };

      const base = over(value("--sem-surface-base"), ROOT[appearance]);
      const hero = over(
        value("--sem-surface-hero"),
        over(value("--sem-surface-hero-accent"), ROOT[appearance])
      );
      const heroAccent = over(
        value("--sem-surface-hero-accent"),
        ROOT[appearance]
      );
      const ink = over(value("--sem-content-on-hero"), base);

      /** Both gradient stops: `--cmp-hero-bg` and `--cmp-hero-bg-accent`. */
      const clamped = Math.min(
        inkCeiling(hero, ink, MIN_RATIO),
        inkCeiling(heroAccent, ink, MIN_RATIO)
      );
      /** The port of `washSafe`: a theme whose wash is legible on its own
       *  paints it unclamped, so the ceiling does not limit its hero. */
      const washSafe = ["--sem-accent-wash", "--sem-accent-wash-alt"].every(
        (name) =>
          ratio(luminance(over(value(name), hero)), luminance(ink)) >=
          WASH_RATIO
      );
      const ceiling = washSafe ? 1 : clamped;
      const combo = `${theme}/${appearance}/${contrast}`;
      rows.push({ combo, ceiling });
      if (ceiling < FLOOR) failures.push({ combo, ceiling });
    }
  }
}

const pct = (n) => `${Math.round(n * 100)}%`;
const lowest = rows.reduce((a, b) => (b.ceiling < a.ceiling ? b : a));

if (failures.length) {
  console.error(
    `\n✗ Hero contrast: ${failures.length} combination(s) leave the canvas ` +
      `below ${pct(FLOOR)} once the headline is held to ${MIN_RATIO}:1.\n`
  );
  for (const { combo, ceiling } of failures) {
    console.error(`    ${combo.padEnd(28)} ${pct(ceiling)}`);
  }
  console.error(
    `\n  Move the theme's \`surface.sunken\` or \`content.primary\` further ` +
      `apart in luminance, or lower FLOOR in this file deliberately.\n`
  );
  process.exit(1);
}

console.log(
  `✓ Hero contrast: ${rows.length} combinations keep the headline at ` +
    `${MIN_RATIO}:1 with at least ${pct(lowest.ceiling)} of the canvas ` +
    `(lowest: ${lowest.combo}).`
);
