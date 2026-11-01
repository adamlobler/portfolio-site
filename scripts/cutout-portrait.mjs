/**
 * Second half of the portrait cutout: `scripts/cutout-portrait.swift` lifts the
 * subject with Vision and writes a transparent PNG, and this trims, re-squares
 * and re-encodes it as the committed WebP the site actually loads.
 *
 * Manual (`yarn img:cutout`). Not in `prebuild` or `verify` — the swift half
 * cannot run in CI, and the result is checked in.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";

const SOURCE = "public/img/adam_lobler.webp";
const OUTPUT = "public/img/adam_lobler_cutout.webp";
const SIZE = 1000;

const scratch = mkdtempSync(path.join(tmpdir(), "cutout-"));
const png = path.join(scratch, "cutout.png");

execFileSync("swift", ["scripts/cutout-portrait.swift", SOURCE, png], {
  stdio: "inherit",
});

/*
 * `trim` on the alpha channel first: Vision returns the subject at the source's
 * full extent, so the photo's framing — not the subject — would decide how the
 * portrait sits on its plate. Trimming and re-padding to a square means the
 * cutout fills its frame the same way at every size.
 */
const trimmed = await sharp(png)
  .ensureAlpha()
  .trim({ threshold: 0 })
  .toBuffer({ resolveWithObject: true });

const side = Math.max(trimmed.info.width, trimmed.info.height);

await sharp(trimmed.data)
  .extend({
    top: Math.floor((side - trimmed.info.height) / 2),
    bottom: Math.ceil((side - trimmed.info.height) / 2),
    left: Math.floor((side - trimmed.info.width) / 2),
    right: Math.ceil((side - trimmed.info.width) / 2),
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .resize(SIZE, SIZE, {
    fit: "contain",
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .webp({ alphaQuality: 100, nearLossless: true })
  .toFile(OUTPUT);

/*
 * The gate. An opaque result would look exactly like the bug this asset exists
 * to fix, so fail loudly rather than quietly shipping a rectangle.
 */
const meta = await sharp(OUTPUT).metadata();
if (!meta.hasAlpha) {
  throw new Error(`${OUTPUT} came out opaque — the Vision mask did not apply`);
}

console.log(
  `✓ ${OUTPUT}: ${meta.width}×${meta.height}, hasAlpha: ${meta.hasAlpha}`
);
