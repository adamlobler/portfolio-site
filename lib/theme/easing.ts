/**
 * Reading the motion tokens from the cascade, so JS-driven motion runs on the
 * same curve and the same duration as CSS-driven motion.
 *
 * The alternative — hand-rolling an ease in the animation code — would mean
 * the token figure's curves moved on one curve while everything around them
 * moved on another, and changing `--prim-easing-standard` would silently fix
 * only half the page. That is exactly the drift the token pipeline exists to
 * prevent, so it is worth the twenty lines of solver.
 */

export type Easing = (t: number) => number;

const CUBIC = /cubic-bezier\(([^)]+)\)/;

/** One axis of a cubic Bézier with implicit endpoints at 0 and 1. */
const axis = (t: number, a: number, b: number) => {
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
};

const slope = (t: number, a: number, b: number) => {
  const u = 1 - t;
  return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b);
};

/**
 * `cubic-bezier(x1, y1, x2, y2)` as a function of progress.
 *
 * CSS gives the curve as a shape, but an animation needs `y` for a given `x`,
 * and the curve is only parametric — so each sample solves for the parameter
 * first. Newton converges in a few steps on these curves; the bisection
 * fallback covers the near-flat starts (`x1 = 0`) where its slope vanishes.
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): Easing {
  if (x1 === y1 && x2 === y2) return (t) => t;

  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;

    let guess = t;
    for (let i = 0; i < 6; i++) {
      const error = axis(guess, x1, x2) - t;
      if (Math.abs(error) < 1e-5) return axis(guess, y1, y2);
      const d = slope(guess, x1, x2);
      if (Math.abs(d) < 1e-6) break;
      guess -= error / d;
    }

    let low = 0;
    let high = 1;
    guess = t;
    for (let i = 0; i < 20; i++) {
      const value = axis(guess, x1, x2);
      if (Math.abs(value - t) < 1e-5) break;
      if (value > t) high = guess;
      else low = guess;
      guess = (low + high) / 2;
    }
    return axis(guess, y1, y2);
  };
}

export const linear: Easing = (t) => t;

/** `cubic-bezier(0.2, 0, 0, 1)` or `linear`; anything else falls back. */
export function parseEasing(value: string): Easing {
  const match = CUBIC.exec(value);
  if (!match) return linear;
  const parts = match[1].split(",").map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some(Number.isNaN)) return linear;
  return cubicBezier(parts[0], parts[1], parts[2], parts[3]);
}

/** `240ms` or `0.24s` → 240. */
export function parseDuration(value: string): number {
  const text = value.trim();
  const amount = Number.parseFloat(text);
  if (Number.isNaN(amount)) return 0;
  return text.endsWith("ms") ? amount : amount * 1000;
}

/**
 * The motion tokens as numbers, read off an element in the live cascade. Read
 * at the moment the animation starts rather than cached, because the theme
 * axis can change the expression tokens underneath it.
 */
export function motionFrom(element: Element | null): {
  duration: number;
  ease: Easing;
} {
  if (!element) return { duration: 0, ease: linear };
  const style = getComputedStyle(element);
  return {
    duration: parseDuration(
      style.getPropertyValue("--sem-motion-duration-medium")
    ),
    ease: parseEasing(style.getPropertyValue("--sem-motion-ease-standard")),
  };
}
