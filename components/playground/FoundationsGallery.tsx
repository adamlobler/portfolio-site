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
 * The layers underneath the components — the surfaces they paint on and the
 * text styles they set type in.
 *
 * Split from `ComponentGallery` because these are not components: nothing
 * here has variants, states or a keyboard contract, and a reader looking for
 * "what can I build with" should not have to scroll past a type specimen to
 * find the buttons. Same split every system that has both makes.
 *
 * A server component, for the same reason the component gallery is one:
 * nothing here subscribes to an axis or receives a theme prop, so the whole
 * panel is static HTML that the custom properties repaint.
 */
export default function FoundationsGallery() {
  return (
    <div className="flex w-full flex-col gap-section">
      <section className="flex flex-col gap-stack-md" aria-label="Surfaces">
        <h3 className="text-h6 text-content-primary">Surfaces</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Surfaces are the background layers that components sit on. Base
          carries the page, raised and sunken separate content from it, overlay
          sits above the rest, and the brand surfaces carry promotional areas.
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
          The type ramp is the set of text styles available to the product, from
          display headings down to captions and overlines. Each step defines
          size, line height, weight, and tracking together.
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
                The quick brown fox jumps over the lazy dog
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
