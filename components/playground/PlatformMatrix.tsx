"use client";

import { useEffect, useMemo, useState } from "react";

import { useAxes } from "../../lib/theme/store";
import { NODES, chainFor, describeSlice } from "../../lib/theme/graph";
/**
 * Type-only, and it has to stay that way.
 *
 * `lib/theme/platforms.ts` reads the Tokens Studio export and the Swift source
 * off disk with `node:fs`. A value import here would pull both into the client
 * bundle — 330 KB to answer one question at a time — and `node:fs` would break
 * the build on the way. The `type` keyword is erased before webpack sees it, so
 * the rows arrive as a prop from the server and nothing else comes with them.
 */
import type { Exemplar, Hop, Reading } from "../../lib/theme/platforms";

/** `--sem-surface-base` as the browser computed it, right now. */
function readComputed(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(`--${name}`)
    .trim();
}

function Swatch({ value }: { value: string }) {
  return (
    <span
      aria-hidden
      className="inline-block h-4 w-4 shrink-0 rounded-control border border-border-default align-middle"
      style={{ background: value }}
    />
  );
}

/**
 * One target's column. Four of these, and the only thing they have in common is
 * the shape — which is the point of lining them up.
 */
function Column({
  target,
  name,
  summary,
  children,
  caveat,
}: {
  target: string;
  name: string;
  summary: string;
  children: React.ReactNode;
  caveat?: string | null;
}) {
  return (
    <div className="flex flex-col gap-stack-xs rounded-card border border-border-subtle bg-surface-raised p-stack-sm">
      <p className="text-overline uppercase text-content-muted">{target}</p>
      <code className="break-all text-body2 text-content-primary">{name}</code>
      <p className="text-caption text-content-muted">{summary}</p>
      <div className="flex flex-col gap-stack-xs pt-stack-xs">{children}</div>
      {caveat ? (
        /* Not styled as an error, because it is not one. These are the places
           the targets genuinely differ, and the view is worth less if it hides
           them: a system that claimed four identical answers would be claiming
           the targets are interchangeable, which they are not. */
        <p className="border-t border-border-subtle pt-stack-xs text-caption text-content-secondary">
          {caveat}
        </p>
      ) : null}
    </div>
  );
}

/** A reference chain as one target writes it, leaf last. */
function Hops({ hops }: { hops: Hop[] }) {
  return (
    <ol className="flex flex-col gap-stack-xs">
      {hops.map((hop, index) => (
        <li key={`${hop.name}-${index}`} className="flex flex-col">
          <span className="flex flex-wrap items-baseline gap-inline-xs text-caption">
            <span className="text-content-muted">{index === 0 ? "" : "→"}</span>
            <code className="break-all text-content-primary">{hop.name}</code>
          </span>
          <span className="flex flex-wrap items-baseline gap-inline-xs pl-inline-sm text-caption">
            <code className="break-all text-content-secondary">
              {hop.spelling}
            </code>
            <span className="text-content-muted">({hop.origin})</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function NativeColumn({
  target,
  name,
  summary,
  reading,
}: {
  target: string;
  name: string;
  summary: string;
  reading: Reading;
}) {
  return (
    <Column
      target={target}
      name={name}
      summary={summary}
      caveat={reading.caveat}
    >
      <Hops hops={reading.hops} />
    </Column>
  );
}

/**
 * What Tailwind is called, and the two cases where the answer is "nothing".
 *
 * The utility is not spelled out, only the `@theme` variable the token maps
 * onto, which is the same thing `TokenInspector` says and for the same reason:
 * which utility v4 generates from `--color-surface-base` depends on where it is
 * used — `bg-`, `text-`, `border-` — so naming one would be inventing a fact
 * the generated artifacts do not carry.
 */
function tailwindReading(token: string): { name: string; note: string } {
  const theme = NODES[token].platforms.tailwind;

  if (!theme) {
    return {
      name: "—",
      note: "Component tokens are not projected into @theme. A component reads its own custom property, so there is no utility and nothing is lost: this is the layer Tailwind is not asked about.",
    };
  }
  if (theme.endsWith("--font-family")) {
    return {
      name: theme,
      note: "Accepted into @theme and emitted by nothing. v4 only reads --line-height, --letter-spacing and --font-weight off a --text-* entry, so this one is bound by hand in styles/globals.css for h1–h6 and deliberately left unbound for the body steps. The token still exists for the three targets that can hold it.",
    };
  }
  return {
    name: theme,
    note: "The utility is named after the theme variable, not spelled out here: which one v4 generates depends on where the token is used.",
  };
}

/**
 * One token, four targets, side by side.
 *
 * The argument the playground used to make in prose. `scripts/check-platforms.mjs`
 * already proves the four agree — it resolves seven tokens out of three
 * artifacts independently and fails CI if they disagree — so this view is not
 * that proof repeated. It shows the part a pass/fail cannot: what the same
 * decision is *called* on each target, how many hops of indirection survive the
 * trip, and the two places the targets genuinely come apart.
 *
 * The CSS column is read from `getComputedStyle` rather than from any artifact,
 * which is the habit `TokenInspector` keeps: it shows what the cascade actually
 * produced, so a wrong selector in the emitted stylesheet would show up here
 * instead of hiding behind the build's own answer. The other three are read
 * from the committed exports on the server.
 */
export default function PlatformMatrix({
  exemplars,
}: {
  exemplars: Exemplar[];
}) {
  const axes = useAxes();
  const [selected, setSelected] = useState(exemplars[0].token);
  /**
   * The live value carries the token it was read for, which is not bookkeeping
   * for its own sake.
   *
   * `getComputedStyle` can only be called in an effect, so on the render that
   * switches token the state still holds the *previous* token's value — and
   * these seven tokens are not the same kind of thing. Switching from
   * `cmp.band.bg` to `sem.space.gutter` would paint one frame of `oklch(…)` in
   * the slot where a px length belongs, which is not a flicker but a wrong
   * answer. Stamping the name makes the mismatch detectable, so the column can
   * show nothing until it has something true to show.
   */
  const [computed, setComputed] = useState({ token: "", value: "" });

  const exemplar =
    exemplars.find((candidate) => candidate.token === selected) ?? exemplars[0];

  /**
   * The slice key is rebuilt from `depends`, which arrived in the same object
   * the keys did, so the two sides cannot drift apart without the lookup simply
   * missing — and `depends` is the axes the *answer* turns on, which is not the
   * token's own `varies`. One of these rows is an axis-free token whose value
   * still follows the theme.
   */
  const slice = exemplar.depends.map((axis) => axes[axis]).join(".");
  const reading = exemplar.slices[slice];

  /** Re-read on every axis flip, the same trigger the inspector uses. */
  useEffect(() => {
    setComputed({
      token: exemplar.token,
      value: readComputed(exemplar.token),
    });
  }, [axes, exemplar.token]);

  const live = computed.token === exemplar.token ? computed.value : "";

  const chain = useMemo(
    () => chainFor(exemplar.token, axes),
    [exemplar.token, axes]
  );

  const node = NODES[exemplar.token];
  const tailwind = tailwindReading(exemplar.token);
  const isColor = node.type === "color";

  return (
    <section
      className="flex w-full flex-col gap-stack-md"
      aria-label="One token across four targets"
    >
      <div
        role="radiogroup"
        aria-label="Token"
        className="flex flex-wrap gap-inline-xs"
      >
        {exemplars.map((candidate) => (
          <button
            key={candidate.token}
            type="button"
            role="radio"
            aria-checked={candidate.token === exemplar.token}
            onClick={() => setSelected(candidate.token)}
            className={
              candidate.token === exemplar.token
                ? "tag tag--solid cursor-pointer"
                : "tag tag--outline cursor-pointer"
            }
          >
            {candidate.dotted}
          </button>
        ))}
      </div>

      <p className="text-body2 max-w-prose text-content-secondary">
        {exemplar.why}
      </p>

      <p className="text-caption text-content-muted">
        {exemplar.depends.length === 0
          ? "The same under every axis."
          : `Answer depends on ${exemplar.depends.join(" × ")} — currently ${exemplar.depends
              .map((axis) => `${axis}: ${axes[axis]}`)
              .join(", ")}.`}
        {node.varies.length === 0 && exemplar.depends.length > 0 ? (
          <>
            {" "}
            The token itself is axis-free: it is a live reference, so the axes
            reach it through what it points at rather than by being restated per
            slice.
          </>
        ) : null}
      </p>

      {/* Four across only at the widest step. A chain is two or three hops of
          monospace and the Swift leaf is a whole font stack, so below `xl` the
          columns are better tall than clipped. */}
      <div className="grid gap-inline-xs md:grid-cols-2 xl:grid-cols-4">
        <Column
          target="CSS"
          name={node.platforms.css}
          summary="Read from the live cascade, not from a build artifact."
        >
          <p className="flex flex-wrap items-center gap-inline-xs text-caption">
            {isColor && live ? <Swatch value={live} /> : null}
            <code className="break-all text-content-secondary">
              {live || "—"}
            </code>
          </p>
          <ol className="flex flex-col gap-stack-xs">
            {chain.map((step, index) => (
              <li key={step.name} className="flex flex-col">
                <span className="flex flex-wrap items-baseline gap-inline-xs text-caption">
                  <span className="text-content-muted">
                    {index === 0 ? "" : "→"}
                  </span>
                  <code className="break-all text-content-primary">
                    --{step.name}
                  </code>
                </span>
                <span className="flex flex-wrap items-baseline gap-inline-xs pl-inline-sm text-caption">
                  <code className="break-all text-content-secondary">
                    {step.authored}
                  </code>
                  <span className="text-content-muted">
                    ({describeSlice(step.node, step.slice)})
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Column>

        <Column
          target="Tailwind"
          name={tailwind.name}
          summary="One projection among several, and the only one of the four that is optional."
          caveat={tailwind.note}
        >
          <p className="text-caption text-content-muted">
            Generated into <code>@theme inline</code> from the same token, so
            the utility and the custom property cannot disagree.
          </p>
        </Column>

        {reading ? (
          <>
            <NativeColumn
              target="Tokens Studio"
              name={node.platforms.figma.path}
              summary={`Typed ${node.platforms.figma.type}. Resolved by which sets the theme enables — a design file has no cascade.`}
              reading={reading.figma}
            />
            <NativeColumn
              target="Swift"
              name={`${node.platforms.swift.symbol}: ${node.platforms.swift.type}`}
              summary="Literals once, one applier per axis slice, and a component layer that stores nothing."
              reading={reading.swift}
            />
          </>
        ) : (
          /* Unreachable while `depends` and the emitted keys agree, which the
             build guarantees. Rendered rather than thrown because a missing row
             is not worth taking the page down for. */
          <p className="text-caption text-content-muted">
            No reading for <code>{slice}</code>.
          </p>
        )}
      </div>

      <p className="text-caption text-content-muted">
        Tokens Studio folds theme, appearance and contrast into a single{" "}
        <code>color</code> group of 24 options — its theme model picks one
        option per group and has no partially-overriding set, so those three
        axes cannot be independent there. Density and expression map one-to-one.
        It is the only place in the system where the axes are not independent,
        and it belongs to the tool rather than to the tokens.
      </p>
    </section>
  );
}
