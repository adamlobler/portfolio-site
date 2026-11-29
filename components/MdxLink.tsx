import type { AnchorHTMLAttributes } from "react";
import Link from "next/link";

/**
 * The `a` in the MDX components map.
 *
 * Markdown links in `content/*.mdx` compiled to a bare `<a href="https://…">`
 * — no `target`, no `rel` — so the three outbound links in the case studies
 * navigated the reader off the page mid-case-study and did it without
 * `noopener`. Handling it here rather than in the markdown means the four MDX
 * files stay plain markdown, and a fifth case study gets the same treatment
 * without anyone remembering to ask for it.
 *
 * Internal links go through `next/link` so a cross-link between case studies
 * is a client transition like every other link on the site.
 */
export default function MdxLink({
  href = "",
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const external = /^[a-z]+:/i.test(href);

  if (!external) {
    return (
      <Link href={href} {...rest}>
        {children}
      </Link>
    );
  }

  /** `mailto:`/`tel:` open a handler, not a tab, so they get neither prop. */
  const web = /^https?:/i.test(href);

  return (
    <a
      href={href}
      {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}
