# adamlobler.com

Adam Lobler's portfolio: product design case studies, with a focus on design
systems. The site is also a working example of that work. It runs on a
multi-dimensional design token system, so it can take on a different brand
without rebuilding.

See it at [adamlobler.com](https://adamlobler.com).

## What's on the site

- **Home** — an introduction and selected projects.
- **[Projects](https://adamlobler.com/works)** — the case studies.
- **[Theming](https://adamlobler.com/theming)** — the system behind the site:
  every component, the foundations, the token graph, and an inspector that
  shows each token's computed value next to its reference chain.
- **[Hero lab](https://adamlobler.com/lab)** — the canvas hero animations,
  side by side in every theme.
- **[Contact](https://adamlobler.com/contact)**

The theme button in the navbar restyles whichever page you are on.

## How it was built

**Next.js 15 (App Router) · React 19 · Tailwind CSS v4 (CSS-first) ·
Style Dictionary 4 · TypeScript**

### Tokens in three layers

```
tokens/**/*.json          authored, DTCG ($value / $type)
        │
        │  yarn tokens  ──  gate 1: layer rules      (tokens/lib/validate.mjs)
        │               ──  gate 2: WCAG + APCA      (tokens/lib/contrast.mjs)
        ▼
styles/tokens/*.css       generated CSS custom properties
tokens/generated/*        typed vocabulary, reference graph, resolved values,
                          Tokens Studio sets, Swift structs
        │
        ▼
styles/recipes.css        .btn / .card / .tag / .site-nav — all var(--cmp-*)
components/ui/*.tsx       cva() variant tables: props → class names
```

Three layers, and a rule between each pair:

| Layer         | Prefix  | May hold            | May reference   |
| ------------- | ------- | ------------------- | --------------- |
| **Primitive** | `prim-` | literal values only | nothing         |
| **Semantic**  | `sem-`  | references only     | primitives only |
| **Component** | `cmp-`  | references only     | semantic only   |

So `--cmp-button-primary-bg` → `--sem-action-primary` → `--prim-color-violet-500`.
Exactly three hops, always: a semantic name that aliased another semantic would
look live on the web and be a snapshot on every other target — and a snapshot
on the web too, inside any nested `[data-theme]` scope, where a custom property
arrives with its `var()`s already substituted against the outer theme. A facet
that has to follow an axis is stated _on_ that axis instead.
A component token that reached straight for a primitive would bake in one
theme's answer; the build fails rather than letting that happen.

#### The four axes

Eight themes × two appearances × three densities × two contrast levels = **96
combinations**, served as ~40 blocks of static CSS, with no runtime style
engine and no per-request rendering. Every route is statically generated.

| Axis         | Attribute         | Values                                               | Varies                                                                     |
| ------------ | ----------------- | ---------------------------------------------------- | -------------------------------------------------------------------------- |
| `theme`      | `data-theme`      | violet slate brutalist terminal solar glass meridian | palette **and** expression: radius, shadow language, type family, tracking |
| `appearance` | `data-appearance` | light dark                                           | colour only — so all eight themes get both for free                        |
| `density`    | `data-density`    | compact comfortable spacious                         | spacing and control sizing. Touches no colour                              |
| `contrast`   | `data-contrast`   | normal high                                          | colour deltas layered over `normal` by specificity                         |

They are independent because each axis partitions a _different_ set of
semantic tokens (`tokens/lib/axes.mjs` declares which), and because axis
coordinates are **stripped from the token name**: every one of the 28 colour
blocks emits the same `--sem-surface-base`. That is the whole trick — 84
combinations cost 28 short blocks plus a few small ones, not a cartesian
product, and a component token points at one name and follows all four axes
forever.

#### How a theme reaches the page

`<html>` carries the four `data-*` attributes and **is** the store. A blocking
inline script in `<head>` (`components/theme/ThemeScript.tsx`, a few hundred
bytes, generated from the same manifest) reads the preference cookie and sets
them before first paint; CSS reads the attributes directly; `lib/theme/store.ts`
subscribes to them with `useSyncExternalStore` and a `MutationObserver`.

No provider, no context, no `mounted` gate, no flash — and no `cookies()` call
on the server, which is what keeps every route static. With JavaScript off the
page still renders fully themed, from the `:root` defaults the build emits.

### Components

Tailwind utilities are token-named (`bg-surface-raised`, `text-content-muted`,
`px-gutter`, `max-w-page`), because the `@theme inline` block is generated from
the semantic layer — the token name _is_ the class name, and there is no
mapping to keep in sync.

Only three components have a real variant matrix, so only three use
`class-variance-authority`: `Button`, `Card`, `Tag` in `components/ui/`. Their
`cva()` tables hold **class names, never declarations** — appearance lives in
`styles/recipes.css` and resolves through `--cmp-*`. A new theme restyles every
component without a line of TypeScript changing.

Headless behaviour is one file, `lib/a11y/dialog.ts`: focus containment,
reference-counted scroll locking, Escape, and focus restoration, used by the
mobile nav sheet. (The gallery lightbox gets the same four from
`yet-another-react-lightbox` and is left alone.) That is the whole case for not
adding a headless component library.

Scroll reveals are CSS, not a library: `.reveal` uses `animation-timeline:
view()` behind an `@supports` guard, so the content ships visible in the HTML
and animates only where the browser can do it without JavaScript.

### Enforcement

Nothing above is a convention anyone has to remember:

- **Layer rules** — `yarn tokens` fails on a primitive holding a reference, a
  semantic holding a literal or aliasing another semantic, a component reaching
  past the semantic layer, or any token referencing an axis-scoped name.
- **Completeness** — every theme must define the full semantic colour contract
  in both appearances; every density must define the full dimension set; a
  high-contrast block may only override names that exist in the baseline.
- **Contrast** — every text/background pair in all 28 colour worlds is scored
  for WCAG AA, and advisory-scored with APCA. A failing pair fails the build.
  `--strict-apca` promotes the advisories.
- **Platform agreement** — `scripts/check-platforms.mjs` resolves the same
  tokens out of `values.json`, out of the Tokens Studio export and out of the
  generated Swift, each through that artifact's own reference mechanism, and
  fails if the three disagree. It imports nothing from `tokens/lib/`: an
  emitter agreeing with its own checker proves nothing. "Platform-agnostic" is
  a gate here, not a sentence in a README.
- **Type ramp roles** — `scripts/check-ramp-roles.mjs` re-reads `values.json`
  and checks the two things the ramp's shape depends on: that no semantic
  resolves through another semantic, and that each theme's `text.<step>.weight`
  is that theme's own `weight.<role>`. Weight, tracking and family are stated
  per theme, so the role a step takes (`h2` sets in display weight) is no longer
  written down anywhere in the JSON — it is enforced here instead. It also fails
  if a facet becomes the same in all eight themes, which is what a ramp quietly
  hoisted back out of the theme axis looks like.
- **Sync** — CI regenerates the token output and fails if the committed CSS is
  not what the JSON emits, so the generated files can stay in the repo (they
  are committed on purpose: a theme change should be reviewable as a diff).
- **Image qualities** — `scripts/check-image-qualities.mjs` gates every
  `quality` prop in `app/`, `components/` and `content/` against
  `images.qualities` in next.config.js. Next validates that at _runtime_, so an
  undeclared value is invisible to the build and breaks the page when a visitor
  opens it.

`.github/workflows/ci.yml` runs the gates, Prettier, ESLint, `tsc --noEmit` and
the production build on every push and pull request.

## Working on it

### Commands

```bash
yarn dev            # Next dev server
yarn tokens         # build the token CSS + TS from JSON (runs on prebuild)
yarn tokens:check   # run both gates, write nothing
yarn verify         # every gate, plus format, lint and types
yarn build          # tokens, then next build
```

Node 22 (`.nvmrc`) — Tailwind v4's oxide binary needs ≥ 20.

### Adding a seventh theme

1. `tokens/semantic/color/<name>.json` — the colour contract, light and dark,
   plus any high-contrast deltas.
2. `tokens/semantic/expression/<name>.json` — radius, stroke, shadow, the
   `font` / `weight` / `tracking` vocabulary, and the 13 ramp steps that read
   through it (weight, tracking and family per step, each a primitive).
3. Add `"<name>"` to `AXES.theme.values` in `tokens/lib/axes.mjs`.
4. `yarn tokens`.

That is the complete list. No component, stylesheet, switcher or type
definition is touched: the CSS selectors, the Tailwind `@theme` block, the
TypeScript union, the bootstrap script and the theming page controls are all
emitted from that manifest. If step 1 misses a token the default theme defines,
the build names it and fails — a theme cannot half-exist.

### Layout

```
app/                 App Router. (site) has the full chrome, (bare) is /contact
components/ui/       Button, Card, Tag — the cva layer
components/playground/  axis controls, component gallery, token inspector
lib/theme/           axis manifest, the DOM-as-store hook, the token graph
lib/a11y/            the one headless primitive
styles/recipes.css   component recipes, every value a var(--cmp-*)
styles/tokens/       GENERATED
tokens/              authored JSON, the build, the validators, the emitters
```
