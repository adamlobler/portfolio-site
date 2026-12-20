/**
 * "Caustics" — refracted light bands, written for `glass`.
 *
 * Several sine fields summed at irrational frequency ratios, so the crests
 * never line up twice and the interference reads as moving water rather than
 * as a pattern. The same trick aurora uses for its Lissajous paths, applied to
 * a field instead of to six centres.
 *
 * The field is separable: each band adds a function of x and a function of
 * y and nothing that mixes them, so the per-pixel sum is a lookup into two
 * small tables rebuilt once a frame. Written the obvious way instead, this
 * is the most expensive treatment by an order of magnitude, and `glass`
 * — five bands at a third scale — is the configuration that shows it.
 *
 * Computed into a quarter-size offscreen canvas and drawn back up with
 * smoothing on, which buys the blur for free — a real `filter: blur()` on a
 * full-size canvas is the single most expensive thing this engine could do.
 * `drawImage` rather than `putImageData` for the upscale, because
 * `putImageData` ignores the transform the engine sets for DPR and would land
 * in device pixels on a CSS-pixel canvas.
 */
import type { Rgb } from "../contrast";
import { readRgb } from "../palette";
import type { HeroFrame, Treatment } from "../types";

export type CausticsOptions = {
  /** How many sine fields are summed. More reads busier, not brighter. */
  bands: number;
  /** Multiplies every field's speed; the ratios between them are fixed. */
  speed: number;
  /** Spatial frequency — larger means tighter ripples. */
  frequency: number;
  /** Portion of the range that lights up, 0..1. Lower reads as sharper. */
  threshold: number;
  /** Offscreen divisor; 4 means the field is computed at quarter size. */
  downscale: number;
};

export const caustics: Treatment<CausticsOptions> = {
  id: "caustics",
  label: "Caustics",
  blurb:
    "Interference bands from summed sine fields, upscaled for the blur — light through water.",

  create({ bands, speed, frequency, threshold, downscale }) {
    const off = document.createElement("canvas");
    /** Cache keyed on the ink string: resolving it costs a 1x1 canvas and a
     *  `getImageData`, which is not a per-frame price. */
    let inkKey = "";
    let ink: Rgb = [255, 255, 255];
    const offCtx = off.getContext("2d", { willReadFrequently: true });
    let image: ImageData | null = null;
    let width = 0;
    let height = 0;
    /**
     * The field, one axis at a time.
     *
     * Every band contributes `sin(x * fx + t)` and `cos(y * fy - t)`, and
     * neither term knows about the other axis — so the sum at a pixel is just
     * the x column's total plus the y row's total. These hold those totals,
     * rebuilt once per frame and then read, not recomputed, per pixel. It is
     * the difference between `2 * bands * w * h` trig calls a frame and
     * `bands * (w + h)`: at glass's five bands and a 342x267 field, 913,000
     * becomes 3,000.
     */
    let colSum = new Float32Array(0);
    let rowSum = new Float32Array(0);

    return {
      resize(w, h) {
        width = w;
        height = h;
        off.width = Math.max(1, Math.ceil(w / downscale));
        off.height = Math.max(1, Math.ceil(h / downscale));
        image = offCtx ? offCtx.createImageData(off.width, off.height) : null;
        colSum = new Float32Array(off.width);
        rowSum = new Float32Array(off.height);
      },

      draw({ ctx, time, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);
        if (!offCtx || !image) return;

        /**
         * This needs the ink as three numbers, because it writes pixels
         * rather than calling `fill`. It used to read `fillStyle` back and
         * pull digits out with a regex, on the assumption that the canvas
         * serialises every colour to `rgb()`. It does not: the tokens are
         * `oklch()` and come back as `oklch()`, so the regex never matched
         * and every cell fell through to white — which looked plausible
         * enough on one theme and showed up the moment six were side by side.
         *
         * `readRgb` is the palette's own resolver: fill a pixel and read it,
         * letting the browser parse whatever the token is written in.
         */
        if (inkKey !== palette.ink[0]) {
          inkKey = palette.ink[0];
          ink = readRgb(inkKey, palette.isDark ? [0, 0, 0] : [255, 255, 255]);
        }
        const [r, g, b] = ink;

        const data = image.data;
        const t = time * speed;

        /**
         * The pointer in offscreen coordinates, since the field is computed
         * at `1 / downscale` and comparing it against CSS pixels would put
         * the disturbance a quarter of the way across the canvas from the
         * mouse.
         */
        const pxOff = pointer.x / downscale;
        const pyOff = pointer.y / downscale;
        const reach = Math.max(off.width, off.height) * 0.45;

        // Irrational-ish ratios per band, so the fields never resolve into a
        // repeating tile. Summed per column and per row once, here, rather
        // than per pixel below.
        colSum.fill(0);
        rowSum.fill(0);
        for (let i = 0; i < bands; i += 1) {
          const fx = frequency * (1 + i * 0.37);
          const fy = frequency * (1 + i * 0.51);
          const px = t * (0.7 + i * 0.13);
          const py = t * (0.5 + i * 0.19);
          for (let x = 0; x < off.width; x += 1)
            colSum[x] += Math.sin(x * fx + px);
          for (let y = 0; y < off.height; y += 1)
            rowSum[y] += Math.cos(y * fy - py);
        }

        /**
         * The pointer ripple is the one part that is *not* separable — it is
         * radial, so it needs a real distance — and it is also the part that
         * is usually not there at all. Hoisting the test out of the loop is
         * what keeps the idle case honest: `Math.hypot` per pixel, every
         * frame, to multiply by a strength of zero was most of what the
         * ripple cost.
         */
        const rippling = pointer.strength > 0.01;
        const reachSq = reach * reach;
        const scale = 1 / (bands * 2);
        const span = 1 - threshold;

        for (let y = 0; y < off.height; y += 1) {
          const row = rowSum[y];
          const dy = y - pyOff;
          const dySq = dy * dy;
          const base = y * off.width * 4;
          for (let x = 0; x < off.width; x += 1) {
            let sum = colSum[x] + row;

            /**
             * Added as *phase* rather than as brightness: brightness would
             * paint a glowing disc on top of the water, where a phase shift
             * makes the existing crests bend around the pointer, which is
             * what a disturbance in water actually does.
             */
            if (rippling) {
              const dx = x - pxOff;
              const dSq = dx * dx + dySq;
              if (dSq < reachSq) {
                const pd = Math.sqrt(dSq);
                const ripple = (1 - pd / reach) ** 2 * pointer.strength;
                sum += Math.sin(pd * 0.55 - t * 2.4) * ripple * bands * 0.9;
              }
            }

            // Fold the sum to 0..1, then bias so only the crests light up —
            // caustics are bright lines on a dark field, not a grey wash.
            const level = (sum < 0 ? -sum : sum) * scale;
            const lit = level > threshold ? (level - threshold) / span : 0;

            const o = base + x * 4;
            data[o] = r;
            data[o + 1] = g;
            data[o + 2] = b;
            // `+ 0.5 | 0` rather than `Math.round`: same result for a
            // non-negative alpha, without the call.
            data[o + 3] = (lit * lit * 255 + 0.5) | 0;
          }
        }

        offCtx.putImageData(image, 0, 0);

        ctx.globalCompositeOperation = palette.isDark
          ? "lighter"
          : "source-over";
        ctx.globalAlpha = palette.isDark ? 0.75 : 0.68;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(off, 0, 0, width, height);

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
    };
  },

  defaults: {
    bands: 3,
    speed: 0.6,
    frequency: 0.08,
    threshold: 0.35,
    downscale: 4,
  },
};
