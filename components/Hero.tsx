import HeroBackdrop from "./hero/HeroBackdrop";
import Button from "./ui/Button";

/**
 * A server component. The headline, the CTAs and the backdrop gradient are
 * plain HTML in the statically generated page; the only thing that crosses to
 * the client is the canvas, and it crosses late.
 *
 * What this replaced: a hosted Spline scene — a three.js runtime, a WASM
 * module and a remote `.splinecode` — that painted on a *transparent* canvas,
 * so the hero needed a dark placeholder underneath and a `text-white`
 * headline on top of it, in every theme. The canvas here is transparent too,
 * but it sits on `--cmp-hero-bg`, which is a real surface token: the hero is
 * finally light in the light themes, and its text is `content.primary` like
 * every other heading on the site.
 */
const Hero = () => {
  return (
    <section className="hero">
      {/**
       * Order matters: the gradient is first and is never conditional, so it
       * is what paints on the first frame, what a reduced-motion visitor
       * keeps, and what is there with JS off. The canvas fades in over it.
       */}
      <div className="hero__backdrop" aria-hidden="true" />
      <HeroBackdrop />

      <div className="hero__content">
        {/**
         * This was "Reshape digital products together!" — the site's single
         * most weighted element, saying nothing a person would ever search
         * for. The subtitle below it is new text above the fold, and it is
         * where the name, the role and the specialty live: the hero was a
         * heading and two buttons before it.
         */}
        <h1 className="hero-reveal hero__title">
          Design systems for products that need to scale
        </h1>

        <p className="hero-reveal hero-reveal--mid hero__subtitle">
          I&apos;m Adam Lobler, a product designer with 5+ years building design
          systems for companies from startups to enterprises.
        </p>

        <div className="hero-reveal hero-reveal--late hero__actions">
          <Button href="/contact">Get in touch!</Button>
          <Button href="/works" variant="secondary">
            Discover projects
          </Button>
        </div>
      </div>
    </section>
  );
};

export default Hero;
