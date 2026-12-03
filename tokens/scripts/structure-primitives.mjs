#!/usr/bin/env node
/**
 * One-shot codemod: CSS source text → structured data, in `tokens/primitives/`.
 *
 * The primitives were authored as the CSS they would eventually become —
 * `"oklch(0.489 0.2614 279.64)"`, `"16px"`, a whole multi-layer box-shadow
 * string. That reads well and emits trivially, and it means every value in the
 * system is only legible to something that can parse CSS. This rewrites all of
 * them as data; `tokens/lib/transforms.mjs` turns them back into CSS on the
 * way out.
 *
 * Run once:  node tokens/scripts/structure-primitives.mjs
 * Then:      yarn tokens --check   (must report no drift)
 *
 * The contract is byte-identity. Every parser here is paired with a serializer
 * in `transforms.mjs`, and the pair is round-trip tested before anything is
 * written — a value that does not come back as the exact string it started as
 * aborts the run with no files touched. The generated CSS is the control, and
 * it must not move by one character.
 *
 * Keeping it in the repo rather than deleting it: it documents what the old
 * shapes were, and it is the thing to reach for if a stray CSS string ever
 * lands back in the authored set.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { toCss } from "../lib/transforms.mjs";

const DIR = new URL("../primitives/", import.meta.url);

/* ---------------------------------------------------------------- parsers */

const nm = (s) => Number(s);

/** `oklch(0.22 0.0137 278.8)` / `oklch(1 0 0 / 0.12)` / `#fff` / keyword. */
function parseColor(raw) {
  const value = raw.trim();

  if (value === "transparent") {
    return { colorSpace: "srgb", components: [0, 0, 0], alpha: 0 };
  }
  if (value.startsWith("#")) {
    const hex = value.toLowerCase();
    const n = hex.length === 4 ? 1 : 2;
    const at = (i) => {
      const part = hex.slice(1 + i * n, 1 + i * n + n);
      return Number.parseInt(n === 1 ? part + part : part, 16) / 255;
    };
    return { colorSpace: "srgb", components: [at(0), at(1), at(2)], hex };
  }

  const fn = value.match(/^([a-z]+)\(([^)]*)\)$/);
  if (!fn) throw new Error(`Unrecognised colour: ${value}`);
  const [, colorSpace, inner] = fn;
  const [coords, alpha] = inner.split("/").map((s) => s.trim());
  const components = coords.split(/\s+/).filter(Boolean).map(nm);
  return alpha === undefined
    ? { colorSpace, components }
    : { colorSpace, components, alpha: nm(alpha) };
}

/** `16px`, `-0.02em`, `0ms`, `9999px`. */
function parseDimension(raw) {
  const m = String(raw)
    .trim()
    .match(/^(-?[\d.]+)([a-z%]*)$/);
  if (!m) throw new Error(`Unrecognised dimension: ${raw}`);
  return { value: nm(m[1]), unit: m[2] };
}

/** `cubic-bezier(0.2, 0, 0, 1)` or the `linear` keyword. */
function parseCubicBezier(raw) {
  const value = String(raw).trim();
  if (value === "linear") return [0, 0, 1, 1];
  const m = value.match(/^cubic-bezier\(([^)]*)\)$/);
  if (!m) throw new Error(`Unrecognised easing: ${value}`);
  return m[1].split(",").map((s) => nm(s.trim()));
}

/** Split on top-level commas only — colours contain their own. */
function splitTopLevel(value) {
  const out = [];
  let depth = 0;
  let current = "";
  for (const char of value) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      out.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/** `0 4px 12px -2px oklch(…), inset 0 1px 0 0 oklch(…)` → layer objects. */
function parseShadow(raw) {
  const value = String(raw).trim();
  if (value === "none") return [];

  return splitTopLevel(value).map((layer) => {
    let rest = layer;
    const inset = /^inset\s/.test(rest);
    if (inset) rest = rest.replace(/^inset\s+/, "");

    // The colour is the tail: a function call, a hex, or a keyword.
    const split = rest.match(
      /^(.*?)\s+([a-z]+\([^)]*\)|#[0-9a-fA-F]+|[a-z]+)$/
    );
    if (!split) throw new Error(`Unrecognised shadow layer: ${layer}`);
    const lengths = split[1].split(/\s+/).filter(Boolean).map(parseDimension);
    if (lengths.length !== 4) {
      throw new Error(`Expected 4 lengths in shadow layer: ${layer}`);
    }
    const [offsetX, offsetY, blur, spread] = lengths;
    const parsed = {
      offsetX,
      offsetY,
      blur,
      spread,
      color: parseColor(split[2]),
    };
    return inset ? { inset: true, ...parsed } : parsed;
  });
}

/** A CSS font stack → the family names in it. */
function parseFontFamily(raw) {
  return splitTopLevel(String(raw)).map((name) => {
    const bare = name.replace(/^['"]|['"]$/g, "");
    return bare === "var(--font-inter)" ? "Inter" : bare;
  });
}

/**
 * Which parser a token gets. `strokeStyle` and `textTransform` stay strings:
 * they are keywords in every target, not values with a syntax.
 */
const PARSERS = {
  color: parseColor,
  dimension: parseDimension,
  duration: parseDimension,
  cubicBezier: parseCubicBezier,
  shadow: parseShadow,
  fontFamily: parseFontFamily,
  fontWeight: (raw) => nm(raw),
  number: (raw) => nm(raw),
};

/* ------------------------------------------------------------------ walk */

const META = new Set(["$type", "$value", "$description", "$extensions"]);

function convert(node, inheritedType, path, onToken) {
  const type = node.$type ?? inheritedType;
  if (node.$value !== undefined) {
    onToken(node, type, path);
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (META.has(key) || child === null || typeof child !== "object") continue;
    convert(child, type, [...path, key], onToken);
  }
}

/* ----------------------------------------------------------------- print */

/**
 * JSON with every `$value` kept on one line.
 *
 * `.prettierignore` exempts the authored token JSON because the files are
 * hand-aligned so a reviewer can read a palette down one column. Structured
 * values would destroy that if each field went on its own line, so leaves stay
 * inline and the tree keeps its shape.
 */
function print(value, indent = 0) {
  const pad = "  ".repeat(indent);
  const inner = "  ".repeat(indent + 1);

  if (Array.isArray(value)) {
    return `[${value.map((v) => inline(v)).join(", ")}]`;
  }
  const entries = Object.entries(value);
  if (!entries.length) return "{}";

  const body = entries
    .map(([key, child]) => {
      const printed =
        key === "$value" || typeof child !== "object" || child === null
          ? inline(child)
          : print(child, indent + 1);
      return `${inner}${JSON.stringify(key)}: ${printed}`;
    })
    .join(",\n");
  return `{\n${body}\n${pad}}`;
}

/** One line, whatever it is. */
function inline(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(inline).join(", ")}]`;
  const body = Object.entries(value)
    .map(([key, child]) => `${JSON.stringify(key)}: ${inline(child)}`)
    .join(", ");
  return `{ ${body} }`;
}

/* ------------------------------------------------------------------ main */

const files = (await readdir(DIR)).filter((name) => name.endsWith(".json"));
const written = [];
let converted = 0;
let skipped = 0;

for (const name of files) {
  const path = join(DIR.pathname, name);
  const tree = JSON.parse(await readFile(path, "utf8"));
  const failures = [];

  convert(tree, undefined, [], (node, type, path) => {
    const before = node.$value;
    if (typeof before !== "string") return; // already structured
    const parser = PARSERS[type];
    if (!parser) {
      skipped += 1;
      return;
    }

    const structured = parser(before);
    const after = toCss(structured, type);
    if (after !== before) {
      failures.push(
        `  ${path.join(".")}\n    was: ${before}\n    now: ${after}`
      );
      return;
    }
    node.$value = structured;
    converted += 1;
  });

  if (failures.length) {
    console.error(
      `\n✗ ${name} — round trip changed ${failures.length} value(s):`
    );
    console.error(failures.join("\n"));
    console.error("\nNothing written. Fix the parser or the serializer.");
    process.exit(1);
  }

  written.push([path, `${print(tree)}\n`]);
}

for (const [path, contents] of written) await writeFile(path, contents);

console.log(
  `✓ ${converted} value(s) restructured across ${files.length} file(s), ` +
    `${skipped} keyword(s) left as strings.`
);
console.log(
  "  Every one round-tripped to the byte. Now run: yarn tokens --check"
);
