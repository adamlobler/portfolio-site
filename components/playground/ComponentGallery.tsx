import Socials from "../Socials";
import RadioGroupSample from "./RadioGroupSample";
import TabsSample from "./TabsSample";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Tag from "../ui/Tag";

/**
 * Written out rather than interpolated, because Tailwind's scanner reads
 * source *text*: `text-${step}` generates nothing, and with
 * `source(none)` there is no safelist to fall back on. One literal per row.
 */
const TYPE_RAMP = [
  ["text-h1", "text-h1"],
  ["text-h2", "text-h2"],
  ["text-h3", "text-h3"],
  ["text-h4", "text-h4"],
  ["text-h5", "text-h5"],
  ["text-h6", "text-h6"],
  ["text-subtitle1", "text-subtitle1"],
  ["text-subtitle2", "text-subtitle2"],
  ["text-body1", "text-body1"],
  ["text-body2", "text-body2"],
  ["text-button", "text-button"],
  ["text-caption", "text-caption"],
  ["text-overline", "text-overline"],
] as const;

const SURFACES = [
  ["base", "bg-surface-base", "text-content-secondary"],
  ["raised", "bg-surface-raised", "text-content-secondary"],
  ["sunken", "bg-surface-sunken", "text-content-secondary"],
  ["overlay", "bg-surface-overlay", "text-content-secondary"],
  ["inverse", "bg-surface-inverse", "text-content-inverse"],
  ["brand", "bg-surface-brand", "text-content-on-brand"],
  ["brand-accent", "bg-surface-brand-accent", "text-content-on-brand"],
] as const;

/**
 * Every component the site has, on one page, under whatever the four axes
 * currently say.
 *
 * This is the actual test of the architecture, and it is a server component on
 * purpose: nothing here subscribes to the axes, reads an attribute or receives
 * a theme prop. It is static HTML whose appearance is decided entirely by
 * custom properties on `<html>`, which is the claim the whole token pipeline
 * is making.
 */
export default function ComponentGallery() {
  return (
    <div className="flex w-full flex-col gap-section">
      <section className="flex flex-col gap-stack-md" aria-label="Buttons">
        <h3 className="text-h6 text-content-primary">Buttons</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Two variants × three sizes from one <code>cva()</code> table of class
          names, with colour, padding, radius and shadow each coming off a
          different axis.
        </p>
        <div className="flex flex-wrap items-center gap-inline-sm">
          <Button>Primary lg</Button>
          <Button size="md">Primary md</Button>
          <Button size="sm">Primary sm</Button>
          <Button variant="secondary">Secondary lg</Button>
          <Button variant="secondary" size="md">
            Secondary md
          </Button>
          <Button variant="secondary" size="sm">
            Secondary sm
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Brand band">
        <h3 className="text-h6 text-content-primary">Brand band</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Two stops and one label — a theme that points both stops at the same
          semantic gets a flat band out of the same two lines of CSS.
        </p>
        <div className="band rounded-card">
          <div className="band__inner">
            <p className="text-subtitle1">Looking for help with design?</p>
            <div className="flex flex-wrap items-center gap-inline-sm">
              <Button variant="on-brand" size="md">
                On-brand button
              </Button>
              <Socials />
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Tags">
        <h3 className="text-h6 text-content-primary">Tags</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          The case-study chip, outline and solid, hard-edged in brutalist and
          pill-shaped in solar with nothing in the component changing.
        </p>
        <div className="flex flex-wrap items-center gap-inline-xs">
          <Tag>Design systems</Tag>
          <Tag>UX research</Tag>
          <Tag variant="solid">Tokens</Tag>
          <Tag variant="solid">Theming</Tag>
        </div>
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Radio group">
        <h3 className="text-h6 text-content-primary">Radio group</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          One choice from a short list, in three presentations — chips, tiles
          and a segment — and the component the axis controls at the top of this
          page and the navbar&rsquo;s theme panel are both built from.
        </p>
        <RadioGroupSample />
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Tabs">
        <h3 className="text-h6 text-content-primary">Tabs</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Selection is a fill, a bottom indicator and a ring, and each theme
          answers through <code>sem.selection.*</code> which of the three it
          uses — so flipping a theme changes the idiom, not the colour.
        </p>
        <TabsSample />
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Cards">
        <h3 className="text-h6 text-content-primary">Cards</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          One recipe and three tones, whose fill is a semantic surface — which
          is how glass turns every card translucent without the card knowing.
        </p>
        <div className="grid gap-inline-md md:grid-cols-3">
          <Card>
            <h4 className="text-subtitle1 text-content-primary">Raised</h4>
            <p className="text-body2 text-content-secondary">
              <code>--cmp-card-bg</code> is a semantic surface, which is how the
              glass theme turns every card translucent without this file
              knowing.
            </p>
          </Card>
          <Card interactive>
            <h4 className="text-subtitle1 text-content-primary">Interactive</h4>
            <p className="text-body2 text-content-secondary">
              Hover or focus me — the response is{" "}
              <code>--cmp-card-shadow-hover</code>.
            </p>
            <Button size="sm" variant="secondary">
              Action
            </Button>
          </Card>
          <Card tone="quiet">
            <h4 className="text-subtitle1 text-content-primary">Quiet</h4>
            <p className="text-body2 text-content-secondary">
              Same geometry, no fill. Replaces the old{" "}
              <code>bg-gray-50 dark:bg-gray-900</code>.
            </p>
          </Card>
        </div>
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Surfaces">
        <h3 className="text-h6 text-content-primary">Surfaces</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          The stack every component paints on, from base to the two brand stops,
          re-pointed per theme and per appearance.
        </p>
        <div className="grid gap-inline-xs sm:grid-cols-5">
          {SURFACES.map(([surface, background, foreground]) => (
            <div
              key={surface}
              className={`flex min-h-20 items-end rounded-card border border-border-subtle p-stack-sm ${background}`}
            >
              <code className={`text-caption ${foreground}`}>{surface}</code>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Type ramp">
        <h3 className="text-h6 text-content-primary">Type ramp</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          One utility per step, each carrying size, leading, weight and tracking
          — so slate renders this in a serif and terminal in mono with no class
          changing.
        </p>
        <div className="flex flex-col gap-stack-xs">
          {TYPE_RAMP.map(([label, className]) => (
            <div
              key={label}
              className="flex flex-wrap items-baseline gap-inline-sm"
            >
              <code className="w-24 shrink-0 text-caption text-content-muted">
                {label}
              </code>
              <span className={`${className} text-content-primary`}>
                Reshape digital products together
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
