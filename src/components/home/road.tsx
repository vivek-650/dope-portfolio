"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ROAD, type Stop } from "@/data/story";

function Stone({ cap, place, hindi }: Pick<Stop, "cap" | "place" | "hindi">) {
  return (
    <div className="stone" aria-hidden>
      <b>{cap}</b>
      {hindi && <span className="hindi">{hindi}</span>}
      <span>{place}</span>
    </div>
  );
}

/** Small things standing at the roadside. Drawn, not decorated. */
function Prop({ kind }: { kind: Stop["prop"] }) {
  if (kind === "books")
    return (
      <div className="prop books" aria-hidden>
        {["2022", "2023", "2024", "2025"].map((y) => (
          <i key={y}>{y}</i>
        ))}
      </div>
    );
  if (kind === "blocks")
    return (
      <div className="prop blocks" aria-hidden>
        <i className="b-button">Button</i>
        <i className="b-field">Your name</i>
        <i className="b-switch" />
        <i className="b-check" />
      </div>
    );
  if (kind === "doors")
    return (
      <div className="prop doors">
        {["Admin", "Client", "Partner"].map((d) => (
          <button type="button" key={d} aria-label={`${d} door`}>
            <span>{d}</span>
          </button>
        ))}
      </div>
    );
  if (kind === "stars")
    return (
      <svg className="prop stars" viewBox="0 0 420 200" aria-hidden>
        <path d="M20 150 96 92l74 34 62-78 86 26 74-54M170 126l54 48" pathLength={1} />
        {[[20, 150, 4], [96, 92, 6], [170, 126, 4], [232, 48, 8], [318, 74, 5], [392, 20, 6], [224, 174, 4]].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} style={{ animationDelay: `${i * -0.7}s` }} />
        ))}
      </svg>
    );
  return null;
}

export default function Road() {
  const wrap = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const calm = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start start", "end end"] });
  const soft = useSpring(scrollYProgress, calm ? { stiffness: 2000, damping: 200 } : { stiffness: 170, damping: 34, mass: 0.5 });
  const x = useTransform(soft, (p) => -p * run);
  const hills = useTransform(soft, (p) => -p * run * 0.35);

  useEffect(() => {
    const size = () => setRun(Math.max(0, track.current!.scrollWidth - innerWidth));
    size();
    const watch = new ResizeObserver(size);
    watch.observe(track.current!);
    addEventListener("resize", size);
    return () => {
      watch.disconnect();
      removeEventListener("resize", size);
    };
  }, []);

  // Tells the little man which milestone he is next to.
  useMotionValueEvent(x, "change", (v) => {
    const his = innerWidth * 0.42;
    const stops = track.current!.querySelectorAll<HTMLElement>("[data-stop]");
    let at = 0;
    stops.forEach((s, i) => {
      if (s.offsetLeft + v < his) at = i;
    });
    line.current!.dataset.stop = String(at);
  });

  return (
    <section ref={wrap} id="story" className="road" data-scene="road" style={{ height: `calc(${Math.round(run * 0.95)}px + 100svh)` }} aria-label="How I got here">
      <div className="road-pin">
        <motion.svg className="hills" style={{ x: hills }} viewBox="0 0 3200 300" preserveAspectRatio="none" aria-hidden>
          <path d="M0 300V190c180-60 300-110 460-60s240 70 420 10 300-120 520-50 330 90 520 30 280-90 500-20 360 70 780 0v200z" />
          <path d="M0 300V240c220-50 420-70 620-30s380 50 620 0 420-50 640 0 420 50 640 0 420-40 680 10v80z" />
        </motion.svg>
        <motion.div ref={track} className="road-track" style={{ x }}>
          {ROAD.map((s, i) => (
            <article key={s.place} className="stop" data-stop={i}>
              <div className="stop-say">
                <h2>{s.title}</h2>
                <p>{s.body}</p>
              </div>
              <div className="stop-side">
                <Stone {...s} />
                <Prop kind={s.prop} />
              </div>
            </article>
          ))}
          <div className="stop stop-last" data-stop={ROAD.length} aria-hidden>
            <Stone cap="Now" place="Lumos Logic" />
          </div>
        </motion.div>
        <div ref={line} className="floor road-line" data-perch="road" data-at="0.34" />
        <motion.div className="road-dash" style={{ backgroundPositionX: x }} aria-hidden />
      </div>
    </section>
  );
}
