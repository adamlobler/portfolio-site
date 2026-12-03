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

/**
 * Colour decontamination.
 *
 * Vision's matte is soft, and a soft matte keeps the *photo's* colour under the
 * partly-transparent edge pixels — here, the light grey of the studio backdrop.
 * Composited onto a dark plate that grey reads as a halo around the hair and
 * shoulders, which is exactly the background this asset exists to remove, just
 * one pixel wide. The alpha is right; the RGB beneath it is wrong.
 *
 * So the edge colour is thrown away and replaced with the subject's own,
 * flood-filled outward from the opaque interior: blur the premultiplied core
 * and the core mask together, then divide, which spreads interior colour past
 * the silhouette without ever averaging in a transparent pixel. Each pass
 * reaches one pixel further, so a handful of passes covers any edge the matte
 * can produce.
 */
/**
 * Buffer writes wrap modulo 256, so an out-of-range channel does not look wrong
 * — it looks like a different, plausible colour. That is how the inflated
 * averages above became a black stroke that was invisible on every dark plate I
 * checked. Clamping fixes the symptom; counting the clamps is what keeps the
 * cause from going quiet again, so a non-zero count fails the run.
 */
let clamped = 0;
function byte(v) {
  if (v < 0 || v > 255) clamped += 1;
  return Math.max(0, Math.min(255, Math.round(v)));
}

function decontaminate(
  { data, width, height },
  { passes = 16, core = 254, floor = 12 }
) {
  const n = width * height;
  const mask = new Float32Array(n);
  const rgb = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];

  for (let i = 0; i < n; i += 1) {
    const a = data[i * 4 + 3];
    if (a >= core) {
      mask[i] = 1;
      rgb[0][i] = data[i * 4];
      rgb[1][i] = data[i * 4 + 1];
      rgb[2][i] = data[i * 4 + 2];
    }
  }

  // Premultiplied 3×3 box passes: colour and weight blur together, so the
  // division below is an average over contributing (opaque) pixels only.
  let m = mask;
  let c = rgb;
  for (let p = 0; p < passes; p += 1) {
    const mNext = new Float32Array(n);
    const cNext = [
      new Float32Array(n),
      new Float32Array(n),
      new Float32Array(n),
    ];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        let wsum = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          const yy = y + dy;
          if (yy < 0 || yy >= height) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = x + dx;
            if (xx < 0 || xx >= width) continue;
            const j = yy * width + xx;
            const w = m[j];
            if (w === 0) continue;
            // Colour is weighted by the same w the divisor sums. Adding it raw
            // and dividing by a sum of fractional weights inflates the result
            // past 255, and a Buffer write wraps rather than clamps — 1800
            // becomes 8, which is how this once drew a black stroke around the
            // whole silhouette, invisible on a dark plate and obvious on a
            // light one.
            wsum += w;
            r += c[0][j] * w;
            g += c[1][j] * w;
            b += c[2][j] * w;
          }
        }
        if (wsum === 0) continue;
        mNext[i] = Math.min(1, wsum / 9);
        cNext[0][i] = r / wsum;
        cNext[1][i] = g / wsum;
        cNext[2][i] = b / wsum;
      }
    }
    // The original core keeps its exact colour; only what was empty is filled.
    for (let i = 0; i < n; i += 1) {
      if (mask[i] === 1) {
        mNext[i] = 1;
        cNext[0][i] = rgb[0][i];
        cNext[1][i] = rgb[1][i];
        cNext[2][i] = rgb[2][i];
      }
    }
    m = mNext;
    c = cNext;
  }

  const out = Buffer.from(data);
  let repainted = 0;
  let dropped = 0;
  for (let i = 0; i < n; i += 1) {
    const a = data[i * 4 + 3];
    if (a === 0 || a >= core) continue;

    /*
     * A semi-transparent pixel with no opaque subject within reach is not part
     * of the subject — it is a stray fragment of the mask, and at these alphas
     * its colour is amplified noise (Vision hands back a premultiplied buffer,
     * so un-premultiplying an alpha of 8/255 turns sensor noise into saturated
     * purple). Nothing to decontaminate it *with*, so it goes.
     */
    if (m[i] === 0 || a < floor) {
      out[i * 4] = 0;
      out[i * 4 + 1] = 0;
      out[i * 4 + 2] = 0;
      out[i * 4 + 3] = 0;
      dropped += 1;
      continue;
    }

    out[i * 4] = byte(c[0][i]);
    out[i * 4 + 1] = byte(c[1][i]);
    out[i * 4 + 2] = byte(c[2][i]);
    repainted += 1;
  }
  console.log(
    `✓ decontaminated ${repainted} edge pixel(s), dropped ${dropped} stray pixel(s)`
  );
  return out;
}

/**
 * Tighten the alpha ramp.
 *
 * Vision's matte fades over about twelve pixels (1, 3, 7, 14, 32, 60, 100, 146,
 * 183, 217, 233, 243 across one scanline). That is far softer than a photograph
 * needs, and every one of those pixels is somewhere a lossy encoder may invent
 * chroma: next/image re-encodes this to AVIF at q90, and it was laying a violet
 * line along one shoulder and an orange one along the other — the halo again,
 * one step further down the pipeline, where no amount of source decontamination
 * can reach it.
 *
 * Steepening the ramp around its midpoint keeps the silhouette exactly where it
 * is (0.5 maps to 0.5) while collapsing it to two or three pixels: still smooth
 * to the eye, with a fraction of the surface for the encoder to spoil.
 */
function sharpenAlpha(data, { gain = 4 }) {
  const out = Buffer.from(data);
  for (let i = 3; i < out.length; i += 4) {
    const a = out[i];
    if (a === 0 || a === 255) continue;
    const v = (a / 255 - 0.5) * gain + 0.5;
    out[i] = Math.round(Math.min(1, Math.max(0, v)) * 255);
  }
  return out;
}

const raw = await sharp(png)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const clean = sharpenAlpha(
  decontaminate(
    { data: raw.data, width: raw.info.width, height: raw.info.height },
    { passes: 16, core: 254, floor: 12 }
  ),
  { gain: 4 }
);

/*
 * `trim` on the alpha channel first: Vision returns the subject at the source's
 * full extent, so the photo's framing — not the subject — would decide how the
 * portrait sits on its plate. Trimming and re-padding to a square means the
 * cutout fills its frame the same way at every size.
 */
const trimmed = await sharp(clean, {
  raw: { width: raw.info.width, height: raw.info.height, channels: 4 },
})
  .trim({ threshold: 0 })
  .png()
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
  /*
   * Lossless, not `nearLossless`. Near-lossless is lossy on RGB and takes its
   * biggest liberties exactly where alpha is low — it was writing saturated
   * noise (a mint-green pixel at alpha 244, next to black hair) along the whole
   * silhouette, which is the second halo this asset grew. The weight is fine
   * because this file is the *source* next/image re-encodes per request: it is
   * never what a browser downloads, so it only costs repo size.
   */
  .webp({ lossless: true, alphaQuality: 100 })
  .toFile(OUTPUT);

/*
 * The gate. An opaque result would look exactly like the bug this asset exists
 * to fix, so fail loudly rather than quietly shipping a rectangle.
 */
const meta = await sharp(OUTPUT).metadata();
if (!meta.hasAlpha) {
  throw new Error(`${OUTPUT} came out opaque — the Vision mask did not apply`);
}

if (clamped > 0) {
  throw new Error(
    `${clamped} colour channel(s) landed outside 0-255 — the flood-fill average is wrong again, and a Buffer write would have wrapped them into a false colour`
  );
}

console.log(
  `✓ ${OUTPUT}: ${meta.width}×${meta.height}, hasAlpha: ${meta.hasAlpha}`
);
