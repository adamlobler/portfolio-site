/**
 * The site's default social card, painted from the token set.
 *
 * The card this replaced was a 3D render with a slogan on it: a fixed violet
 * palette that appears nowhere in the token set, representing — among other
 * pages — `/theming` and `/lab`, the two pages that exist to show the token
 * set. A card that cannot be told apart from stock art is a poor advertisement
 * for a site whose argument is that nothing on it is hand-picked.
 *
 * So the field is one instance per theme of the site's own `.band` recipe, one per
 * of them, in the order the axis declares them. A band states exactly two things
 * — `cmp.band.bg` and `cmp.band.bg-accent`, at a fixed 135deg — and that is
 * what the columns here state too, so each column is literally the footer of
 * this site under a different theme. Where a theme points both stops at the
 * same semantic the gradient rasterises flat, which is how `brutalist` and
 * `terminal` opt out of gradients; that happens here for the same reason it
 * happens on the page, with no special case to carry it.
 *
 * **The type sits on the bands, not on a panel over them.** An earlier draft
 * floated the name on a translucent plate, which is the one move that undoes
 * the whole idea: it covers the thing the card is about in order to be sure of
 * contrast. Instead the lockup is drawn once per column, each copy
 * clipped to that column and coloured with that column's own `cmp.band.fg` —
 * the colour its theme states for text on its band, and the one pair the
 * contrast gate scores in both directions. The headline changes colour at
 * every stripe boundary, mid-letter where a letter straddles one, and every
 * slice of it is legible by construction rather than by a box underneath.
 * Measured against *both* gradient stops the first six themes land between Lc 67 and
 * Lc 103, all above the Lc 60 the gate asks of body text and far above what a
 * display size needs.
 *
 * **Rendered by satori, which is not a browser.** Every element needs an
 * explicit `display`, there is no cascade, no custom properties and no
 * `oklch()` — which is why the values arrive through `figmaValues` rather than
 * from the stylesheet. See the note on that function.
 */

import type { ReactElement } from "react";

import { AXES } from "../theme/axes";
import { figmaValues } from "../theme/platforms";

export const OG_SIZE = { width: 1200, height: 630 } as const;

/** The band's angle is geometry, as it is in `recipes.css`. */
const BAND_ANGLE = "135deg";

/** Matches the page's own gutter rhythm; the lockup is anchored to it. */
const GUTTER = 72;

/**
 * One number, with a reason, instead of a pile of hand-picked sizes.
 *
 * The ramp is sized for a page read at 100%. A card is not: 1200px authored
 * here is about 360px in a Slack unfurl, so every step arrives at roughly a
 * third of the size it was drawn for — which is why the first attempt at this
 * card had a role line of five effective pixels. Rather than pick sizes that
 * "look right", the card takes ramp steps whole and multiplies them by the
 * ratio it is actually viewed at. The hierarchy stays the ramp's.
 */
const CARD_SCALE = OG_SIZE.width / 360;

/**
 * The headline is set below `h1 x CARD_SCALE`, and the margin is capitals.
 *
 * Set in caps, left-aligned, on one line, this is the widest the lockup ever
 * gets: Inter's capitals run wider than its lowercase, so the same string
 * needs about a tenth off the size to clear the same gutters. The number is
 * the fit, not a preference — and nothing here wraps, because a line that does
 * not fit is a layout to fix rather than something to discover in a feed.
 */
const NAME_SCALE = 0.62;

const BAND_TOKENS = ["cmp-band-bg", "cmp-band-bg-accent", "cmp-band-fg"];

const TYPE_TOKENS = [
  "sem-text-h1-size",
  "sem-text-h1-tracking",
  "sem-text-h1-leading",
  "sem-text-h1-weight",
  "sem-text-overline-size",
  "sem-text-overline-tracking",
  "sem-text-overline-weight",
];

/**
 * Tracking, in the pixels satori wants.
 *
 * The ramp authors tracking in `em` — Phase C normalised it to that — but
 * **Tokens Studio spells it as a percentage**, and this card reads the Tokens
 * Studio export. `-1%` and `-0.01em` are the same tracking; a reader that
 * takes `Number.parseFloat` and multiplies by the size turns the first into
 * -72px per letter, which satori renders as the string laid out backwards.
 * Worth stating plainly because the failure looks like a font bug rather than
 * an arithmetic one.
 */
const trackingPx = (tracking: string, sizePx: number) => {
  const amount = Number.parseFloat(tracking);
  if (!Number.isFinite(amount)) return 0;
  if (tracking.trim().endsWith("%")) return (amount / 100) * sizePx;
  if (tracking.trim().endsWith("em")) return amount * sizePx;
  return amount;
};

export function socialCard(): ReactElement {
  const themes = AXES.theme.values as readonly string[];

  const bands = themes.map((theme) => figmaValues(BAND_TOKENS, { theme }));
  const type = figmaValues(TYPE_TOKENS, {});

  const nameSize =
    Number.parseFloat(type["sem-text-h1-size"]) * CARD_SCALE * NAME_SCALE;
  const roleSize =
    Number.parseFloat(type["sem-text-overline-size"]) * CARD_SCALE;

  const columnWidth = OG_SIZE.width / themes.length;

  /** The lockup, drawn once. The clipped copies differ only in `colour`. */
  const lockup = (colour: string) => (
    <div
      style={{
        display: "flex",
        flexShrink: 0,
        width: OG_SIZE.width,
        height: OG_SIZE.height,
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
        padding: `0 ${GUTTER}px`,
      }}
    >
      <div
        style={{
          display: "flex",
          fontFamily: "Inter",
          fontWeight: Number.parseFloat(type["sem-text-overline-weight"]),
          fontSize: roleSize,
          letterSpacing: trackingPx(
            type["sem-text-overline-tracking"],
            roleSize
          ),
          color: colour,
          textTransform: "uppercase",
          whiteSpace: "nowrap",
          paddingBottom: roleSize * 0.9,
        }}
      >
        Product designer
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: "Inter",
          /* Only 400 and 600 are vendored (see the route), and Satori sends
             a 500 down to 400, which sets the name thinner than the site
             does. */
          fontWeight: Math.max(
            600,
            Number.parseFloat(type["sem-text-h1-weight"])
          ),
          fontSize: nameSize,
          lineHeight: Number.parseFloat(type["sem-text-h1-leading"]),
          letterSpacing: trackingPx(type["sem-text-h1-tracking"], nameSize),
          color: colour,
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        Adam Lobler
      </div>
    </div>
  );

  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: OG_SIZE.width,
        height: OG_SIZE.height,
      }}
    >
      {bands.map((band, index) => (
        <div
          key={themes[index]}
          style={{
            display: "flex",
            width: columnWidth,
            height: "100%",
            backgroundImage: `linear-gradient(${BAND_ANGLE}, ${band["cmp-band-bg"]} 0%, ${band["cmp-band-bg-accent"]} 100%)`,
          }}
        />
      ))}

      {/**
       * One clip box per column, each holding a whole copy of the lockup
       * shifted back into place, so the copies line up to the pixel and
       * read as one headline that changes colour where the bands do.
       */}
      {bands.map((band, index) => (
        <div
          key={`type-${themes[index]}`}
          style={{
            display: "flex",
            position: "absolute",
            top: 0,
            left: index * columnWidth,
            width: columnWidth,
            height: OG_SIZE.height,
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", marginLeft: -index * columnWidth }}>
            {lockup(band["cmp-band-fg"])}
          </div>
        </div>
      ))}
    </div>
  );
}
