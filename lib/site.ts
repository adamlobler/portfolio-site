import type { Metadata } from "next";

/**
 * Everything that names the site, the person, or the host — in one place.
 *
 * Before this file, each page hand-wrote its own `openGraph` object. That is
 * how `/works` came to send `title: "Projects"` and
 * `openGraph.title: "Adam Lobler | Works"` in the same response, and how
 * `/lab` and `/playground` — the two pages with the best technical copy on the
 * site — ended up sharing the generic site card, because they set a
 * `description` and no OG at all. Next does not template OG titles the way it
 * templates `<title>`, so an omitted OG object is not inherited-and-adjusted,
 * it is inherited whole.
 *
 * So metadata is built the way tokens are built: authored once, derived
 * everywhere, and gated (`scripts/check-seo.mjs`) so a page cannot go back to
 * hand-rolling half of it.
 */

/**
 * The apex, deliberately. `www.adamlobler.com` redirects here — note that the
 * production redirect used to run the other way, which meant every URL in the
 * sitemap was a 308 to the host that actually served the page.
 *
 * This is the only literal host in the repo. `metadataBase` reads it, so every
 * `canonical`, `og:url` and `og:image` below can be a path.
 */
export const SITE_URL = "https://adamlobler.com";
export const SITE_NAME = "Adam Lobler";
export const AUTHOR = "Adam Lobler";
export const JOB_TITLE = "Product designer";
export const EMAIL = "contact@adamlobler.com";

/** The portrait, which is also the `Person` schema's `image`. */
export const PORTRAIT = "/img/adam_lobler_cutout.webp";

/** Every OG image on the site is authored at this size. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/**
 * The default card, which is generated rather than drawn: `app/og.png/route.tsx`
 * renders it from the token set at build time, so the image a link preview
 * shows cannot drift from the system the linked page is about. The card it
 * replaced was a 3D render with a slogan, and it was what represented
 * `/playground` and `/lab` — the two pages whose subject is the token set.
 *
 * Case studies still override this with their own shot; they are the only
 * pages that do.
 */
export const DEFAULT_OG_IMAGE = "/og.png";

/**
 * The public profiles, in the order the footer shows them.
 *
 * This list used to live in `components/Socials.tsx`, which was the only thing
 * that needed it. The `sameAs` array in the `Person` schema needs the same
 * URLs, and two hand-kept copies of a list of profile links is exactly the
 * kind of thing that drifts silently — the schema would keep claiming a
 * profile months after the chip was removed. `icon` stays in the component:
 * `lib/` has no business importing `.svg`.
 */
export const PROFILES = [
  { key: "mail", label: "Email Adam Lobler", url: `mailto:${EMAIL}` },
  {
    key: "figma",
    label: "Adam Lobler on Figma",
    url: "https://www.figma.com/@lobleradam",
  },
  {
    key: "linkedin",
    label: "Adam Lobler on LinkedIn",
    url: "https://www.linkedin.com/in/adam-lobler/",
  },
  {
    key: "upwork",
    label: "Adam Lobler on Upwork",
    url: "https://www.upwork.com/freelancers/~01ea504e62d5ca4245?s=1044578476142100545",
  },
] as const;

export type ProfileKey = (typeof PROFILES)[number]["key"];

/** `mailto:` is not a profile. Only the real ones belong in `sameAs`. */
export const PROFILE_URLS = PROFILES.filter(
  (profile) => !profile.url.startsWith("mailto:")
).map((profile) => profile.url);

/** An absolute URL, for the places a schema or a validator needs one. */
export const absolute = (path: string) =>
  path.startsWith("http") ? path : `${SITE_URL}${path}`;

type PageMetadata = {
  /** Goes through the root layout's `"Adam Lobler | %s"` template. */
  title: string;
  description: string;
  /** Root-relative, no trailing slash. Becomes the canonical and `og:url`. */
  path: string;
  image?: string;
  type?: "website" | "article";
  /** Describes the card image, not the page. */
  imageAlt?: string;
};

/**
 * One page's full metadata: canonical, Open Graph and Twitter card.
 *
 * The canonical is the point. Nothing on this site had one, which leaves a
 * crawler to decide for itself whether `/airtime`, `/airtime/`,
 * `/airtime?ref=x` and the `www` host are one page or four.
 */
export function pageMetadata({
  title,
  description,
  path,
  image = DEFAULT_OG_IMAGE,
  type = "website",
  imageAlt,
}: PageMetadata): Metadata {
  const images = [
    {
      url: image,
      ...OG_IMAGE_SIZE,
      alt: imageAlt ?? `${title} — ${SITE_NAME}`,
    },
  ];

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      /**
       * Spelled out rather than left to the template: `title.template` applies
       * to `<title>` only, so an OG title that wants the brand has to say it.
       */
      title: `${SITE_NAME} | ${title}`,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "en_US",
      type,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: `${SITE_NAME} | ${title}`,
      description,
      images,
    },
  };
}
