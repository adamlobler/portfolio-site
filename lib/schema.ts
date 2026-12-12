import {
  AUTHOR,
  DEFAULT_OG_IMAGE,
  EMAIL,
  JOB_TITLE,
  PORTRAIT,
  PROFILE_URLS,
  SITE_NAME,
  SITE_URL,
  absolute,
} from "./site";
import type { CaseStudyFrontmatter } from "./content";

/**
 * The structured data, built here rather than inlined in JSX.
 *
 * The site had none at all, which for a named person with four public
 * profiles and four long case studies is the largest single thing left on the
 * table: nothing told a crawler that "Adam Lobler" is a person, that the
 * Figma / LinkedIn / Upwork profiles are the same person, or that `/airtime`
 * is a piece of work by that person rather than a page that mentions a
 * product.
 *
 * Everything references one `Person` by `@id` instead of restating it, so the
 * name and the profile list exist once in the graph as well as once in the
 * repo.
 */

const PERSON_ID = `${SITE_URL}/#person`;
const WEBSITE_ID = `${SITE_URL}/#website`;

export function personSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": PERSON_ID,
    name: AUTHOR,
    url: SITE_URL,
    email: EMAIL,
    jobTitle: JOB_TITLE,
    image: absolute(PORTRAIT),
    description:
      "Product designer specialising in design systems and design-token architecture.",
    /** The profiles, from the same list the footer chips are built from. */
    sameAs: PROFILE_URLS,
    knowsAbout: [
      "Design systems",
      "Design tokens",
      "Product design",
      "UI design",
      "Design system theming",
    ],
  };
}

export function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    inLanguage: "en",
    publisher: { "@id": PERSON_ID },
  };
}

/**
 * `CreativeWork` rather than `Article`: these are portfolio case studies, not
 * journalism, and `Article` would invite Google to look for a publisher logo
 * and a news-shaped byline that do not apply.
 */
export function caseStudySchema(slug: string, front: CaseStudyFrontmatter) {
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "@id": `${SITE_URL}/${slug}#work`,
    url: absolute(`/${slug}`),
    name: front.title,
    headline: front.title,
    description: front.description,
    image: absolute(front.ogimage ?? DEFAULT_OG_IMAGE),
    author: { "@id": PERSON_ID },
    creator: { "@id": PERSON_ID },
    isPartOf: { "@id": WEBSITE_ID },
    inLanguage: "en",
    datePublished: front.datePublished,
    ...(front.dateModified ? { dateModified: front.dateModified } : {}),
    keywords: front.tags.join(", "),
    ...(front.client ? { about: front.client } : {}),
    ...(front.role ? { creditText: front.role } : {}),
  };
}

export function breadcrumbSchema(trail: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: step.name,
      item: absolute(step.path),
    })),
  };
}

/** `/works` — the list page, with its items named so the crawler sees four. */
export function collectionSchema(
  items: { slug: string; title: string; description: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE_URL}/works#collection`,
    url: absolute("/works"),
    name: "Projects",
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": PERSON_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absolute(`/${item.slug}`),
        name: item.title,
      })),
    },
  };
}
