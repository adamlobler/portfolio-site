/**
 * `tokens/generated/values.json` — the resolved set, as data.
 *
 * The three platform emitters each answer "what does this look like in my
 * syntax?". This one answers nothing: it is the token set with its references
 * resolved and *no* syntax applied, which makes it the thing every other
 * consumer can start from — the Figma importer, a docs page, a script that
 * wants to know what `sem.surface.base` is under glass/dark without running a
 * browser or a Swift compiler.
 *
 * Two properties are deliberate and load-bearing.
 *
 * **It is arranged, not flattened.** A flat map of 1544 name/value pairs would
 * be the easy artifact and would throw away the only interesting thing about
 * the set: that 1280 of those values are references, and that the 24 colour
 * worlds are 24 small deltas rather than 24 copies. So the shape here is the
 * CSS block strategy stated as JSON — primitives once, the canonical slice
 * once, then one entry per axis slice carrying only what that slice states.
 *
 * **Every token keeps both halves.** `reference` is what it was authored as,
 * `value` is what it resolves to. A platform with live indirection reads the
 * first and a platform without reads the second, and the cross-platform check
 * in `scripts/check-platforms.mjs` reads the second to compare three targets
 * that each had to convert it differently.
 */
import { AXES, DEFAULTS } from "./axes.mjs";
import { platformModel } from "./resolve.mjs";

/** Name → `{ type, reference, value }`, sorted so the bytes are stable. */
function tokenMap(entries) {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name));
  return Object.fromEntries(
    sorted.map(({ name, type, reference, value }) => [
      name,
      reference === null
        ? { type, value }
        : /* A reference's resolved value is kept beside it rather than
             instead of it: the reference is the architecture and the value is
             what a platform without one has to emit. */
          { type, reference, value },
    ])
  );
}

export const jsonValues = ({ dictionary, options }) => {
  const model = platformModel(dictionary.allTokens);

  const payload = {
    note: options.note ?? "",
    /* Repeated from `axes.mjs` on purpose: a consumer of this file should not
       have to read a `.mjs` to know what `theme` can be. */
    axes: Object.fromEntries(
      Object.entries(AXES).map(([name, axis]) => [
        name,
        {
          values: axis.values,
          default: axis.default,
          attribute: axis.attribute,
          description: axis.description,
        },
      ])
    ),
    defaults: DEFAULTS,
    layers: {
      primitive: tokenMap(model.primitives),
      /** The default slice of every axis, merged — the web's `:root` block. */
      semanticCanonical: tokenMap(model.canonical),
      /** Which axes each semantic name actually follows. */
      semanticVaries: Object.fromEntries(
        [...model.varies].sort(([a], [b]) => a.localeCompare(b))
      ),
      semanticSlices: model.slices.map((slice) => ({
        root: slice.root,
        axes: slice.axes,
        /** The web selector this slice is emitted under, for cross-reading. */
        selector: slice.selector,
        /* `false` means the slice states only its differences from the slice
           below it — true of every `contrast: high` block, which is why high
           contrast is 12 short blocks and not a thirteenth palette. A consumer
           must apply the canonical slice first, then this one. */
        complete: slice.complete,
        tokens: tokenMap(slice.tokens),
      })),
      /* Components hold nothing but references, which is the claim the
         validator enforces. Their resolved value is the canonical slice's — on
         any platform they are re-resolved against whichever semantic slice is
         selected, so the value here is the default selection's, not a constant. */
      component: tokenMap(model.components),
    },
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
};
