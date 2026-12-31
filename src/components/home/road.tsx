"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ROAD, type Stop } from "@/data/story";

const SIZE = { books: [546, 367], diya: [505, 429], controls: [771, 299] } as const;

const DOORS = ["Admin", "Client", "Partner"];

/** Real things standing at the roadside. Rendered by tools/props. */
function Prop({ kind }: { kind: Stop["prop"] }) {
  if (!kind) return null;
  if (kind === "doors")
    return (
      <div className="prop doors">
        <Image src="/real/doorways.webp" alt="" width={1260} height={700} />
        {DOORS.map((d, i) => (
          <button type="button" key={d} aria-label={`Open the ${d.toLowerCase()} door`} style={{ left: `${5.25 + i * 32.98}%` }}>
            <Image src={`/real/door${d}.webp`} alt="" width={246} height={560} />
          </button>
        ))}
      </div>
    );
  const [w, h] = SIZE[kind];
  return <Image className={`prop prop-${kind}`} src={`/real/${kind}.webp`} alt="" width={w} height={h} />;
}

export default function Road() {
  const wrap = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const land = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [far, setFar] = useState(0);
  const calm = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start start", "end end"] });
  const soft = useSpring(scrollYProgress, calm ? { stiffness: 2000, damping: 200 } : { stiffness: 170, damping: 34, mass: 0.5 });
  const x = useTransform(soft, (p) => -p * run);
  const horizon = useTransform(soft, (p) => -p * far);

  useEffect(() => {
    const size = () => {
      const wide = card.current!.clientWidth;
      const run = Math.max(0, track.current!.scrollWidth - wide);
      setRun(run);
      setFar(Math.max(0, Math.min(run * 0.34, land.current!.clientWidth - wide)));
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(track.current!);
    watch.observe(card.current!);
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
    <section ref={wrap} id="story" className="road" data-scene="road" style={{ height: `calc(${Math.round(run * 0.95)}px + 100svh)` }} aria-label="How I think, one milestone at a time">
      <div className="road-pin">
        <div className="road-card" ref={card}>
          <motion.div ref={land} className="road-land" style={{ x: horizon }} aria-hidden />
          <motion.div ref={track} className="road-track" style={{ x }}>
            {ROAD.map((s, i) => (
              <article key={s.place} className="stop" data-stop={i}>
                <div className="stop-say">
                  <h2>{s.title}</h2>
                  <p>{s.body}</p>
                </div>
                <div className="stop-side">
                  <Image className="stone" src={`/real/stone${s.id}.webp`} alt={`A milestone that says ${s.place}`} width={524} height={550} />
                  <Prop kind={s.prop} />
                </div>
              </article>
            ))}
            <div className="road-tar" aria-hidden />
          </motion.div>
          <div ref={line} className="road-line" data-perch="road" data-at="0.34" />
        </div>
      </div>
    </section>
  );
}
