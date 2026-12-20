/**
 * "Daylight" — sun through a window onto a plaster wall, written for `linen`.
 *
 * The wall is one wash colour. Six panes of light in the other lie across it on
 * a slant, soft-edged, and drift a few pixels as if the afternoon were moving.
 */
import type { HeroFrame, Treatment } from "../types";

export type DaylightOptions = {
  /** Multiplies the drift. */
  speed: number;
  /** Softness of each pane's edge, in CSS px. */
  blur: number;
  /** Strength of the light on the wall, 0..1. */
  light: number;
  /** Opacity of the wall itself, 0..1. */
  wall: number;
};

export const daylight: Treatment<DaylightOptions> = {
  id: "daylight",
  label: "Daylight",
  blurb: "Window light lying across a plaster wall, moving as slowly as a day.",

  defaults: { speed: 1, blur: 34, light: 0.85, wall: 0.8 },

  washOnly: true,

  create({ speed, blur, light, wall }) {
    return {
      draw({ ctx, width, height, time, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);

        const [plaster, sun] = palette.wash.map(
          ([r, g, b]) =>
            (alpha: number) =>
              `rgb(${r} ${g} ${b} / ${alpha})`
        );

        ctx.fillStyle = plaster(wall);
        ctx.fillRect(0, 0, width, height);

        /* On a phone the window has the whole wall; wider, it keeps to the
           right, away from where the headline starts. */
        const wide = width >= 900;
        const unit = Math.min(width, height * 1.3);
        const paneW = unit * (wide ? 0.17 : 0.3);
        const paneH = height * 0.3;
        const gap = paneW * 0.16;
        /** How far the top of the window leans, per px of height. */
        const slant = 0.42;

        const t = time * speed;
        const x0 =
          width * (wide ? 0.54 : 0.14) +
          Math.sin(t * 0.07) * 36 +
          ((pointer.x - width / 2) / width) * 20 * pointer.strength;
        const y0 = height * 0.12 + Math.cos(t * 0.05) * 14;

        /**
         * The soft edge is a shadow: the shape is drawn off the canvas and
         * only its blurred shadow lands on it. `ctx.filter` would be shorter
         * and is missing from Safari. Shadow distances are in device pixels
         * and ignore the transform, hence the scale.
         */
        const scale = ctx.getTransform().a;
        const away = width * 3;
        ctx.save();
        ctx.shadowOffsetX = away * scale;
        ctx.shadowBlur = blur * scale;
        ctx.fillStyle = "#000";

        for (let row = 0; row < 2; row += 1) {
          for (let col = 0; col < 3; col += 1) {
            const top = y0 + row * (paneH + gap);
            const bottom = top + paneH;
            const left = x0 + col * (paneW + gap);
            const shift = (y: number) => (height - y) * slant - away;

            /* Fainter further from the glass, and a cloud passing slowly. */
            const cloud = 0.92 + 0.08 * Math.sin(t * 0.23 + col * 0.6);
            ctx.shadowColor = sun(light * cloud * (1 - row * 0.3));

            ctx.beginPath();
            ctx.moveTo(left + shift(top) - height * 0.2, top);
            ctx.lineTo(left + paneW + shift(top) - height * 0.2, top);
            ctx.lineTo(left + paneW + shift(bottom) - height * 0.2, bottom);
            ctx.lineTo(left + shift(bottom) - height * 0.2, bottom);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      },
    };
  },
};
