#!/usr/bin/env node
/**
 * Gate: every route states what it is, and no image lies about its contents.
 *
 * Each of these checks exists because the thing it checks for had actually
 * gone wrong and nothing could see it:
 *
 *   1. `/works` shipped `title: "Projects"` next to
 *      `openGraph.title: "Adam Lobler | Works"`, and `/lab` and `/playground`
 *      set a description with no OG object at all — so the two pages with the
 *      best copy on the site shared the generic card. Next templates
 *      `<title>` and does not template OG, which is exactly the kind of rule
 *      that is obvious once and forgotten after. Routing every page through
 *      `pageMetadata` makes it structural instead.
 *   2. The sitemap was a committed artifact. A route could be added, or a
 *      case study written, and nothing would put it in there.
 *   3. Thirty-three images carried alt text like `desktop_image`,
 *      `bmw_dark mode` and `airtime_survey_summary` — filenames, repeated
 *      across cards and case studies. Valid HTML, passes every linter.
 *   4. `/viddl` shipped four `<h1>`s, because the MDX body opened sections
 *      with `#` and the page template already had one.
 *
 *   node scripts/check-seo.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (file) => readFileSync(join(root, file), "utf8");
const problems = [];
const fail = (file, message) => problems.push(`${file}: ${message}`);

function* walk(dir, test) {
  for (const entry of readdirSync(join(root, dir))) {
    const path = join(dir, entry);
    if (statSync(join(root, path)).isDirectory()) yield* walk(path, test);
    else if (test(entry)) yield path;
  }
}

/* -- 1. Every page's metadata comes from `pageMetadata` ------------------- */

/**
 * `not-found` is the exception, and the only one: it is the single route that
 * must *not* be canonical or carry a card, because it is `noindex`.
 */
const METADATA_EXEMPT = new Set(["app/not-found.tsx"]);

const pages = [...walk("app", (name) => name === "page.tsx")];
if (pages.length === 0) fail("app", "found no page.tsx files to check at all");

for (const page of pages) {
  const source = read(page);
  if (!/export (const metadata|async function generateMetadata)/.test(source)) {
    fail(page, "exports no `metadata` or `generateMetadata`");
    continue;
  }
  if (!source.includes("pageMetadata")) {
    fail(
      page,
      "builds its metadata by hand — use `pageMetadata` from lib/site so it " +
        "gets a canonical, an OG card and a Twitter card"
    );
  }
}

for (const page of METADATA_EXEMPT) {
  const source = read(page);
  if (!/robots:\s*\{[^}]*index:\s*false/.test(source)) {
    fail(
      page,
      "is exempt from `pageMetadata` but does not set `robots.index: false`"
    );
  }
}

/* -- 2. The sitemap covers every route ------------------------------------ */

const sitemap = read("app/sitemap.ts");

/** A `page.tsx` path -> its URL path, dropping `(route groups)`. */
const routeOf = (page) =>
  "/" +
  page
    .replace(/^app\//, "")
    .replace(/\/?page\.tsx$/, "")
    .split("/")
    .filter((part) => part && !part.startsWith("("))
    .join("/");

for (const page of pages) {
  const route = routeOf(page);
  /** `[slug]` is covered by the content loop below, not by the static list. */
  if (route.includes("[")) continue;
  const quoted = `"${route}"`;
  if (!sitemap.includes(quoted)) {
    fail("app/sitemap.ts", `is missing the route ${route} (from ${page})`);
  }
}

if (!sitemap.includes("getCaseStudySlugs")) {
  fail(
    "app/sitemap.ts",
    "no longer reads the case studies from lib/content — a new case study " +
      "would not be listed"
  );
}

/** Deleting these three is what lets the route handlers be reached at all. */
for (const shadow of [
  "public/robots.txt",
  "public/sitemap.xml",
  "public/sitemap-0.xml",
]) {
  try {
    statSync(join(root, shadow));
    fail(shadow, "shadows the app/ route handler of the same path — delete it");
  } catch {
    /* absent, which is the point */
  }
}

/* -- 3. No alt text that is really a filename ----------------------------- */

/**
 * `Gallery` is the one allowed `alt=""`: each thumbnail sits inside a
 * `<button>` whose `aria-label` already names it ("Open image 2 of 9 full
 * size"), so a described alt would announce the same picture twice.
 */
const EMPTY_ALT_ALLOWED = new Set(["components/Gallery.tsx"]);

/** `desktop_image`, `bmw_dark mode`, `userflow`, `hero.png`. */
const FILENAME_ALT = /^[\w-]+(\.(png|jpe?g|webp|svg|gif|avif))?$/i;

const sources = [
  ...walk("app", (name) => /\.(tsx|mdx)$/.test(name)),
  ...walk("components", (name) => /\.(tsx|mdx)$/.test(name)),
  ...walk("content", (name) => /\.mdx$/.test(name)),
];

/**
 * Comments are stripped first. Both of the fixes in this change left a note
 * behind quoting the alt text it replaced — `alt="desktop_image"` written out
 * in prose — and a gate that reads its own changelog as a violation is a gate
 * people turn off.
 */
const stripComments = (source) =>
  source
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

for (const file of sources) {
  const source = stripComments(read(file));
  for (const match of source.matchAll(/\balt="([^"]*)"/g)) {
    const alt = match[1];
    if (alt === "") {
      if (!EMPTY_ALT_ALLOWED.has(file)) {
        fail(
          file,
          'has alt="" — describe the image, or add the file to EMPTY_ALT_ALLOWED with a reason'
        );
      }
      continue;
    }
    if (FILENAME_ALT.test(alt) && !alt.includes(" ")) {
      fail(file, `alt="${alt}" is a filename, not a description`);
    }
  }
}

/* -- 4. One <h1> per page ------------------------------------------------- */

for (const page of pages) {
  const count = (stripComments(read(page)).match(/<h1[\s>]/g) ?? []).length;
  if (count > 1) fail(page, `renders ${count} <h1> elements; a page has one`);
}

/**
 * A case study's own `<h1>` is `frontmatter.title`, rendered by the route
 * template, so an `# ` in the body is a second one.
 */
for (const file of walk("content", (name) => name.endsWith(".mdx"))) {
  const body = read(file)
    .split(/\n---\n/)
    .slice(1)
    .join("\n---\n");
  const headings = (body.match(/^# .*/gm) ?? []).length;
  if (headings > 0) {
    fail(
      file,
      `opens ${headings} section(s) with "# ", which duplicates the h1 the ` +
        `route renders from frontmatter.title — start at "## "`
    );
  }
}

/* ------------------------------------------------------------------------ */

if (problems.length > 0) {
  console.error(`check-seo: ${problems.length} problem(s)\n`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("");
  process.exit(1);
}

console.log(
  `check-seo: ${pages.length} routes, ${sources.length} source files — ok`
);
