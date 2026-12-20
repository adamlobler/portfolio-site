/**
 * "Slab" — hard-edged blocks snapping to a grid, changing on a beat.
 *
 * The anti-aurora, written for `brutalist`: no blur, no radial falloff, no
 * easing between states. The composition holds perfectly still for a beat and
 * then is simply *different*, because a theme whose whole argument is hard
 * edges and instant transitions should not have a hero that breathes.
 *
 * Nothing here is random at runtime. The lit cells come from a hash of their
 * own coordinates and the beat number, so the same step always produces the
 * same composition: `/lab` paints this as a stepped poster that restarts from
 * zero on every palette change and every resize, and a `Math.random()` here
 * would reshuffle the grid under you mid-comparison — exactly when you are
 * trying to judge one theme against another.
 */
import type { HeroFrame, Treatment } from "../types";

export type SlabOptions = {
  /** Cell edge in CSS px. Blocks snap to this and never between it. */
  spacing: number;
  /** Seconds a composition holds before it jumps to the next one. */
  beat: number;
  /** Fraction of cells lit on any given beat, 0..1. */
  fill: number;
  /** Whether a block may span two cells on one axis. */
  spans: boolean;
  /**
   * Multiplies the alpha every block is drawn at, 0..1.
   *
   * A knob rather than a constant because this is the one thing about slab
   * that has to be tunable per theme. The whole composition changes on the
   * beat, so unlike a continuous treatment its contrast decides not how
   * strong it looks but how hard the jump is to sit in front of.
   */
  intensity: number;
};

/**
 * A 32-bit integer hash, so "is this cell lit on this beat" is a pure
 * function of (col, row, step) rather than of when the engine started.
 */
function hash(col: number, row: number, step: number): number {
  let h = (col * 374761393 + row * 668265263 + step * 2246822519) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const slab: Treatment<SlabOptions> = {
  id: "slab",
  label: "Slab",
  blurb:
    "Hard-edged blocks snapping to a grid and jumping on a beat — no blur, no falloff, no easing.",

  defaults: { spacing: 64, beat: 0.5, fill: 0.16, spans: true, intensity: 1 },

  create({ spacing, beat, fill, spans, intensity }) {
    return {
      draw({ ctx, width, height, time, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);

        /**
         * `source-over` on light, `lighter` on dark — and never `multiply`,
         * which is what aurora uses on light backdrops. Multiplying softens
         * every overlap into a third tone, and the whole point of this
         * treatment is that an edge is an edge.
         */
        ctx.globalCompositeOperation = palette.isDark
          ? "lighter"
          : "source-over";

        /**
         * The grid is capped to a minimum number of columns rather than held
         * at a flat pixel size. At 64px a hero gets a dozen columns and a
         * `/lab` thumbnail gets two — so the poster meant to preview the hero
         * showed one rectangle in a corner and looked broken. Taking the
         * smaller of the two keeps the composition recognisable at any size
         * without turning the hero into a chessboard.
         */
        const cell = Math.min(spacing, width / 6, height / 4);
        const cols = Math.ceil(width / cell);
        const rows = Math.ceil(height / cell);
        const step = Math.floor(time / beat);

        for (let row = 0; row < rows; row += 1) {
          for (let col = 0; col < cols; col += 1) {
            /**
             * The pointer raises the fill rate near it rather than lighting
             * a cell outright, so blocks still appear and disappear on the
             * beat. Lighting them directly would give a soft halo tracking
             * the mouse, which is every other treatment's idea and the
             * opposite of this one's.
             */
            const cx = (col + 0.5) * cell;
            const cy = (row + 0.5) * cell;
            const near = Math.max(
              0,
              1 - Math.hypot(cx - pointer.x, cy - pointer.y) / (cell * 4)
            );
            const roll = hash(col, row, step);
            if (roll > fill + near * near * pointer.strength * 0.5) continue;

            // Re-use the same roll for the block's own decisions, so a cell
            // needs one hash rather than three.
            const wide = spans && roll < fill * 0.3;
            const tall = spans && roll > fill * 0.8;

            const inks = [palette.ink[0], palette.ink[1], palette.ink[2]];
            ctx.fillStyle = inks[Math.floor(roll * 997) % 3];
            ctx.globalAlpha = (palette.isDark ? 0.5 : 0.42) * intensity;
            ctx.fillRect(
              col * cell,
              row * cell,
              cell * (wide ? 2 : 1),
              cell * (tall ? 2 : 1)
            );
          }
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
    };
  },
};
