"use client";

import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Head from "./head";
import { Settle } from "./rise";

/** The needle points at you, or rather at your cursor. */
function Compass() {
  const box = useRef<HTMLDivElement>(null);
  const turn = useMotionValue(-38);
  const needle = useSpring(turn, { stiffness: 38, damping: 7, mass: 0.9 });
  const calm = useReducedMotion();

  useEffect(() => {
    if (calm) return;
    let last = -38;
    const to = (deg: number) => {
      // Always the short way round.
      last += ((((deg - last) % 360) + 540) % 360) - 180;
      turn.set(last);
    };
    const move = (e: PointerEvent) => {
      const r = box.current!.getBoundingClientRect();
      if (e.pointerType !== "mouse" || r.bottom < 0 || r.top > innerHeight) return;
      to((Math.atan2(e.clientY - (r.top + r.height * 0.687), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI + 90);
    };
    // Without a mouse it just cannot make up its mind for a while.
    const drift = matchMedia("(hover: none)").matches ? setInterval(() => to(-38 + (Math.random() - 0.5) * 90), 1900) : 0;
    addEventListener("pointermove", move, { passive: true });
    return () => {
      clearInterval(drift);
      removeEventListener("pointermove", move);
    };
  }, [turn, calm]);

  return (
    <div className="compass" ref={box} aria-hidden>
      <Image src="/real/compass.webp" alt="" width={900} height={1000} sizes="(max-width: 700px) 80vw, 380px" />
      <motion.div className="compass-needle" style={{ rotate: needle }}>
        <Image src="/real/needle.webp" alt="" width={900} height={1000} sizes="(max-width: 700px) 80vw, 380px" />
      </motion.div>
    </div>
  );
}

const inIndia = () => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts();
  const n = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return { h: n("hour"), m: n("minute"), s: n("second") };
};

const mood = (h: number) => {
  if (h < 5) return "I'm almost certainly awake.";
  if (h < 10) return "Let me sleep a little.";
  if (h < 19) return "I'm warming up.";
  return "The good hours are starting.";
};

/** A real clock face with the real time in India on it. */
function Clock({ now }: { now: ReturnType<typeof inIndia> }) {
  const { h, m, s } = now;
  return (
    <div className="clock" aria-hidden>
      <Image src="/real/clock.webp" alt="" width={900} height={900} sizes="340px" />
      <i className="hand hand-h" style={{ rotate: `${(h % 12) * 30 + m / 2}deg` }} />
      <i className="hand hand-m" style={{ rotate: `${m * 6 + s / 10}deg` }} />
      <i className="hand hand-s" style={{ rotate: `${s * 6}deg` }} />
      <i className="hand-pin" />
    </div>
  );
}

function Owl() {
  // Ten past ten, like every clock in a shop window, until the browser knows better.
  const [now, setNow] = useState<ReturnType<typeof inIndia> | null>(null);
  useEffect(() => {
    const tick = () => setNow(inIndia());
    const id = setInterval(tick, 1000);
    const first = setTimeout(tick);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, []);
  const said = now && `${now.h % 12 || 12}:${String(now.m).padStart(2, "0")} ${now.h < 12 ? "am" : "pm"}`;
  return (
    <Card area="owl" title="Night owl." art={<Clock now={now ?? { h: 22, m: 10, s: 0 }} />} extra={<div className="owl-perch" data-perch="me" data-at="0.5" data-pad="30" />}>
      {said ? (
        <>
          It&apos;s {said} in India. {mood(now.h)}
        </>
      ) : (
        "My best ideas turn up after midnight."
      )}
    </Card>
  );
}

function Card({ area, title, children, art, extra }: { area: string; title: string; children: ReactNode; art: ReactNode; extra?: ReactNode }) {
  return (
    <Settle className={`card me-${area}`}>
      <div className="card-say">
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
      <div className="card-art">{art}</div>
      {extra}
    </Settle>
  );
}

export default function Me() {
  return (
    <section className="me wrap" id="me" data-scene="me">
      <Head title="I know what I build." accent="And why it's built that way.">
        Tools change every few months. These six things about me don&apos;t.
      </Head>
      <div className="me-grid">
        <div className="me-perch" data-perch="me" data-at="0.5" />
        <Card area="systems" title="I love building systems." art={<Image src="/real/watch.webp" alt="An engraved pocket watch" width={711} height={589} sizes="(max-width: 900px) 90vw, 620px" />}>
          Not only the part you see. The part that keeps it moving when nobody is looking.
        </Card>
        <Card area="calls" title="I like making the call." art={<Compass />}>
          Two good options, no clear answer, everyone waiting. That&apos;s my favourite kind of moment.
        </Card>
        <Card area="own" title="I take ownership." art={<Image src="/real/plate.webp" alt="A brass plate engraved: Built and looked after by Vivek Anand. If it breaks, call me." width={947} height={517} sizes="(max-width: 900px) 90vw, 420px" />}>
          If my name is on it, it&apos;s mine on the bad days too.
        </Card>
        <Card area="ai" title="I use AI. Not blindly." art={<Image src="/real/page.webp" alt="A page written by AI, corrected by hand in red pen" width={1000} height={900} sizes="(max-width: 900px) 90vw, 620px" />}>
          Everyone has the same tools now. The difference is knowing what to keep, what to cross out, and why.
        </Card>
        <Card area="sell" title="I know how to sell it." art={<Image src="/real/register.webp" alt="An old cash register with its drawer open" width={678} height={650} sizes="(max-width: 900px) 90vw, 420px" />}>
          Building is half the job. CheatMaker reaches more than 10,000 people in a month.
        </Card>
        <Owl />
      </div>
      <p className="more">
        These days I do all this at <b>Lumos Logic</b>. <Link href="/work">The full history, with dates</Link>
      </p>
    </section>
  );
}
