import type { Metadata } from "next";
import Link from "next/link";

import { pageMetadata } from "../../../lib/site";

import Socials from "../../../components/Socials";
import Button from "../../../components/ui/Button";

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description:
    "Get in touch with Adam Lobler, a product designer building design systems for companies from startups to enterprises, alongside SaaS interfaces and landing pages.",
  path: "/contact",
});
/**
 * The whole page is the band, which is why `.band` sits on `<main>` rather
 * than on an inner wrapper: the "designed and developed by" link lives outside
 * that wrapper, and on `surface.base` it would be `content.on-brand` on a page
 * surface — white on white in five of the six themes.
 *
 * The `<Fade>` that used to wrap everything is gone too. It serialises
 * `style="opacity:0"` into the SSR HTML, so it was fading in the entire
 * viewport, background included, after hydration.
 */
export default function ContactPage() {
  return (
    <main className="band flex min-h-screen flex-col items-center justify-center">
      <div className="band__inner">
        <div className="flex w-full flex-col justify-between gap-stack-xl xl:flex-row xl:items-center">
          <div className="flex flex-col items-start gap-stack-lg">
            {/**
             * The h1 was "Looking for help with design?" — word for word the
             * footer's `<h2>`, which is on every page of the site. A page
             * whose one h1 is a string shared with every other page is
             * telling a crawler nothing about itself.
             */}
            <h1 className="text-h2 md:text-h1">Work with a product designer</h1>
            <p className="text-subtitle1 md:text-h5">
              I design systems, SaaS interfaces and landing pages for startups
              and agencies. Send me an e-mail and let&apos;s discuss the
              details.
            </p>
            <Button
              variant="on-brand"
              href="mailto:contact@adamlobler.com"
              className="w-full max-w-xs md:w-auto"
            >
              Contact me!
            </Button>
          </div>

          <div className="flex w-fit flex-col gap-stack-lg xl:items-end">
            <p className="text-subtitle2 text-left uppercase">Get in touch!</p>
            <a
              href="mailto:contact@adamlobler.com"
              className="text-h6 text-left"
            >
              contact@adamlobler.com
            </a>
            <Socials />
          </div>
        </div>

        {/**
         * Was an `<a href="https://adamlobler.com" target="_blank">` — a
         * same-site link styled as an outbound one, on every page, pointing at
         * the absolute host rather than at `/`. A `next/link` to the homepage
         * is what it always meant.
         */}
        <Link
          className="flex items-center justify-center text-caption uppercase"
          href="/"
        >
          Designed and developed by Adam Lobler
        </Link>
      </div>
    </main>
  );
}
