import type { Metadata } from "next";
import Link from "next/link";

import AxisPanel from "../../../components/playground/AxisPanel";
import ComponentGallery from "../../../components/playground/ComponentGallery";
import PlaygroundTabs from "../../../components/playground/PlaygroundTabs";
import TokenGraph from "../../../components/playground/TokenGraph";
import TokenInspector from "../../../components/playground/TokenInspector";
import { AXES, AXIS_NAMES } from "../../../lib/theme/axes";
import { NODES, TOKEN_NAMES } from "../../../lib/theme/graph";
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
        <p className="text-body1 max-w-prose text-content-secondary">
          Four axes — theme, appearance, density, contrast — vary independently,
          so this site is {combinations} themes rather than a light and a dark
          one. Flip any of them below and every component follows, including the
          controls themselves: the axes are <code>data-*</code> attributes on{" "}
          <code>&lt;html&gt;</code> that CSS reads directly, so nothing
          re-renders on the server and nothing is stored in React.
        </p>
        {/**
         * A second paragraph, for two reasons. It states the vocabulary in
         * the words someone would actually search — "design tokens", "DTCG",
         * "WCAG", "APCA" — none of which the page used to contain in prose,
         * only in component labels. And it links `/lab`, which was in the
         * sitemap and linked from nowhere on the site: the nav is three
         * entries on purpose, so the link belongs here, next to the thing it
         * is about.
         */}
        <p className="text-body1 max-w-prose text-content-secondary">
          The design tokens underneath are authored as DTCG JSON in three layers
          — primitive, semantic, component — and the build refuses a reference
          that skips one. A second gate scores every text-on-surface pair for
          WCAG and APCA contrast, so a theme cannot ship illegible. The
          hero&apos;s own treatments are benched separately, in the{" "}
          <Link href="/lab">hero lab</Link>.
        </p>
      </header>

      {/* The axes belong to all three panels, so they are not a fourth tab;
          and flipping one while watching a panel respond is the whole point
          of them, so they cannot be a block that scrolls away either. A
          floating trigger is neither: it is reachable from anywhere on the
          page and costs the panels no height at all. */}
      <AxisPanel />

      <PlaygroundTabs
        components={<ComponentGallery />}
        graph={
          <section className="flex flex-col gap-stack-md">
            <h2 className="text-h5 text-content-primary">Token graph</h2>
            <p className="text-body2 max-w-prose text-content-muted">
              Every reference in the system at once — {layerCounts.component}{" "}
              component tokens resting on {layerCounts.semantic} semantic ones
              resting on {layerCounts.primitive} primitives. Grouped until you
              open a group, and drawn from the union of all {combinations}{" "}
              slices rather than the current one, because a semantic token
              points somewhere different per theme and all of those edges are
              real. The shape is the argument: the outer columns are axis-free
              and the middle one carries every axis.
            </p>
            <TokenGraph />
          </section>
        }
        inspector={
          /* The offset a token handed down from the graph needs is no longer
             here: the strip is pinned, so `Tabs` sets `scroll-padding-top` on
             the document from the bar's measured height and every scroll on
             the page clears it, not just this one. */
          <section className="flex flex-col gap-stack-md">
            <h2 className="text-h5 text-content-primary">Token inspector</h2>
            <p className="text-body2 max-w-prose text-content-muted">
              Every custom property the page has, with the value the browser
              computed under the current selection. Expand a row for its
              reference chain: component → semantic → primitive, with the axis
              slice each value came from.
            </p>
            <TokenInspector />
          </section>
        }
      />
    </div>
  );
}
