import type { Metadata } from "next";

import AxisPanel from "../../../components/playground/AxisPanel";
import ComponentGallery from "../../../components/playground/ComponentGallery";
import FoundationsGallery from "../../../components/playground/FoundationsGallery";
import PlatformMatrix from "../../../components/playground/PlatformMatrix";
import PlaygroundTabs from "../../../components/playground/PlaygroundTabs";
import TokenGraph from "../../../components/playground/TokenGraph";
import TokenInspector from "../../../components/playground/TokenInspector";
import { AXES, AXIS_NAMES } from "../../../lib/theme/axes";
import { NODES, TOKEN_NAMES } from "../../../lib/theme/graph";
import { platformExemplars } from "../../../lib/theme/platforms";
import { pageMetadata } from "../../../lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Theme playground",
  description:
    "A design-token system with four independent theme axes — theme, appearance, density and contrast — every token, and the reference chain behind each one, with the controls exposed.",
  path: "/playground",
});

/** Counted here rather than written down, so the prose cannot go stale. */
const combinations = AXIS_NAMES.reduce(
  (total, axis) => total * AXES[axis].values.length,
  1
);

const layerCounts = TOKEN_NAMES.reduce<Record<string, number>>((out, name) => {
  const layer = NODES[name].layer;
  out[layer] = (out[layer] ?? 0) + 1;
  return out;
}, {});

export default function PlaygroundPage() {
  return (
    <div className="flex w-full max-w-page flex-col gap-section px-gutter py-16 md:px-16">
      <header className="flex flex-col gap-stack-md">
        <p className="text-overline uppercase text-content-muted">
          Design system
        </p>
        <h1 className="text-h3 text-content-primary md:text-h2">
          Theme playground
        </h1>
        {/**
         * This used to claim brand-agnosticism, which was true and cheap to
         * say: swapping a palette is what every token system can do, and the
         * graph panel below already shows why it holds here.
         *
         * The stronger claim is now available and, more to the point, it is
         * checked. No token holds a line of CSS any more — values are
         * structured data — so the same source emits three dissimilar targets,
         * and `scripts/check-platforms.mjs` resolves tokens out of all three
         * artifacts independently and fails the build when they disagree. That
         * is the difference worth stating: contrast and the type scale were
         * already gated, and portability was the one claim on this page still
         * resting on prose.
         *
         * No count of the probes here on purpose. The number lives in that
         * script and would rot the first time a probe is added, which is
         * exactly the kind of sentence the counts above this one exist to
         * avoid.
         */}
        <p className="text-body1 max-w-prose text-content-secondary">
          The token structure is platform-agnostic, and that is gated rather
          than claimed: no token holds a line of CSS, so one source emits this
          stylesheet, a Tokens Studio library and a Swift package, and a build
          gate resolves the same tokens out of all three artifacts independently
          and fails CI if they disagree. Four axes — theme, appearance, density,
          contrast — vary independently, and what is wired up here today
          supports {combinations} themes. The Foundations tab shows one token
          resolved on all four targets at once.
        </p>
      </header>

      {/* The axes belong to all three panels, so they are not a fourth tab;
          and flipping one while watching a panel respond is the whole point
          of them, so they cannot be a block that scrolls away either. A
          floating trigger is neither: it is reachable from anywhere on the
          page and costs the panels no height at all. */}
      <AxisPanel />

      {/**
       * Each panel opens with its own paragraph rather than the header
       * carrying all three.
       *
       * The vocabulary someone would search — "design tokens", "DTCG",
       * "WCAG", "APCA" — has to be in prose somewhere, because the page
       * otherwise only has it in component labels. Spread across the panels
       * it lands beside the thing it describes: the layers next to the graph
       * of them, the contrast gate next to the colours it scores, the chain
       * rule next to the chains.
       */}
      <PlaygroundTabs
        components={
          <section className="flex flex-col gap-stack-lg pt-stack-lg">
            <h2 className="text-h5 text-content-primary">Components</h2>
            {/* One claim per paragraph, each under its own label: what the
                gallery is, the evidence that the tokens are doing the work,
                then what stops a theme shipping broken.

                The labels are `h3`, the same level the gallery's own sections
                use, because that is what they are — subsections of this
                panel. `text-subtitle1` rather than the `text-h6` those
                sections carry: one step down the ramp, so the outline stays
                honest and the intro still reads as the intro rather than as
                three sections competing with "Buttons" below it.

                `gap-stack-xs` binds each label to its paragraph and
                `gap-stack-md` separates the three, so they group by meaning
                rather than by distance. */}
            <div className="flex flex-col gap-stack-md">
              <div className="flex flex-col gap-stack-xs">
                <h3 className="text-subtitle1 text-content-primary">
                  Styled entirely from tokens
                </h3>
                <p className="text-body2 max-w-prose text-content-muted">
                  Every component the site has, under whatever the axes
                  currently say. None of them hold a style value of their own:
                  every colour, size, radius and shadow below is read from a
                  token, which is the whole reason the same markup can look like
                  a different product in each theme.
                </p>
              </div>

              <div className="flex flex-col gap-stack-xs">
                <h3 className="text-subtitle1 text-content-primary">
                  No runtime cost
                </h3>
                <p className="text-body2 max-w-prose text-content-muted">
                  None of these components know which theme they are in.
                  Flipping an axis does not re-render anything or pass anything
                  down — it swaps the CSS variables on the page, and the
                  components simply read whatever is there. That is where the
                  efficiency comes from: the theme cannot be living in the
                  components, so switching it costs no JavaScript and no
                  re-render at all.
                </p>
              </div>

              <div className="flex flex-col gap-stack-xs">
                <h3 className="text-subtitle1 text-content-primary">
                  Contrast gated at build
                </h3>
                <p className="text-body2 max-w-prose text-content-muted">
                  A build gate scores every text-on-surface pair for WCAG and
                  APCA contrast, so no combination of the axes can ship
                  illegible.
                </p>
              </div>
            </div>
            {/* The gallery's own sections sit `gap-section` apart, so the
                panel gap alone would glue "Buttons" to the intro above it.
                This is the break between the introduction and the specimens
                themselves. */}
            <div className="pt-stack-lg">
              <ComponentGallery />
            </div>
          </section>
        }
        foundations={
          <section className="flex flex-col gap-stack-lg pt-stack-lg">
            <h2 className="text-h5 text-content-primary">Foundations</h2>
            <p className="text-body2 max-w-prose text-content-muted">
              The layers the components are built out of, before any component
              exists: the surfaces they paint on and the text styles they set
              type in. Every value here is a semantic token, so each one is a
              decision the themes are free to answer differently.
            </p>
            <div className="flex flex-col gap-section pt-stack-lg">
              <FoundationsGallery />

              {/**
               * The same foundations, read back off the other three targets.
               *
               * This panel's other two sections are specimens — what a surface
               * looks like, what a type step looks like — and this one is the
               * same tokens seen from outside the browser, which is why it
               * belongs here rather than in a tab of its own: the claim is
               * about these foundations, not about a fourth kind of thing.
               *
               * `platformExemplars()` runs on the server and must keep doing
               * so. It reads the Tokens Studio export and the Swift source off
               * disk — ~330 KB between them — and hands down ~75 resolved
               * rows; importing it from the client component instead would put
               * both artifacts in the bundle and `node:fs` in the browser.
               */}
              <section
                className="flex flex-col gap-stack-md"
                aria-label="One token, four targets"
              >
                <h3 className="text-h6 text-content-primary">
                  One token, four targets
                </h3>
                <p className="text-body2 max-w-prose text-content-muted">
                  The same decision as the CSS custom property, the Tailwind
                  theme variable, the Tokens Studio entry and the Swift constant
                  — each read from the artifact that target is actually built
                  from, with its own reference chain intact. The CSS column is
                  read from the live cascade rather than from a build artifact,
                  so it can disagree with the others; the two places the targets
                  genuinely come apart are marked where they happen rather than
                  smoothed over.
                </p>
                <PlatformMatrix exemplars={platformExemplars()} />
              </section>
            </div>
          </section>
        }
        graph={
          <section className="flex flex-col gap-stack-lg pt-stack-lg">
            <h2 className="text-h5 text-content-primary">Token graph</h2>
            <p className="text-body2 max-w-prose text-content-muted">
              Tokens are authored as DTCG JSON in three layers — primitives hold
              the raw values, semantics name the decisions, components bind them
              to parts — and this is every reference between them at once:{" "}
              {layerCounts.component} component tokens resting on{" "}
              {layerCounts.semantic} semantic ones resting on{" "}
              {layerCounts.primitive} primitives. Grouped until you open a
              group, and drawn from the union of all {combinations} slices
              rather than the current one, because a semantic token points
              somewhere different per theme and all of those edges are real. The
              shape is the argument, and the reason a brand swap stays a change
              of values: the outer columns are axis-free, and every axis is
              carried by the middle one alone.
            </p>
            <TokenGraph />
          </section>
        }
        inspector={
          /* The offset a token handed down from the graph needs is no longer
             here: the strip is pinned, so `Tabs` sets `scroll-padding-top` on
             the document from the bar's measured height and every scroll on
             the page clears it, not just this one. */
          <section className="flex flex-col gap-stack-lg pt-stack-lg">
            <h2 className="text-h5 text-content-primary">Token inspector</h2>
            <p className="text-body2 max-w-prose text-content-muted">
              Every custom property the page has, with the value the browser
              computed under the current selection. Expand a row for its
              reference chain, with the axis slice each value came from. The
              build rejects a reference that skips a layer, so every chain here
              reads the same way: component → semantic → primitive.
            </p>
            <TokenInspector />
          </section>
        }
      />
    </div>
  );
}
