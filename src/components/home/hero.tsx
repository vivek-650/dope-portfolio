"use client";

import Link from "next/link";
import Elastic from "./elastic";

export default function Hero() {
  return (
    <section className="hero" data-scene="hero" id="top">
      <div className="hero-say">
        <h1>
          I love building systems. <em>And owning every decision.</em>
        </h1>
        <p className="sub">I&apos;m Vivek. I design, build and sell my own products, and I know what every part of them is there for.</p>
        <div className="hero-do">
          <Link className="btn" href="#things">
            See what I&apos;ve built
          </Link>
          <Link className="btn btn-quiet" href="#story">
            Walk with me
          </Link>
        </div>
      </div>
      <div className="hero-name" aria-hidden>
        <Elastic text="Vivek Anand" className="one-line" />
        <Elastic text="Vivek" className="two-line" />
        <Elastic text="Anand" className="two-line" />
      </div>
      <div className="floor" data-perch="hero" data-at="0.7" data-scale="1.16" />
    </section>
  );
}
