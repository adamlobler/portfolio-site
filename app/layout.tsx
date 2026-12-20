import type { Metadata } from "next";
import {
  Geist,
  Geist_Mono,
  Inter,
  Newsreader,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import ThemeScript from "../components/theme/ThemeScript";
import JsonLd from "../components/seo/JsonLd";
import { personSchema, websiteSchema } from "../lib/schema";
import { AUTHOR, JOB_TITLE, SITE_NAME, SITE_URL } from "../lib/site";
import "../styles/globals.css";

/**
 * `public/Inter/` used to hold 3.5 MB of TTFs that no stylesheet ever
 * referenced — no `@font-face`, no `next/font`, no Google Fonts link — so the
 * family named first in every stack only rendered for visitors who happened
 * to have it installed. `next/font` self-hosts a subset at build time, emits
 * it from our own origin with no request to Google, and reserves metrics via
 * `adjustFontFallback` so swapping in costs no layout shift.
 *
 * The variable it exposes is consumed by `prim.font.family.sans`, so the font
 * enters through the token pipeline rather than past it.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-inter",
});

/** `linen`'s only face. Not preloaded, for the same reason Inter is not. */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-jakarta",
});

/**
 * The default theme's three faces, preloaded because a first visit is set in
 * them. Inter above is what the other themes' sans stacks name: its
 * `@font-face` rules ship to every page, but a browser only fetches the file
 * once something is set in it.
 */
const newsreader = Newsreader({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-newsreader",
});
const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
});
const geistMono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-mono",
});

const fontVariables = [inter, newsreader, geist, geistMono, jakarta]
  .map((font) => font.variable)
  .join(" ");

/**
 * The site-wide fallbacks only. Every route sets its own title, description,
 * canonical and cards through `pageMetadata` in `lib/site.ts`, so nothing here
 * is what a crawler actually reads on a real page — this is what `/404` and
 * any future route get before they say otherwise.
 *
 * `metadataBase` is what lets every page below pass a path rather than a URL.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | ${JOB_TITLE} & design systems specialist`,
    template: `${SITE_NAME} | %s`,
  },
  description:
    "Adam Lobler is a product designer specialising in design systems. Case studies in UX research tooling, last-mile logistics and automotive UI, plus a live design-token theming demo.",
  applicationName: SITE_NAME,
  authors: [{ name: AUTHOR, url: SITE_URL }],
  creator: AUTHOR,
  publisher: AUTHOR,
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    /**
     * `suppressHydrationWarning` is required and is scoped to exactly one
     * element: `ThemeScript` writes the four `data-*` attributes onto this
     * tag before React ever sees it, so the server HTML and the live DOM
     * differ here by design. Nothing below `<html>` is suppressed.
     */
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        {/**
         * One `Person` and one `WebSite` for the whole site, so every
         * `CreativeWork` below can reference them by `@id` rather than
         * restating the name and the four profile URLs per page.
         */}
        <JsonLd schema={personSchema()} />
        <JsonLd schema={websiteSchema()} />
        {children}
        {/* Both of these used to live inside `Layout`, which `/contact` bypassed. */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
