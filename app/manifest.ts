import type { MetadataRoute } from "next";

import { JOB_TITLE, SITE_NAME } from "../lib/site";

/**
 * The web app manifest. There was none, and no icon beyond a 16px
 * `favicon.ico`.
 *
 * The two colours are literal hex, which is the one place on this site that
 * cannot follow the token pipeline: a manifest is read by the OS before any
 * CSS exists, so it cannot resolve a custom property, and it has no way to
 * express four axes. They are therefore a deliberate snapshot of the default
 * coordinate — theme `violet`, appearance `light`:
 *
 *   background_color  --sem-surface-base   -> --prim-color-white    #ffffff
 *   theme_color       --sem-accent-default -> --prim-color-violet-500
 *                                             oklch(0.489 0.2614 279.64)
 *
 * If either primitive moves, these move with it by hand. Nothing breaks if
 * they drift — the install splash is a little off-brand — which is exactly
 * why it is written down here.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — ${JOB_TITLE}`,
    short_name: SITE_NAME,
    description:
      "Portfolio of Adam Lobler, a product designer specialising in design systems.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#522ced",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
