import type { MetadataRoute } from "next";

import { SITE_URL } from "../lib/site";

/**
 * Was `public/robots.txt`, written by `next-sitemap` and committed.
 *
 * Both of those files have to go for this one to be reached at all: anything
 * in `public/` is served at its own path and shadows an App Router route of
 * the same name, so `public/robots.txt` would win over this handler silently.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
