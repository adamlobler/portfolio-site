/**
 * Scaffolding script — regenerates `tokens/primitives/color.json`.
 *
 * Primitive colour ramps are *perceptually* even, not evenly spaced in sRGB:
 * every step is placed on a fixed OKLCH lightness curve with a chroma bell that
 * peaks mid-ramp, which is why the 500s read as "the same strength" across hues.
 *
 * Two kinds of ramp:
 *   - `derive`: generated from an anchor hue/chroma (the five new theme ramps).
 *   - `adopt` : the existing brand hexes, converted to OKLCH so the whole
 *               primitive layer speaks one colour space. Values are preserved,
 *               not re-derived, so the violet theme still matches the live site.
 *
 * Run with `node tokens/scripts/make-color-primitives.mjs`. The emitted JSON is
 * committed and is the source of truth; this script only exists so the curve
 * behind the numbers is auditable.
 */
import { writeFileSync } from "node:fs";
import { converter, formatHex } from "culori";

const toOklch = converter("oklch");
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

/** Fixed lightness curve shared by every derived ramp. */
const LIGHTNESS = [
  0.975, 0.94, 0.885, 0.825, 0.75, 0.665, 0.58, 0.49, 0.405, 0.32, 0.22,
];
/** Chroma multiplier — peaks at 500, collapses at both ends. */
const CHROMA_CURVE = [
  0.18, 0.34, 0.6, 0.82, 0.96, 1, 0.94, 0.82, 0.66, 0.5, 0.34,
];

const round = (n, p = 4) => Number(n.toFixed(p));

/** Derive an 11-step ramp from a peak chroma and a hue (optionally a hue arc). */
function derive({ hue, chroma, hueShift = 0 }) {
  return STEPS.map((step, i) => [
    step,
    {
      l: round(LIGHTNESS[i], 3),
      c: round(chroma * CHROMA_CURVE[i]),
      h: round(hue + hueShift * (i / (STEPS.length - 1) - 0.5) * 2, 2),
    },
  ]);
}

/** Convert existing brand hexes to OKLCH, keeping their exact appearance. */
function adopt(hexes) {
  return Object.entries(hexes).map(([step, hex]) => {
    const { l, c, h } = toOklch(hex);
    return [step, { l: round(l, 3), c: round(c), h: round(h ?? 0, 2) }];
  });
}

/**
 * An 11-step ramp through one exact colour: it sits at 500, lightness runs
 * from it to the shared curve's two ends, and chroma follows the shared bell.
 */
function anchored(hex) {
  const anchor = toOklch(hex);
  const mid = STEPS.indexOf(500);
  const last = STEPS.length - 1;
  return STEPS.map((step, i) => {
    const end = i < mid ? 0 : last;
    const t = (i - mid) / (end - mid || 1);
    const l = anchor.l + (LIGHTNESS[end] - anchor.l) * (i === mid ? 0 : t);
    return [
      step,
      {
        l: round(l, i === mid ? 4 : 3),
        c: round(anchor.c * CHROMA_CURVE[i]),
        h: round(anchor.h, 2),
      },
    ];
  });
}

const css = ({ l, c, h }) => `oklch(${l} ${c} ${h})`;
const oklchValue = (components, alpha) => ({
  colorSpace: "oklch",
  components,
  ...(alpha === undefined ? {} : { alpha }),
});
const srgbValue = (components, rest) => ({
  colorSpace: "srgb",
  components,
  ...rest,
});

const RAMPS = {
  // --- adopted from the live site, so the violet theme is pixel-faithful -----
  neutral: {
    $description: "Cool grey. The site's existing `gray` scale, adopted as-is.",
    steps: adopt({
      50: "#F0F1F3",
      100: "#E0E1E7",
      200: "#C1C3CE",
      300: "#A2A5B6",
      400: "#83879D",
      500: "#646985",
      600: "#4B4F64",
      700: "#323543",
      800: "#191A21",
      900: "#0A0B0D",
      950: "#050507",
    }),
  },
  violet: {
    $description:
      "Brand violet. The site's existing `primary` scale, adopted as-is.",
    steps: adopt({
      50: "#EEEAFE",
      100: "#DCD5FB",
      200: "#BAABF8",
      300: "#9780F4",
      400: "#7556F1",
      500: "#522CED",
      600: "#3E21B2",
      700: "#291677",
      800: "#150B3B",
      900: "#080418",
      950: "#04020C",
    }),
  },
  // --- derived ramps for the five new themes --------------------------------
  steel: {
    $description: "Ink-blue accent for the `slate` editorial theme.",
    steps: derive({ hue: 248, chroma: 0.085 }),
  },
  ink: {
    $description: "Near-achromatic ramp for `brutalist`; deliberately harsh.",
    steps: derive({ hue: 270, chroma: 0.008 }),
  },
  electric: {
    $description: "High-voltage yellow accent for `brutalist`.",
    steps: derive({ hue: 102, chroma: 0.185 }),
  },
  carbon: {
    $description: "Black-green neutral for the `terminal` theme.",
    steps: derive({ hue: 158, chroma: 0.032 }),
  },
  phosphor: {
    $description: "CRT phosphor green accent for `terminal`.",
    steps: derive({ hue: 146, chroma: 0.19 }),
  },
  stone: {
    $description: "Warm neutral for the `solar` theme.",
    steps: derive({ hue: 68, chroma: 0.022 }),
  },
  amber: {
    $description: "Low-sun amber accent for `solar`.",
    steps: derive({ hue: 62, chroma: 0.17, hueShift: 26 }),
  },
  azure: {
    $description: "Cold translucent blue accent for `glass`.",
    steps: derive({ hue: 232, chroma: 0.145 }),
  },
  basalt: {
    $description:
      "Warm near-achromatic neutral for `meridian`. Picked by hand rather than derived: the shared lightness curve bottoms out at 0.22, and this theme's page is darker than that.",
    steps: adopt({
      50: "#FAFAF9",
      100: "#F0F0EF",
      200: "#DCDCDA",
      300: "#BFBFBD",
      400: "#9D9D9C",
      500: "#7C7C7B",
      600: "#60605F",
      700: "#454544",
      800: "#2E2E2D",
      900: "#1C1C1B",
      950: "#0F0F0E",
    }),
  },
  lagoon: {
    $description: "`meridian`'s green. 500 is the reference colour.",
    steps: anchored("#1EA078"),
  },
  marine: {
    $description: "`meridian`'s blue. 500 is the reference colour.",
    steps: anchored("#3E73C1"),
  },
  linen: {
    $description:
      "Warm cream-to-umber neutral for `linen`. Picked by hand: the light end is paper and plaster, not grey.",
    steps: adopt({
      50: "#FAF7F2",
      100: "#F1EBE2",
      200: "#E7DED2",
      300: "#D8CCBC",
      400: "#B9AD9F",
      500: "#948A7F",
      600: "#6F675F",
      700: "#534D47",
      800: "#38342F",
      900: "#24211E",
      950: "#161412",
    }),
  },
  navy: {
    $description:
      "`linen`'s ink. 700 is the reference colour for headlines and buttons.",
    steps: adopt({
      50: "#EEF0F5",
      100: "#DADFE9",
      200: "#B6BFD1",
      300: "#8E9AB4",
      400: "#677391",
      500: "#4A5675",
      600: "#38435F",
      700: "#27324A",
      800: "#1E2739",
      900: "#171E2D",
      950: "#101521",
    }),
  },
  taupe: {
    $description:
      "`linen`'s accent. 400 is the reference colour; text takes the deeper steps.",
    steps: adopt({
      50: "#F8F4F1",
      100: "#EFE8E2",
      200: "#DFD3CA",
      300: "#CBBBAF",
      400: "#B5A397",
      500: "#998678",
      600: "#7D6A5C",
      700: "#655549",
      800: "#4A3E35",
      900: "#302822",
      950: "#1C1714",
    }),
  },
};

/**
 * Translucent primitives. Opaque ramps cannot express a surface you can see
 * through, which the `glass` theme is entirely built on, so alpha is a first-
 * class part of the primitive layer rather than something semantics invent.
 */
const ALPHAS = [4, 8, 12, 16, 24, 32, 48, 64, 80];
const alpha = {};
for (const a of ALPHAS) {
  alpha[`white-${a}`] = { $value: oklchValue([1, 0, 0], a / 100) };
  alpha[`black-${a}`] = { $value: oklchValue([0, 0, 0], a / 100) };
}

const color = {
  $type: "color",
  white: { $value: srgbValue([1, 1, 1], { hex: "#ffffff" }) },
  black: { $value: srgbValue([0, 0, 0], { hex: "#000000" }) },
  transparent: { $value: srgbValue([0, 0, 0], { alpha: 0 }) },
  alpha: {
    $description: "Neutral translucency steps, as percentages.",
    ...alpha,
  },
};

for (const [name, { $description, steps }] of Object.entries(RAMPS)) {
  color[name] = { $description };
  for (const [step, oklch] of steps) {
    color[name][step] = {
      $value: oklchValue([oklch.l, oklch.c, oklch.h]),
      $description: formatHex(css(oklch)) ?? undefined,
    };
  }
}

/** One colour per line, which is how the committed file reads. */
const inline = (block) =>
  block.replace(/\s+/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]");

writeFileSync(
  new URL("../primitives/color.json", import.meta.url),
  JSON.stringify({ prim: { color } }, null, 2).replace(
    /"\$value": (\{[^{}]*\})/g,
    (_, block) => `"$value": ${inline(block)}`
  ) + "\n"
);
console.log("wrote tokens/primitives/color.json");
