/**
 * "Scanline" — a CRT sweep, written for `terminal`.
 *
 * Rows hold a brightness that decays exponentially, and a band travelling down
 * the canvas puts energy back into the rows it passes. The afterglow is the
 * whole effect: what you read as a phosphor trail is just rows that have not
 * finished decaying yet.
 *
 * That makes it the treatment that proves the engine's poster path has to be
 * *stepped* rather than drawn once at a chosen time — the row buffer starts
 * empty, so a single frame at any `time` shows nothing but the band.
 */
import type { HeroFrame, Treatment } from "../types";

export type ScanlineOptions = {
  /** CSS px between rows. */
  spacing: number;
  /** Seconds for a row to fade to 1/e of its brightness. */
  decay: number;
  /** CSS px per second the band travels. */
  speed: number;
  /** Band height in CSS px — how many rows are lit at once. */
  band: number;
  /** Brightness floor every row keeps, so the grid never vanishes. 0..1. */
  floor: number;
};

export const scanline: Treatment<ScanlineOptions> = {
  id: "scanline",
  label: "Scanline",
  blurb:
    "A CRT sweep: phosphor rows brightening under a travelling band and decaying behind it.",

  /**
   * `floor` is higher than it looks like it should be. The band is only half
   * the effect — the other half is the dormant grid it sweeps over, and at
   * 0.06 that grid resolved to 3% alpha, which is nothing: the hero showed a
   * soft stripe travelling across an empty black field. A CRT is a grid that
   * brightens, not a stripe.
   */
  defaults: { spacing: 7, decay: 0.55, speed: 220, band: 90, floor: 0.18 },

  create({ spacing, decay, speed, band, floor }) {
    let rows = new Float32Array(0);
    let width = 0;
    let height = 0;

    return {
      resize(w, h) {
        width = w;
        height = h;
        // Reallocated rather than resized: a stale buffer would show the old
        // sweep's afterglow at the new size.
        rows = new Float32Array(Math.ceil(h / spacing) + 1);
      },

      draw({ ctx, time, dt, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);

        // Exponential decay, framerate-independent: a paused tab that resumes
        // must not find every row still at full brightness.
        const keep = Math.exp(-dt / decay);
        const headY = (time * speed) % (height + band);

        ctx.globalCompositeOperation = palette.isDark
          ? "lighter"
          : "source-over";
        ctx.lineWidth = palette.strokeWidth;

        for (let i = 0; i < rows.length; i += 1) {
          const y = i * spacing;
          rows[i] *= keep;

          // Distance behind the band's head, which is what decides whether
          // this row is being energised right now.
          const behind = headY - y;
          if (behind >= 0 && behind < band) {
            rows[i] = Math.max(rows[i], 1 - behind / band);
          }

          /**
           * The pointer lights its own rows rather than steering the sweep.
           * Moving the band would fight the decay that *is* the effect —
           * the trail would smear wherever the mouse went — so this adds a
           * second, stationary source of energy instead, and the same decay
           * carries it.
           */
          const near = Math.max(0, 1 - Math.abs(y - pointer.y) / (band * 0.8));
          const level = Math.max(
            floor,
            rows[i],
            near * near * pointer.strength
          );
          ctx.globalAlpha = palette.isDark ? level * 0.7 : level * 0.62;
          ctx.strokeStyle = level > 0.6 ? palette.ink[0] : palette.grid;
          ctx.beginPath();
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(width, y + 0.5);
          ctx.stroke();
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
    };
  },
};
