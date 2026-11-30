/**
 * Structured token value → one platform's syntax.
 *
 * The primitives are authored as *data*: a colour is
 * `{ colorSpace, components, alpha? }`, a dimension is `{ value, unit }`, a
 * shadow is an array of layer objects. Nothing in `tokens/` contains CSS
 * source text, which is the whole point — a second emitter can read the same
 * values without parsing a stylesheet.
 *
 * This file is the CSS half of that bargain. Every other platform gets its own
 * serializers beside these, reading the same structures.
 *
 * Dispatch is on the *shape* of the value rather than on `$type`, because the
 * shapes are unambiguous and a group-level `$type` does not always survive
 * onto the leaf Style Dictionary hands back.
 */

/**
 * Families that the web resolves through a variable rather than by name.
 *
 * `--font-inter` is the self-hosted subset `next/font` emits in
 * `app/layout.tsx`. It is deliberately *not* in the token: loading a font is an
 * application concern, and a token that named a CSS variable would be a token
 * that only works inside this app. The alias is applied on output, here, where
 * the target is already known to be the web.
 */
const WEB_FONT_ALIAS = { Inter: "var(--font-inter)" };

/** Exactly as authored — these are decimals from JSON, so no rounding. */
const num = (n) => String(n);

/**
 * A length. Zero keeps its unit (`0px`), because that is how the scales read
 * as scales — `prim.space.0` beside `prim.space.1` — and CSS is happy either
 * way. Inside a shadow the convention flips; see `shadowLength`.
 */
export const cssDimension = ({ value, unit }) => `${num(value)}${unit}`;

/**
 * A colour.
 *
 * `alpha` is optional in DTCG and that optionality is load-bearing here: the
 * authored set distinguishes `oklch(0.22 0.008 270)` from
 * `oklch(0.22 0.008 270 / 1)`, which are the same colour written two ways, and
 * round-tripping has to preserve which one was written. Present → emitted.
 *
 * `hex` rides along for the two sRGB anchors so they keep reading as `#ffffff`
 * and `#000000` rather than as a components triplet nobody writes by hand.
 */
export function cssColor(value) {
  if (typeof value === "string") return value;
  const { colorSpace, components, alpha, hex } = value;

  if (colorSpace === "srgb") {
    if (alpha === 0 && components.every((c) => c === 0)) return "transparent";
    if (hex) return hex;
  }

  const parts = components.map(num).join(" ");
  return alpha === undefined
    ? `${colorSpace}(${parts})`
    : `${colorSpace}(${parts} / ${num(alpha)})`;
}

/**
 * `linear` is `cubic-bezier(0, 0, 1, 1)`, and CSS has a keyword for it. DTCG
 * has no keyword, so the token holds the honest four numbers and the keyword
 * is reassembled here.
 */
export function cssCubicBezier(points) {
  const [x1, y1, x2, y2] = points;
  if (x1 === 0 && y1 === 0 && x2 === 1 && y2 === 1) return "linear";
  return `cubic-bezier(${points.map(num).join(", ")})`;
}

/** Inside a shadow, a zero offset is bare `0` — the CSS idiom for them. */
const shadowLength = (d) => (d.value === 0 ? "0" : cssDimension(d));

/** No layers is no shadow. A theme that wants none says so with an empty set. */
export function cssShadow(layers) {
  if (!layers.length) return "none";
  return layers
    .map(({ inset, offsetX, offsetY, blur, spread, color }) =>
      [
        inset ? "inset" : null,
        shadowLength(offsetX),
        shadowLength(offsetY),
        shadowLength(blur),
        shadowLength(spread),
        cssColor(color),
      ]
        .filter(Boolean)
        .join(" ")
    )
    .join(", ");
}

/** Quote only what CSS requires quoting. */
export function cssFontFamily(families) {
  return families
    .map(
      (name) => WEB_FONT_ALIAS[name] ?? (/\s/.test(name) ? `'${name}'` : name)
    )
    .join(", ");
}

const isDimension = (v) =>
  v !== null &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  "value" in v &&
  "unit" in v;

/**
 * Any authored primitive value → the CSS that means it.
 *
 * `type` is a hint used only where two shapes collide: an empty array is an
 * empty shadow, and nothing else.
 */
export function toCss(value, type) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return num(value);

  if (Array.isArray(value)) {
    if (type === "shadow" || value.every((v) => v && typeof v === "object")) {
      return cssShadow(value);
    }
    if (type === "fontFamily" || value.every((v) => typeof v === "string")) {
      return cssFontFamily(value);
    }
    if (value.every((v) => typeof v === "number")) return cssCubicBezier(value);
    return String(value);
  }

  if ("colorSpace" in value) return cssColor(value);
  if (isDimension(value)) return cssDimension(value);

  return String(value);
}

// ---------------------------------------------------------------------------
// The other two platforms.
//
// Everything above this line is the web's half of the bargain. Below it are the
// two targets that make the bargain worth striking: a design tool that has
// never heard of OKLCH, and a language with no cascade and no `calc()`. They
// read the *same* authored structures — nothing here parses CSS, because there
// is no CSS to parse.
//
// Both are deliberately lossy in places, and every loss is named where it
// happens. A silent loss would be the thing that makes a portability claim a
// lie: the point is not that three platforms are identical, it is that one
// source can say the same thing in three vocabularies and the differences are
// stated rather than discovered.
// ---------------------------------------------------------------------------
import { clampChroma, converter, formatHex, formatHex8 } from "culori";

const toP3 = converter("p3");

/** Authored colour → a culori colour, whatever space it was authored in. */
function culoriColor({ colorSpace, components, alpha }) {
  const [a, b, c] = components;
  const base =
    colorSpace === "oklch"
      ? { mode: "oklch", l: a, c: b, h: c }
      : { mode: "rgb", r: a, g: b, b: c };
  return alpha === undefined ? base : { ...base, alpha };
}

/** Round for output, then drop the zeros the rounding added. */
const fixed = (n, places) => Number(n.toFixed(places));

// --- Figma (Tokens Studio) -------------------------------------------------

/**
 * A colour as Figma can hold it: sRGB hex.
 *
 * This is the biggest single loss in the set and the one most worth stating.
 * The palette is authored in OKLCH and some of it — the violet accent above
 * all — is outside sRGB. `clampChroma` takes chroma down until the colour fits
 * while holding lightness and hue, which is the right failure: a slightly less
 * saturated violet of the same lightness, rather than a channel-clipped one of
 * a different hue. Figma has no wider gamut to offer, so the clamp happens here
 * and not in the token.
 */
export function figmaColor(value) {
  if (typeof value === "string") return value;
  const color = culoriColor(value);
  const rgb = clampChroma(color, "rgb");
  const opaque = value.alpha === undefined || value.alpha === 1;
  return opaque ? formatHex(rgb) : formatHex8(rgb);
}

/**
 * A length.
 *
 * `em` becomes a percentage because that is the only relative unit Figma's
 * letter-spacing field has, and `em` is only used for tracking — the one place
 * the two agree. A future `em` anywhere else would arrive here as a percentage
 * of the wrong thing, which is why the conversion is unit-driven rather than
 * name-driven: it is wrong in exactly one way and that way is visible.
 */
export function figmaDimension({ value, unit }) {
  if (unit === "em") return `${fixed(value * 100, 4)}%`;
  return `${value}px`;
}

/** Inside a Tokens Studio shadow every length is a bare number of pixels. */
const figmaLength = ({ value }) => value;

export function figmaShadow(layers) {
  return layers.map(({ inset, offsetX, offsetY, blur, spread, color }) => ({
    type: inset ? "innerShadow" : "dropShadow",
    x: figmaLength(offsetX),
    y: figmaLength(offsetY),
    blur: figmaLength(blur),
    spread: figmaLength(spread),
    color: figmaColor(color),
  }));
}

/**
 * Figma applies one font, not a stack. The first name is the authored
 * intention and the rest of the stack is a browser's fallback chain, which has
 * no analogue in a design file — so the stack is truncated here rather than
 * joined into a string no Figma text style could resolve.
 */
export const figmaFontFamily = (families) => families[0];

/** Tokens Studio has no curve type; the four control points, space separated. */
export const figmaCubicBezier = (points) => points.map(num).join(" ");

/** Nor a duration type. The unit travels in the value so it cannot be lost. */
export const figmaDuration = ({ value, unit }) => `${value}${unit}`;

/** Authored value → the value a Tokens Studio token carries. */
export function toFigma(value, type) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return value;
  if (typeof value === "string") return value;

  if (Array.isArray(value)) {
    if (type === "shadow" || value.every((v) => v && typeof v === "object")) {
      return figmaShadow(value);
    }
    if (type === "fontFamily" || value.every((v) => typeof v === "string")) {
      return figmaFontFamily(value);
    }
    if (value.every((v) => typeof v === "number"))
      return figmaCubicBezier(value);
  }

  if ("colorSpace" in value) return figmaColor(value);
  if (isDimension(value)) {
    return type === "duration" ? figmaDuration(value) : figmaDimension(value);
  }
  return String(value);
}
