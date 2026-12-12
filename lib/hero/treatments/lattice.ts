/**
 * "Lattice" — a dot grid rippled by two travelling waves.
 *
 * The most structural of the three, and the one that shows the *expression*
 * axis as much as the colour one: the grid is drawn with
 * `--cmp-hero-stroke-width`, which is a hairline in `violet` and three times
 * that in `brutalist`, so the same geometry reads soft or hard depending on
 * nothing but the theme.
 *
 * Cleared and redrawn every frame — no trails — which keeps it cheap: the
 * whole treatment is a double loop over at most a few hundred nodes.
 */
import type { HeroFrame, Treatment } from "../types";

export type LatticeOptions = {
  /** CSS px between nodes. Larger reads as architecture, smaller as texture. */
  spacing: number;
  /** How far a node may be pushed from its cell, in CSS px. */
  amplitude: number;
  /** Multiplies both wave speeds; the ratio between them is fixed. */
  speed: number;
  /** Displacement above which a node switches to the third ink. 0..1. */
  crest: number;
};

export const lattice: Treatment<LatticeOptions> = {
  id: "lattice",
  label: "Lattice",
  blurb:
    "A dot grid displaced by two travelling waves, linked with the theme's own stroke width.",

  defaults: { spacing: 54, amplitude: 11, speed: 1, crest: 0.72 },

  create({ spacing, amplitude, speed, crest }) {
    return {
      draw({ ctx, width, height, time, pointer, palette }: HeroFrame) {
        ctx.clearRect(0, 0, width, height);

        const cols = Math.ceil(width / spacing) + 1;
        const rows = Math.ceil(height / spacing) + 1;
        const offsetX = (width - (cols - 1) * spacing) / 2;
        const offsetY = (height - (rows - 1) * spacing) / 2;

        ctx.lineWidth = palette.strokeWidth;
        ctx.lineCap = "round";

        /** Row by row, so each row's links can be a single path. */
        for (let row = 0; row < rows; row += 1) {
          let previous: { x: number; y: number; a: number } | null = null;

          for (let col = 0; col < cols; col += 1) {
            const baseX = offsetX + col * spacing;
            const baseY = offsetY + row * spacing;

            // Two waves at different speeds and angles: where they agree the
            // grid bulges, where they cancel it sits still.
            const a =
              Math.sin(baseX * 0.012 + time * 0.9 * speed) *
              Math.cos(baseY * 0.014 - time * 0.6 * speed);
            const b = Math.sin((baseX + baseY) * 0.006 + time * 0.35 * speed);
            const amount = (a + b) / 2;

            /**
             * A local bulge, falling off over roughly three cells. Nodes are
             * pushed *away* from the pointer, so the grid opens around it
             * like something being leaned on rather than closing on it —
             * and the falloff is what keeps this a disturbance in a grid
             * instead of a cursor with a grid attached.
             */
            const dx = baseX - pointer.x;
            const dy = baseY - pointer.y;
            const reach = spacing * 3;
            const near = Math.max(0, 1 - Math.hypot(dx, dy) / reach);
            const push = near * near * pointer.strength * amplitude * 2.2;
            const dist = Math.hypot(dx, dy) || 1;

            const x = baseX + amount * amplitude + (dx / dist) * push;
            const y = baseY + b * amplitude + (dy / dist) * push;
            const strength = Math.min(1, Math.abs(amount) + near * near);

            if (previous) {
              ctx.globalAlpha = 0.18 + strength * 0.35;
              ctx.strokeStyle = palette.grid;
              ctx.beginPath();
              ctx.moveTo(previous.x, previous.y);
              ctx.lineTo(x, y);
              ctx.stroke();
            }

            ctx.globalAlpha = 0.35 + strength * 0.65;
            // The third ink only appears on the crests, so the accent reads as
            // an event rather than as a colour the grid is painted in.
            ctx.fillStyle =
              strength > crest
                ? palette.ink[2]
                : palette.ink[(row + col) % 2 === 0 ? 0 : 1];
            ctx.beginPath();
            ctx.arc(x, y, 1 + strength * 2.4, 0, Math.PI * 2);
            ctx.fill();

            previous = { x, y, a: amount };
          }
        }

        ctx.globalAlpha = 1;
      },
    };
  },
};
