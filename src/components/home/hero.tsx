"use client";

import Elastic from "./elastic";

export default function Hero() {
  return (
    <section className="hero" data-scene="hero" id="top">
      <div className="hero-say">
        <p className="lede">I make software, then keep playing with it until it feels right.</p>
        <div className="hero-now">
          <p>
            By day I&apos;m at <a href="#lumos">Lumos Logic</a>, teaching a phone to answer without the awkward pause.
          </p>
          <p>
            By night I build <a href="#things">ViralStrips</a>, a video editor you talk to. Then one last match of <a href="#games">BGMI</a>.
          </p>
        </div>
      </div>
      <h1 className="sr-only">Vivek Anand</h1>
      <div className="hero-name" aria-hidden>
        <Elastic text="Vivek Anand" className="one-line" />
        <Elastic text="Vivek" className="two-line" />
        <Elastic text="Anand" className="two-line" />
      </div>
      <div className="floor" data-perch="hero" data-at="0.7" data-scale="1.16" />
      <div className="under-floor">
        <span>Dumka, Jharkhand</span>
        <a href="#story">Scroll, and he&apos;ll walk you through it</a>
      </div>
    </section>
  );
}
