/**
 * "Rays" — a slow sunburst, written for `solar`.
 *
 * Wedges fanning from an origin held off-canvas, rotating slowly enough that
 * you notice it has moved rather than watching it move. The origin sits
 * outside the frame on purpose: a visible centre makes it a pinwheel, and the
 * light should look like it comes from somewhere else.
 *
 * Nothing here is warm. The warmth belongs to the solar tokens, and this has
 * to stay deliberate under `terminal` too — which is the whole reason colour
 * never appears in a treatment's options.
 */
import type { HeroFrame, Treatment } from "../types";

export type RaysOptions = {
  /** How many wedges fan from the origin. */
  spokes: number;
  /** Turns per second. Small: 0.02 is already visible over a few seconds. */
  speed: number;
  /** Wedge width as a fraction of its share of the circle, 0..1. */
  width: number;
  /** Origin as a fraction of the canvas; outside 0..1 puts it off-frame. */
  originX: number;
  originY: number;
  /** How far a wedge reaches, as a multiple of the canvas diagonal. */
  reach: number;
};

export const rays: Treatment<RaysOptions> = {
  id: "rays",
  label: "Rays",
  blurb:
    "A slow sunburst from an off-canvas origin — long wedges, low contrast, barely moving.",

  defaults: {
    spokes: 11,
    speed: 0.012,
    width: 0.45,
    originX: -0.15,
    originY: -0.25,
    reach: 1.6,
  },

  create({ spokes, speed, width: wedgeWidth, originX, originY, reach }) {
    return {
      draw({ ctx, width, height, time, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);

        ctx.globalCompositeOperation = palette.isDark ? "lighter" : "multiply";

        /**
         * The origin is the one thing worth attaching to the pointer here:
         * these are rays from a light source, so moving the source is the
         * only response that means anything. It leans toward the pointer
         * rather than sitting on it, because an origin dragged inside the
         * frame turns the sunburst into a pinwheel — the same reason the
         * default puts it off-canvas.
         */
        const restX = width * originX;
        const restY = height * originY;
        const lean = pointer.strength * 0.4;
        const ox = restX + (pointer.x - restX) * lean;
        const oy = restY + (pointer.y - restY) * lean;
        const radius = Math.hypot(width, height) * reach;
        const slice = (Math.PI * 2) / spokes;
        const spin = time * speed * Math.PI * 2;

        for (let i = 0; i < spokes; i += 1) {
          const centre = spin + i * slice;
          const half = (slice * wedgeWidth) / 2;

          /**
           * A gradient along the wedge rather than a flat fill, so a ray
           * fades out instead of ending at a hard arc the eye reads as a
           * circle. Transparent at both ends: the origin is off-canvas but
           * the wedges still should not all be brightest at the same corner.
           */
          const gradient = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius);
          gradient.addColorStop(0, "transparent");
          gradient.addColorStop(
            0.35,
            i % 3 === 0 ? palette.ink[0] : palette.glow
          );
          gradient.addColorStop(1, "transparent");

          ctx.globalAlpha = palette.isDark ? 0.5 : 0.55;
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.arc(ox, oy, radius, centre - half, centre + half);
          ctx.closePath();
          ctx.fill();
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
    };
  },
};
