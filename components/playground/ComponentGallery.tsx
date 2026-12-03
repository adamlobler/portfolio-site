import RadioGroupSample from "./RadioGroupSample";
import TabsSample from "./TabsSample";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Tag from "../ui/Tag";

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
          Buttons are clickable elements that trigger an action. Use the primary
          variant for the most important action on a page and the secondary
          variant for the alternatives beside it, in the size that matches the
          surrounding content.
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

      <section className="flex flex-col gap-stack-md" aria-label="Tags">
        <h3 className="text-h6 text-content-primary">Tags</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Tags are used to label, categorize, or organize items using keywords
          that describe them. Use the outline variant for plain categories and
          the solid variant when a tag needs emphasis.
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
          Radio groups are used when a list of two or more options is mutually
          exclusive and exactly one must be selected. Use them instead of a
          dropdown when the list is short and the options are worth comparing
          side by side.
        </p>
        <RadioGroupSample />
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Tabs">
        <h3 className="text-h6 text-content-primary">Tabs</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Tabs organize related content into groups and let people move between
          them within the same context. Only one panel is visible at a time, so
          use them for alternative views rather than for steps in a sequence.
        </p>
        <TabsSample />
      </section>

      <section className="flex flex-col gap-stack-md" aria-label="Cards">
        <h3 className="text-h6 text-content-primary">Cards</h3>
        <p className="text-body2 max-w-prose text-content-muted">
          Cards contain content and actions about a single subject. Three tones
          set how much attention a card draws: raised by default, interactive
          when the whole card is a target, and quiet when it should recede.
        </p>
        <div className="grid gap-inline-md md:grid-cols-3">
          <Card>
            <h4 className="text-subtitle1 text-content-primary">Raised</h4>
            <p className="text-body2 text-content-secondary">
              The default tone. A filled container that separates its contents
              from the page behind it.
            </p>
          </Card>
          <Card interactive>
            <h4 className="text-subtitle1 text-content-primary">Interactive</h4>
            <p className="text-body2 text-content-secondary">
              Hover or focus me. Use this tone when the entire card is a single
              target.
            </p>
            <Button size="sm" variant="secondary">
              Action
            </Button>
          </Card>
          <Card tone="quiet">
            <h4 className="text-subtitle1 text-content-primary">Quiet</h4>
            <p className="text-body2 text-content-secondary">
              The same shape without a fill, for content that should recede.
            </p>
          </Card>
        </div>
      </section>
    </div>
  );
}
