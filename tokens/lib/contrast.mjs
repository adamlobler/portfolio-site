/**
 * The contrast gate.
 *
 * Six themes × two appearances × two contrast levels is 24 colour worlds, and
 * nobody eyeballs 24 worlds before a deploy. So the build scores every
 * content-on-surface and label-on-control pair in all of them and refuses to
 * emit CSS for a theme that is not legible. A broken theme fails in CI, not in
 * someone's browser.
 *
 * Two metrics, deliberately treated differently:
 *
 *   WCAG 2.1 contrast ratio — the **gate**. It is the normative, cited standard,
 *     so a failure here fails the build.
 *   APCA (Lc)              — **advisory**. Perceptually far better, especially
 *     for light-on-dark, but still a draft inside WCAG 3, so it reports rather
 *     than blocks. `--strict-apca` promotes its warnings to failures.
 *
 * And a third judgement, on the contrast *axis* rather than on one world:
 *
 *   direction — `high` contrast exists to make things easier to see, so a pair
 *     that scores **worse** under `high` than under `normal` is the axis doing
 *     the opposite of its job. That is a **failure** when it also leaves the
 *     pair under its target, and an advisory when the pair stays above it.
 *     The second tier is not pedantry deferred: high contrast legitimately
 *     trades a little label contrast for surface separation — pushing
 *     `action.secondary` off a white page costs its dark label ten points it
 *     can easily afford — and a rule that forbade that would force every such
 *     surface back to blending into the page. Scored on APCA only; WCAG is too
 *     coarse for its direction to mean anything.
 *
 * Translucency is composited, not ignored: the `glass` theme's surfaces are
 * alpha primitives, and measuring those un-composited would score a
 * see-through panel against nothing. Each colour is flattened down its real
 * backdrop stack before either metric runs.
 */
import { converter } from "culori";
import { cssColor } from "./transforms.mjs";
import { APCAcontrast, sRGBtoY } from "apca-w3";
import { AXES, DEFAULTS } from "./axes.mjs";

const toRgb = converter("rgb");

/** fg, bg, and which readability class the pair belongs to. */
const PAIRS = [
  ["content.primary", "surface.base", "body"],
  ["content.primary", "surface.raised", "body"],
  ["content.primary", "surface.overlay", "body"],
  ["content.secondary", "surface.base", "body"],
  ["content.secondary", "surface.raised", "body"],
  ["content.muted", "surface.base", "body"],
  ["content.muted", "surface.raised", "body"],
  ["content.muted", "surface.sunken", "body"],
  /**
   * The hero. Its backdrop is `surface.sunken` rather than `surface.base`, and
   * the headline sitting on it is the page's largest piece of text — so the
   * pair is scored here rather than inferred from the `content.muted` row
   * above it. The canvas marks are non-text graphics on that same backdrop.
   */
  ["content.primary", "surface.sunken", "body"],
  ["content.on-hero", "surface.hero", "body"],
  ["content.on-hero", "surface.hero-accent", "body"],
  ["action.hero-content", "surface.hero", "body"],
  ["action.hero-content", "surface.hero-accent", "body"],
  ["action.hero-primary-content", "action.hero-primary", "body"],
  ["accent.default", "surface.sunken", "nontext"],
  ["content.inverse", "surface.inverse", "body"],
  /**
   * The brand band. Both gradient stops are scored against the same label,
   * which is enough *because both stops sit on the same side of the label in
   * luminance*: the interpolated colour is then bracketed by the two, so no
   * point along the ramp can be worse than the worse endpoint. A theme that
   * paired a light stop with a dark one would pass here and still be
   * illegible mid-band — so keep new bands on one side.
   */
  ["content.on-brand", "surface.brand", "body"],
  ["content.on-brand", "surface.brand-accent", "body"],
  /**
   * The on-brand button and the social chip invert that pair. Numerically
   * redundant while both stops are opaque, and deliberately kept: `flatten()`
   * composites a colour down `surface.base`, so this is the only entry that
   * fires if a brand stop is ever made translucent — at which point it is a
   * see-through *label*, not a see-through surface.
   */
  ["surface.brand", "content.on-brand", "control"],
  ["content.primary", "accent.subtle", "body"],
  ["accent.default", "surface.base", "body"],
  ["accent.default", "surface.raised", "body"],
  ["action.primary-content", "action.primary", "control"],
  ["action.primary-content", "action.primary-hover", "control"],
  ["action.primary-content", "action.primary-active", "control"],
  ["action.secondary-content", "action.secondary", "control"],
  ["action.secondary-content", "action.secondary-hover", "control"],
  ["action.secondary-content", "action.secondary-active", "control"],
  ["border.strong", "surface.base", "nontext"],
  ["focus.ring", "surface.base", "nontext"],
];

/**
 * Scored for *direction* only, never against a floor.
 *
 * These are the other half of what high contrast is for: not "can you read the
 * label" but "can you see the control at all". They are deliberately kept out
 * of `PAIRS`, because against an absolute threshold they are meaningless — a
 * secondary button is *supposed* to sit a shade off the page (all twelve cells
 * score under the 3.0 non-text floor), and brutalist's and solar's yellow
 * primaries sit under it too. Their edge comes from a border, not from fill
 * luminance. What they can say is whether `high` moved them the right way,
 * which is exactly what the direction check asks.
 */
const DIRECTIONAL = [
  [["action.primary", "action.primary-border"], "surface.base", "nontext"],
  [["action.secondary", "border.default"], "surface.base", "nontext"],
];

/** WCAG is the gate; APCA is advisory unless --strict-apca. */
const THRESHOLDS = {
  body: { wcag: 4.5, apca: 60, label: "body text" },
  control: { wcag: 4.5, apca: 60, label: "control label" },
  nontext: { wcag: 3.0, apca: 30, label: "non-text" },
  /* Only reached through `EXCEPTIONS` below. */
  display: { wcag: 3.0, apca: 45, label: "display text" },
};

const lookup = (tree, path) =>
  path
    .split(".")
    .reduce((node, key) => (node == null ? undefined : node[key]), tree);

/** Follow a chain of pure references down to a literal primitive value. */
function resolveLiteral(tokens, value, seen = new Set()) {
  let current = value;
  while (typeof current === "string" && /^\s*\{[^}]+\}\s*$/.test(current)) {
    const ref = current.trim().slice(1, -1);
    if (seen.has(ref)) throw new Error(`Reference cycle at {${ref}}`);
    seen.add(ref);
    const node = lookup(tokens, ref);
    if (node === undefined) throw new Error(`Unresolvable reference {${ref}}`);
    current = node.$value;
  }
  return current;
}

/**
 * The effective value of a semantic colour in one axis combination. `high`
 * contrast is a delta set, so it falls back to the baseline name by name —
 * exactly the way the emitted CSS cascade behaves.
 */
function semanticValue(tokens, { theme, appearance, contrast }, name) {
  const base = `semColor.${theme}.${appearance}`;
  const node =
    (contrast !== DEFAULTS.contrast
      ? lookup(tokens, `${base}.${contrast}.${name}`)
      : undefined) ?? lookup(tokens, `${base}.${DEFAULTS.contrast}.${name}`);
  if (!node) throw new Error(`No semantic colour "${name}" in ${base}`);
  return resolveLiteral(tokens, node.$value);
}

const ROOT_BACKDROP = { light: [255, 255, 255], dark: [0, 0, 0] };

/**
 * Parse to 8-bit RGB plus alpha.
 *
 * Colours arrive as structured data now, so they are serialized to CSS first
 * and handed to culori as a string. That is deliberate rather than lazy: the
 * gate then scores the *exact* text the stylesheet will carry, so a bug in the
 * serializer shows up as a contrast failure instead of hiding behind a second,
 * independent reading of the same token.
 */
function parse(value) {
  const c = toRgb(typeof value === "string" ? value : cssColor(value));
  if (!c) throw new Error(`Cannot parse colour ${JSON.stringify(value)}`);
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n * 255)));
  return { rgb: [clamp(c.r), clamp(c.g), clamp(c.b)], alpha: c.alpha ?? 1 };
}

/** Source-over composite of `top` onto an opaque `under`. */
const composite = ({ rgb, alpha }, under) =>
  alpha >= 1
    ? rgb
    : rgb.map((v, i) => Math.round(v * alpha + under[i] * (1 - alpha)));

/** Flatten a semantic colour down its real backdrop stack to an opaque RGB. */
function flatten(tokens, combo, name) {
  const root = ROOT_BACKDROP[combo.appearance];
  const base = composite(
    parse(semanticValue(tokens, combo, "surface.base")),
    root
  );
  if (name === "surface.base") return base;
  return composite(parse(semanticValue(tokens, combo, name)), base);
}

const srgbToLin = (c) =>
  c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const luminance = ([r, g, b]) =>
  0.2126 * srgbToLin(r / 255) +
  0.7152 * srgbToLin(g / 255) +
  0.0722 * srgbToLin(b / 255);

function wcagRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const apcaLc = (fg, bg) => Math.abs(APCAcontrast(sRGBtoY(fg), sRGBtoY(bg)));

/**
 * Pairs one theme scores at a lower floor than everyone else.
 *
 * `meridian` paints its hero and bands in two reference colours, and white on
 * the green is 3.3:1. That clears WCAG's large-text floor, which the headlines
 * qualify for and the smaller copy does not: a known trade, kept to the theme
 * that made it.
 */
const EXCEPTIONS = {
  meridian: {
    "content.on-hero on surface.hero": "display",
    "content.on-hero on surface.hero-accent": "display",
    "action.hero-content on surface.hero": "display",
    "action.hero-content on surface.hero-accent": "display",
    "content.on-brand on surface.brand-accent": "display",
  },
};

/** The floor-scored pairs and the direction-only ones, in one pass. */
const SWEEP = [
  ...PAIRS.map(([fg, bg, kind]) => [[fg], bg, kind, true]),
  ...DIRECTIONAL.map(([fg, bg, kind]) => [[fg].flat(), bg, kind, false]),
];

/** Lc below which a drop is noise rather than a direction. The report rounds
 *  to whole numbers, so anything under a point cannot be shown anyway. */
const DIRECTION_EPSILON = 1;

export function checkContrast(tokens, { strictApca = false } = {}) {
  const failures = [];
  const warnings = [];
  /** Every score, so the axis can be read across afterwards. Keyed on the
   *  contrast *value* rather than a boolean, so a third level would work. */
  const scores = new Map();
  let checked = 0;

  for (const theme of AXES.theme.values) {
    for (const appearance of AXES.appearance.values) {
      for (const contrast of AXES.contrast.values) {
        const combo = { theme, appearance, contrast };
        const where = `${theme}/${appearance}/${contrast}`;
        for (const [fgNames, bgName, kind, floored] of SWEEP) {
          const fgName = fgNames.join(" / ");
          const limit =
            THRESHOLDS[EXCEPTIONS[theme]?.[`${fgName} on ${bgName}`] ?? kind];
          let fgs, bg;
          try {
            bg = flatten(tokens, combo, bgName);
            fgs = fgNames.map((name) =>
              composite(parse(semanticValue(tokens, combo, name)), bg)
            );
          } catch (error) {
            failures.push({
              where,
              pair: `${fgName} on ${bgName}`,
              detail: error.message,
            });
            continue;
          }
          /* Several candidates means "whichever of these separates it", not
             "all of them must": a secondary button is told apart from the page
             by its edge when its fill is flush with it, and the eye takes the
             stronger of the two. Scoring the fill alone called a ghost button
             with a heavy border invisible. */
          const best = (score) => Math.max(...fgs.map(score));
          const fg = fgs[0];
          const ratio = floored
            ? wcagRatio(fg, bg)
            : best((c) => wcagRatio(c, bg));
          const lc = floored ? apcaLc(fg, bg) : best((c) => apcaLc(c, bg));
          scores.set(
            `${theme}|${appearance}|${fgName} on ${bgName}|${contrast}`,
            lc
          );
          /* Directional pairs have no floor to be below — see DIRECTIONAL. */
          if (!floored) continue;
          checked += 1;
          const entry = {
            where,
            pair: `${fgName} on ${bgName}`,
            kind: limit.label,
            detail: `WCAG ${ratio.toFixed(2)}:1 (needs ${limit.wcag}) · APCA Lc ${lc.toFixed(0)} (wants ${limit.apca})`,
          };
          if (ratio < limit.wcag) failures.push(entry);
          else if (lc < limit.apca)
            (strictApca ? failures : warnings).push(entry);
        }
      }
    }
  }
  /**
   * Now read the axis across, rather than one world at a time.
   *
   * A pair that scores worse under `high` than under `normal` is the contrast
   * axis working against itself. Whether that is a bug depends on where it
   * lands: under the target it is one, above it the theme has merely spent
   * headroom it had — see the note at the top of this file.
   */
  const regressions = [];
  for (const theme of AXES.theme.values) {
    for (const appearance of AXES.appearance.values) {
      for (const contrast of AXES.contrast.values) {
        if (contrast === DEFAULTS.contrast) continue;
        for (const [fgName, bgName, kind, floored] of SWEEP) {
          const pair = `${fgName} on ${bgName}`;
          const key = (level) => `${theme}|${appearance}|${pair}|${level}`;
          const base = scores.get(key(DEFAULTS.contrast));
          const lifted = scores.get(key(contrast));
          if (base === undefined || lifted === undefined) continue;
          if (base - lifted <= DIRECTION_EPSILON) continue;
          const limit = THRESHOLDS[kind];
          regressions.push({
            where: `${theme}/${appearance}`,
            pair,
            kind: limit.label,
            /* Only a pair with a meaningful floor can be *below* one. A
               directional pair has none — a secondary button that blends into
               the page is doing as it is told — so the worst it can report is
               that the axis moved it the wrong way. */
            severity: floored && lifted < limit.apca ? "fail" : "warn",
            /* Not printed — `where` is the comparison, not a world. Kept so
               the overlap filter below can name the world that was scored. */
            level: contrast,
            detail:
              `APCA Lc ${base.toFixed(0)} at ${DEFAULTS.contrast} ` +
              `→ ${lifted.toFixed(0)} at ${contrast} (wants ${limit.apca})`,
          });
        }
      }
    }
  }

  /* A direction failure is below its target, so the per-world sweep already
     filed it as an APCA advisory. State each problem once, in the louder
     place. */
  const backwards = new Set(
    regressions
      .filter((r) => r.severity === "fail")
      .map((r) => `${r.where}/${r.level}|${r.pair}`)
  );
  /* Only the high-contrast line goes; the same pair's `normal` advisory, if it
     has one, is a separate statement about a separate world and stays. */
  const kept = warnings.filter((w) => !backwards.has(`${w.where}|${w.pair}`));

  return { failures, warnings: kept, regressions, checked };
}

export const reportContrast = (items) =>
  items
    .map(
      ({ where, pair, detail }) =>
        `    ${where.padEnd(26)} ${pair.padEnd(46)} ${detail}`
    )
    .join("\n");
