import type { MetadataRoute } from "next";

import { getCaseStudySlugs, readCaseStudy } from "../lib/content";
import { SITE_URL, absolute } from "../lib/site";

/**
 * The sitemap, generated at build time from the content.
 *
 * What this replaces: `next-sitemap` as a `postbuild` step writing
 * `public/sitemap.xml` + `public/sitemap-0.xml` + `public/robots.txt`, all
 * three of which were committed. So what shipped was whatever was last
 * generated on somebody's laptop — the deployed copy was eight months stale
 * and still advertised the `/works/<slug>` duplicates of every case study,
 * long after that route was deleted. Nothing in CI could notice: the files
 * were inputs, not outputs.
 *
 * Note the deliberate omissions. `changefreq` and `priority` are gone; Google
 * has said for years that it ignores both, and the old config emitted
 * `daily`/`0.7` on every URL including the four case studies that change once
 * a year. And the static pages carry no `lastModified` at all, rather than the
 * build timestamp the old sitemap used — a date that moved on every deploy
 * whether or not the page had changed is worse than no date, because it is a
 * claim a crawler can learn to distrust.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slugs = await getCaseStudySlugs();

  const caseStudies = await Promise.all(
    slugs.map(async (slug) => {
      const { frontmatter } = await readCaseStudy(slug);
      return {
        url: absolute(`/${slug}`),
        /** Authored in the frontmatter, so it means what it says. */
        lastModified: frontmatter.dateModified ?? frontmatter.datePublished,
      };
    })
  );

  /**
   * Hand-written, and gated: `scripts/check-seo.mjs` fails the build if a
   * route exists in `app/` and is missing here, which is the one failure mode
   * a generated-from-the-filesystem list would not have had.
   *
   * Every route the app serves is named here even when it is not submitted —
   * that is what keeps the gate meaningful. Leaving one out of this list and
   * out of the sitemap would look identical to forgetting it.
   */
  const ROUTES = ["/", "/works", "/playground", "/lab", "/contact"];

  /**
   * Named above, deliberately not submitted.
   *
   * `/lab` is a bench, not a destination: it exists to pick the homepage
   * hero's treatment-per-theme pairing, and the page that reads it is
   * `/playground`. Submitting a page that nothing on the site links to asks a
   * crawler to treat an orphan as a part of the site, and the crawl budget is
   * better spent on the four pages that are.
   *
   * It stays indexable on purpose — the copy is good and a direct visit
   * should still work. This only stops the sitemap from advertising it.
   */
  const UNLISTED = ["/lab"];

  const pages = ROUTES.filter((path) => !UNLISTED.includes(path)).map(
    (path) => ({ url: path === "/" ? SITE_URL : absolute(path) })
  );

  return [...pages, ...caseStudies];
}
