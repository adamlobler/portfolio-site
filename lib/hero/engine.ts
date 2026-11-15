/**
 * The canvas engine: one rAF loop, one canvas, one treatment.
 *
 * Everything the hero promises about cost lives here rather than in the three
 * treatments, so a new treatment cannot forget any of it:
 *
 *   - **DPR capped at 1.5.** A 3x backing store on a phone is nine times the
 *     fill rate for a blurred gradient nobody inspects.
 *   - **Paused off-screen.** An `IntersectionObserver` cancels the loop when
 *     the hero scrolls away and restarts it (with the clock rebased, so
 *     nothing jumps) when it comes back.
 *   - **Paused when the tab is hidden**, which `requestAnimationFrame` mostly
 *     does on its own but not on every engine.
 *   - **One loop.** `/lab` runs three treatments at once by giving each its
 *     own engine; the homepage runs exactly one.
 *   - **A contrast ceiling.** The finished frame's alpha is scaled to
 *     `palette.maxInkAlpha` before it reaches the screen, so the headline in
 *     front of it keeps its contrast no matter what the treatment painted.
 *     Here rather than in the treatments for the same reason as the rest: a
 *     new treatment cannot forget what it never had to remember.
 *
 * `dt` is clamped to 50ms: after a pause, a treatment integrating velocity
 * would otherwise advance a full second in a single step.
 */
import type { HeroPalette, Treatment, TreatmentOptions } from "./types";

const MAX_DPR = 1.5;
const MAX_DT = 0.05;

export type EngineStats = {
  /** Smoothed frames per second. */
  fps: number;
  /** Smoothed milliseconds spent inside `draw`, i.e. our share of the frame. */
  frameMs: number;
};

export type Engine = {
  /** Swap the palette in without restarting the treatment. */
  setPalette(palette: HeroPalette): void;
  /** Turn the loop on or off; ANDed with on-screen and tab-visible. */
  setActive(active: boolean): void;
  destroy(): void;
};

export type EngineOptions = {
  canvas: HTMLCanvasElement;
  treatment: Treatment;
  /**
   * The treatment's knobs, already merged with its defaults. The engine does
   * no merging of its own: a half-filled object here would be a treatment
   * reading `undefined` as a number, which canvas turns into a silently blank
   * frame rather than an error.
   */
  options?: TreatmentOptions;
  palette: HeroPalette;
  /** Called once, after the first frame has been painted. */
  onFirstFrame?: () => void;
  /** Called roughly twice a second, for `/lab`'s readout. */
  onStats?: (stats: EngineStats) => void;
  /**
   * Whether the loop may run at all, ANDed with on-screen and tab-visible.
   * `/lab`'s theme matrix keeps one row of treatments live and the rest as
   * posters, because forty-two rAF loops is not a bench, it is a stall.
   */
  active?: boolean;
  /**
   * Paint a fixed number of fixed-length steps and stop, instead of looping.
   *
   * Stepped rather than one frame at a chosen `time`, because a treatment may
   * carry state between frames — `scanline`'s row buffer, `drift`'s trails —
   * and a single frame at t=2.5 shows an empty buffer rather than the
   * treatment. Fixed steps also make a poster reproducible, which is the
   * whole point of a comparison grid: two cells that differ should differ
   * because of their theme, not because of when they mounted.
   */
  poster?: { steps: number; dt: number };
};

export function createEngine({
  canvas,
  treatment,
  options,
  palette,
  onFirstFrame,
  onStats,
  active = true,
  poster,
}: EngineOptions): Engine {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx)
    return { setPalette: () => {}, setActive: () => {}, destroy: () => {} };

  const renderer = treatment.create(options ?? treatment.defaults);
  let current = palette;
  let width = 0;
  let height = 0;
  let frame = 0;
  let running = false;
  let destroyed = false;
  let visible = false;
  let start = 0;
  let last = 0;
  let fps = 0;
  let frameMs = 0;
  let statsAt = 0;
  let painted = false;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const next = {
      w: Math.max(1, Math.round(rect.width)),
      h: Math.max(1, Math.round(rect.height)),
    };
    if (next.w === width && next.h === height) return;
    width = next.w;
    height = next.h;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    /**
     * Hand the treatments the CSS size the backing store *actually* is, not
     * the one it was rounded from. At a fractional ratio `round(w * dpr)` can
     * be half a device pixel wider than `w * dpr`, and a treatment clearing
     * `0..w` then leaves that last column untouched. For a treatment that
     * composites with `lighter` that column is not a cosmetic seam: nothing
     * ever clears it, so every frame adds to it until it saturates — which is
     * how a one-pixel rounding error turned into a bright edge on all six
     * dark themes, and into the one place the contrast ceiling could not hold.
     */
    width = canvas.width / dpr;
    height = canvas.height / dpr;
    // Treatments draw in CSS pixels and never see the ratio.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderer.resize?.(width, height);
    // A poster is a one-shot, so a resize has to redraw it or the cell keeps
    // a bitmap scaled for the old box.
    if (poster) renderPoster();
  };

  /**
   * Scale the whole frame's alpha down to the ceiling the palette carries.
   *
   * `destination-out` multiplies what is already on the canvas by one minus
   * the alpha it is drawn with, so one fill does it in a single pass and the
   * treatment never sees it. Scaling alpha rather than veiling in `bg` is what
   * keeps the static gradient underneath visible — the hero stays a canvas
   * over a gradient instead of becoming a flat field, and every pixel ends up
   * a bounded distance from a backdrop the token gate has already scored.
   *
   * Because this exists, a treatment should paint at the strength it wants
   * and let the ceiling take it back. Every treatment used to hold itself to
   * roughly half its dark-mode alpha on light backdrops, on the assumption
   * that light needed protecting — but the ceiling is *higher* in light
   * (0.56-0.71 across the six themes, against 0.44-0.61 in dark), because the
   * headline is dark text with more room to spare. So the self-limiting was
   * not protecting anything; it was only making light mode faint, and
   * doing it in six places that could each drift from the gate.
   */
  const clampInk = () => {
    const ceiling = current.maxInkAlpha;
    if (!(ceiling < 1)) return;
    ctx.save();
    /**
     * In device pixels, not CSS ones. `canvas.width` is `round(width * dpr)`,
     * so at a fractional ratio the backing store is up to half a pixel wider
     * than `width * dpr` — and a fill in CSS pixels leaves that last column
     * antialiased at 50%, i.e. only half clamped. It is one column at the far
     * edge and it still broke the invariant, which is the kind of thing a
     * guarantee is supposed to not have.
     */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1 - ceiling;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  };

  const paint = (now: number) => {
    const dt = last === 0 ? 1 / 60 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    const began = performance.now();
    renderer.draw({
      ctx,
      width,
      height,
      time: (now - start) / 1000,
      dt,
      palette: current,
    });
    clampInk();
    const cost = performance.now() - began;

    // Exponential smoothing: a readout that twitches is unreadable.
    frameMs = frameMs === 0 ? cost : frameMs * 0.9 + cost * 0.1;
    if (dt > 0) fps = fps === 0 ? 1 / dt : fps * 0.9 + (1 / dt) * 0.1;
    if (onStats && now - statsAt > 500) {
      statsAt = now;
      onStats({ fps, frameMs });
    }

    if (!painted) {
      painted = true;
      onFirstFrame?.();
    }
  };

  const loop = (now: number) => {
    if (!running) return;
    paint(now);
    frame = requestAnimationFrame(loop);
  };

  const run = () => {
    if (running || destroyed) return;
    running = true;
    // Rebase the clock so a treatment resumes where it paused.
    const now = performance.now();
    start = start === 0 ? now : now - (last - start);
    last = 0;
    frame = requestAnimationFrame(loop);
  };

  const stop = () => {
    running = false;
    cancelAnimationFrame(frame);
  };

  /**
   * A poster: step the treatment forward from zero and leave the result on
   * the canvas. No rAF is installed and the bitmap persists, so an inactive
   * cell costs nothing at all once painted.
   */
  const renderPoster = () => {
    if (destroyed || !poster || width === 0 || height === 0) return;
    for (let i = 0; i < poster.steps; i += 1) {
      renderer.draw({
        ctx,
        width,
        height,
        time: i * poster.dt,
        dt: poster.dt,
        palette: current,
      });
    }
    clampInk();
    if (!painted) {
      painted = true;
      onFirstFrame?.();
    }
  };

  const sync = () => {
    if (poster) {
      renderPoster();
      return;
    }
    if (active && visible && !document.hidden) run();
    else stop();
  };

  resize();

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      sync();
    },
    { rootMargin: "100px" }
  );
  intersectionObserver.observe(canvas);

  document.addEventListener("visibilitychange", sync);

  sync();

  return {
    setPalette(next) {
      current = next;
      // A poster has no loop to pick the new colours up, so it repaints.
      if (poster) renderPoster();
    },
    setActive(next) {
      active = next;
      sync();
    },
    destroy() {
      destroyed = true;
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", sync);
    },
  };
}
