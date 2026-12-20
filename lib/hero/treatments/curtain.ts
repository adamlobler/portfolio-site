/**
 * "Curtain" — tall soft columns of light over a two-tone wash, written for
 * `meridian`.
 *
 * Two layers. A vertical wash runs from one ink at the top to another at the
 * floor, and columns with no hard edge drift sideways across it, each
 * breathing at its own rate so the spacing never settles into stripes.
 */
import type { HeroFrame, Treatment } from "../types";

export type CurtainOptions = {
  /** How many columns stand across the field. */
  columns: number;
  /** Multiplies every drift and breath rate. */
  speed: number;
  /** Column width as a multiple of its share of the canvas. */
  width: number;
  /** How far a column wanders, as a multiple of its share. */
  sway: number;
  /** Opacity of the wash behind the columns, 0..1. */
  wash: number;
};

export const curtain: Treatment<CurtainOptions> = {
  id: "curtain",
  label: "Curtain",
  blurb:
    "Soft vertical columns drifting over a two-tone wash, like light through a tall fold.",

  defaults: { columns: 7, speed: 1, width: 1.6, sway: 0.6, wash: 0.9 },

  washOnly: true,

  create({ columns, speed, width: spread, sway, wash }) {
    return {
      draw({ ctx, width, height, time, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);

        const [top, floor] = palette.wash.map(
          ([r, g, b]) =>
            (alpha: number) =>
              `rgb(${r} ${g} ${b} / ${alpha})`
        );

        const backdrop = ctx.createLinearGradient(0, 0, 0, height);
        backdrop.addColorStop(0, top(1));
        backdrop.addColorStop(0.45, top(1));
        backdrop.addColorStop(1, floor(1));
        ctx.globalAlpha = wash;
        ctx.fillStyle = backdrop;
        ctx.fillRect(0, 0, width, height);

        /* Laid over the wash, never added to it: adding blue to green heads
           for grey, and a mix of the two stays inside the contrast bound. A
           wash too strong to read text on is multiplied on light pages. */
        ctx.globalCompositeOperation =
          palette.isDark || palette.washSafe ? "source-over" : "multiply";

        const share = width / columns;

        for (let i = 0; i < columns; i += 1) {
          /** Golden-angle phases, so neighbours never move in step. */
          const phase = i * 2.39996;
          const t = time * speed;
          const rest = share * (i + 0.5);
          let x = rest + Math.sin(t * 0.13 + phase) * share * sway;

          /** Columns near the pointer part around it. */
          const offset = (x - pointer.x) / (share * 1.5);
          x +=
            offset *
            Math.exp(-offset * offset) *
            share *
            pointer.strength *
            0.9;

          const half =
            (share * spread * (0.75 + 0.25 * Math.sin(t * 0.21 + phase))) / 2;

          const column = ctx.createLinearGradient(x - half, 0, x + half, 0);
          const ink = i % 2 === 0 ? floor : top;
          column.addColorStop(0, ink(0));
          column.addColorStop(0.5, ink(1));
          column.addColorStop(1, ink(0));

          const breath = 0.5 + 0.5 * Math.sin(t * 0.17 + phase * 1.7);
          ctx.globalAlpha =
            (palette.isDark ? 0.25 : 0.14) +
            breath * (palette.isDark ? 0.45 : 0.2);
          ctx.fillStyle = column;
          ctx.fillRect(x - half, 0, half * 2, height);
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
    };
  },
};
