/**
 * The site's default Open Graph card, generated at build time.
 *
 * **Why a route handler and not `opengraph-image.tsx`.** The file convention
 * would have been the idiomatic choice, and it is wrong here twice. File-based
 * metadata takes precedence over config-based metadata and applies to every
 * nested segment, so a file at `app/(site)/` would quietly override the four
 * case studies' own cards — `[slug]` is nested under it. And the URL it
 * produces is content-hashed, so `pageMetadata` could not name it, which would
 * mean the one place a card is chosen is no longer the one place a card is
 * chosen. `scripts/check-seo.mjs` exists to keep that true.
 *
 * `force-static` makes this a build-time render all the same: the asset is
 * prerendered during `next build`, exactly as the file convention's would be,
 * and `/og.png` is a stable URL `lib/site.ts` can point at. Nothing is
 * generated per request.
 *
 * The `.png` in the segment name is not decoration. Scrapers accept an
 * extensionless URL with the right content type, but some caches and more than
 * one preview renderer are happier with the extension, and it costs a
 * directory name. `public/` holds no `og.png`, so there is nothing to shadow
 * the route — the trap that silently swallowed `app/robots.ts` and
 * `app/sitemap.ts` until `public/robots.txt` and `public/sitemap.xml` were
 * deleted.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { ImageResponse } from "next/og";

import { OG_SIZE, socialCard } from "../../lib/og/card";

export const dynamic = "force-static";

/**
 * Satori needs real font bytes and reads TTF/OTF/WOFF — not WOFF2, which is
 * the only thing `next/font/google` ever produces. So Inter is vendored, in
 * `assets/` rather than `public/`: it is a build input, not an asset for
 * visitors, and the site already self-hosts a subset through `next/font` for
 * the pages themselves. (`public/Inter/` was deleted once before, for being
 * 3.5 MB that no stylesheet referenced. This is 0.8 MB that nothing serves.)
 *
 * Read at module scope, which runs once during the prerender.
 */
const font = (file: string) =>
  readFileSync(path.join(process.cwd(), "assets", "fonts", file));

export function GET() {
  return new ImageResponse(socialCard(), {
    ...OG_SIZE,
    fonts: [
      {
        name: "Inter",
        data: font("Inter-Regular.ttf"),
        weight: 400,
        style: "normal",
      },
      {
        name: "Inter",
        data: font("Inter-SemiBold.ttf"),
        weight: 600,
        style: "normal",
      },
    ],
  });
}
