"use client";

import Link from "next/link";
import { useInView } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { RiseText, Settle } from "./rise";

const CALLS = [
  { name: "How it used to sound", gap: 1.05 },
  { name: "How it sounds now", gap: 0.43 },
] as const;
const HELLO = 0.62; // seconds you spend saying hello
const SPAN = HELLO + 1.05 + 0.96; // what the full width stands for

function Wave({ n, seed }: { n: number; seed: number }) {
  return (
    <span className="wave" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ height: `${26 + 66 * Math.abs(Math.sin(i * 1.7 + seed) * Math.cos(i * 0.6 + seed * 2))}%` }} />
      ))}
    </span>
  );
}

/** Two calls, answered in real time. You feel the half second, not read it. */
function Calls() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, margin: "0px 0px -30% 0px" });
  const [t, setT] = useState(-1);
  const raf = useRef(0);

  const call = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const start = performance.now();
    const tick = (now: number) => {
      const s = (now - start) / 1000;
      setT(Math.min(s, SPAN));
      if (s < SPAN) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    if (!seen) return;
    const id = setTimeout(call, 500);
    return () => clearTimeout(id);
  }, [seen, call]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <div className="calls" ref={box}>
      <div className="calls-perch" data-perch="lumos" data-at="0.8" />
      {CALLS.map((c, i) => {
        const said = Math.min(1, Math.max(0, t / HELLO));
        const waited = Math.min(c.gap, Math.max(0, t - HELLO));
        const answered = t < 0 || t >= HELLO + c.gap;
        return (
          <div className="call" key={c.name} data-answered={answered} data-new={i === 1}>
            <p className="call-name">
              {c.name}
              <b>{(t < 0 ? c.gap : waited).toFixed(2)} s</b>
            </p>
            <div className="call-line">
              <span className="call-you" style={{ width: `${(HELLO / SPAN) * 100}%`, clipPath: t < 0 ? undefined : `inset(0 ${100 - said * 100}% 0 0 round 99px)` }}>
                <Wave n={14} seed={2} />
              </span>
              <span className="call-gap" style={{ width: `${((t < 0 ? c.gap : waited) / SPAN) * 100}%` }} />
              <span className="call-ai">
                Hello!<span>&nbsp;How can I help?</span>
              </span>
            </div>
          </div>
        );
      })}
      <button type="button" className="btn" onClick={call}>
        Say hello again
      </button>
    </div>
  );
}

const STAGES = 15;

export default function Lumos() {
  return (
    <section className="lumos wrap" id="lumos" data-scene="lumos">
      <div className="lumos-top">
        <div>
          <RiseText text="Now I'm at Lumos Logic, fixing an awkward silence." />
          <Settle>
            <p className="body">
              We make an AI that picks up phone calls. It was smart, but slow: it took just over a second to reply, and on a call that&apos;s long enough to wonder if the line dropped. I rebuilt how it listens and speaks. The pause is
              less than half of what it was, and it costs 76% less to run.
            </p>
          </Settle>
        </div>
        <Calls />
      </div>

      <div className="also">
        <Settle className="also-row">
          <div className="also-perch" data-perch="lumos" data-at="0.5" />
          <h3>Three portals that finally match</h3>
          <p>Admins, clients and partners were using three products that looked like strangers. I led the redesign that gave them one shared look and one set of habits.</p>
          <div className="viz viz-match" aria-hidden>
            <i />
            <i />
            <i />
          </div>
        </Settle>
        <Settle className="also-row">
          <div className="also-perch" data-perch="lumos" data-at="0.5" />
          <h3>Hiring that never forgets to reply</h3>
          <p>A candidate passes through fifteen-odd steps. Now the reminders, interviews and offers send themselves, once each, on time.</p>
          <div className="viz viz-steps" aria-hidden>
            {Array.from({ length: STAGES }, (_, i) => (
              <i key={i} style={{ transitionDelay: `${i * 70}ms` }} />
            ))}
          </div>
        </Settle>
        <Settle className="also-row">
          <div className="also-perch" data-perch="lumos" data-at="0.5" />
          <h3>Dashboards on a diet</h3>
          <p>One page was quietly loading ten times more than it needed. I found out why, and cut it by 90%. Nobody noticed, which is the point.</p>
          <div className="viz viz-diet" aria-hidden>
            <i />
          </div>
        </Settle>
      </div>
      <p className="more">
        <Link href="/work">The full work history, with dates</Link>
        <Link href="/resume">Résumé</Link>
      </p>
    </section>
  );
}
