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
