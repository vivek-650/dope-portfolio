"use client";

import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { DATA } from "@/data/resume";
import { SHELF, type Shelf } from "@/data/story";
import { RiseText, Settle } from "./rise";

const spring = { type: "spring", stiffness: 260, damping: 30 } as const;
const project = (title: string) => DATA.projects.find((p) => p.title === title)!;

/* ------------------------------------------------------------ ViralStrips -- */

const ASKS = [
  { id: "cut", say: "Cut the boring parts", reply: "Gone. The good bits stay." },
  { id: "tall", say: "Make it vertical", reply: "Framed on the panda." },
  { id: "caps", say: "Add captions", reply: "Timed to every word." },
  { id: "mood", say: "Darker, more contrast", reply: "Shadows down, highlights safe." },
] as const;
type Ask = (typeof ASKS)[number]["id"];

// Clip lengths on the tape; the short ones are the boring parts.
const TAPE = [9, 3, 12, 2, 7, 4, 10, 2, 8];

function ViralStrips() {
  const [done, setDone] = useState<Ask[]>([]);
  const [last, setLast] = useState<Ask | null>(null);
  const has = (a: Ask) => done.includes(a);
  const p = project("ViralStrips");
  const toggle = (a: Ask) => {
    setDone((d) => (d.includes(a) ? d.filter((x) => x !== a) : [...d, a]));
    setLast(has(a) ? null : a);
  };

  return (
    <div className="vs">
      <div className="vs-perch" data-perch="things" data-at="0.86" />
      <div className="vs-say">
        <h3>ViralStrips</h3>
        <p>
          A video editor you talk to. Hand it one long take, say what you want in plain words, and get back short vertical strips, ready to post. Go on, tell it something.
        </p>
        <div className="vs-asks">
          {ASKS.map((a) => (
            <button key={a.id} type="button" aria-pressed={has(a.id)} onClick={() => toggle(a.id)}>
              {a.say}
            </button>
          ))}
        </div>
        <p className="vs-reply" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.span key={last ?? "idle"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
              {last ? ASKS.find((a) => a.id === last)!.reply : "The panda is asleep, but it's listening."}
            </motion.span>
          </AnimatePresence>
        </p>
        <a className="btn btn-light" href={p.href} target="_blank" rel="noopener noreferrer">
          See it live
        </a>
      </div>

      <div className="vs-desk">
        <div className="vs-stage">
        <motion.div className="vs-frame" initial={false} animate={{ aspectRatio: has("tall") ? 0.5625 : 1.7778, borderRadius: has("tall") ? 22 : 14 }} transition={spring}>
          <Image src="/viralstrips.webp" alt="The ViralStrips panda, asleep on a mossy log next to a laptop and a camera" fill sizes="(max-width: 900px) 92vw, 620px" className="vs-img" data-mood={has("mood")} data-tall={has("tall")} />
          <AnimatePresence>
            {has("caps") && (
              <motion.p className="vs-caps" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={spring}>
                {["you", "sleep,", "it", "edits"].map((w, i) => (
                  <span key={w} style={{ animationDelay: `${i * 0.42}s` }}>
                    {w}
                  </span>
                ))}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>
        </div>
        <div className="vs-tape" aria-hidden>
          {TAPE.map((w, i) => {
            const dull = i % 2 === 1;
            return <motion.i key={i} data-dull={dull} initial={false} animate={{ flexGrow: dull && has("cut") ? 0.0001 : w, opacity: dull && has("cut") ? 0 : 1, marginRight: dull && has("cut") ? 0 : 4 }} transition={{ ...spring, delay: dull ? i * 0.03 : 0 }} />;
          })}
          <b />
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- picture ledges -- */

function Frame({ item, onOpen, id }: { item: Shelf; onOpen: () => void; id: string }) {
  const p = project(item.title);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const s = { stiffness: 220, damping: 20 };
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), s);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), s);
  return (
    <button
      type="button"
      className="frame"
      data-wide={item.wide}
      onClick={onOpen}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      <motion.span className="frame-art" layoutId={`${id}-${item.title}`} style={{ rotateX: rx, rotateY: ry, transformPerspective: 900, borderRadius: 10 }} whileHover={{ y: -8 }} transition={spring}>
        <Image src={p.image} alt="" fill sizes="(max-width: 700px) 78vw, 34vw" />
      </motion.span>
      <span className="frame-plate">
        <b>{item.title}</b>
        <span>{item.line}</span>
      </span>
    </button>
  );
}

function Story({ item, onClose, id }: { item: Shelf; onClose: () => void; id: string }) {
  const p = project(item.title);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const all = close.current!.closest("[role=dialog]")!.querySelectorAll<HTMLElement>("a,button");
      const [first, end] = [all[0], all[all.length - 1]];
      if (e.shiftKey && document.activeElement === first) (end.focus(), e.preventDefault());
      else if (!e.shiftKey && document.activeElement === end) (first.focus(), e.preventDefault());
    };
    addEventListener("keydown", key);
    document.documentElement.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
      before?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return (
    <div className="story-wrap" role="dialog" aria-modal="true" aria-label={item.title}>
      <motion.div className="story-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <div className="story">
        <motion.div className="story-art" layoutId={`${id}-${item.title}`} transition={spring} style={{ borderRadius: 18 }}>
          <Image src={p.image} alt={`${item.title} on screen`} fill sizes="(max-width: 900px) 94vw, 760px" />
        </motion.div>
        <motion.div className="story-say" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
          <h3>{item.title}</h3>
          <p>{item.story}</p>
          <div className="story-do">
            <a className="btn" href={p.href} target="_blank" rel="noopener noreferrer">
              Visit
            </a>
            <button ref={close} type="button" className="btn btn-quiet" onClick={onClose}>
              Put it back
            </button>
            <span>{p.dates}</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default function Things() {
  const id = useId();
  const [open, setOpen] = useState<string | null>(null);
  const item = SHELF.find((s) => s.title === open);
  return (
    <section className="things wrap" id="things" data-scene="things">
      <div className="things-head">
        <RiseText text="Things I've made" />
        <Settle>
          <p className="body">Some are my own, some are for clients. The newest one is asleep below.</p>
        </Settle>
      </div>
      <ViralStrips />
      {[SHELF.slice(0, 4), SHELF.slice(4)].map((row, i) => (
        <Settle className="ledge" key={i}>
          <div className="ledge-row">
            {row.map((s) => (
              <Frame key={s.title} item={s} id={id} onOpen={() => setOpen(s.title)} />
            ))}
          </div>
          <div className="ledge-board" />
          <div className="ledge-perch" data-perch="things" data-at="0.5" data-turn={i ? "0.3" : "-0.3"} />
        </Settle>
      ))}
      <AnimatePresence>{item && <Story key={item.title} item={item} id={id} onClose={() => setOpen(null)} />}</AnimatePresence>
    </section>
  );
}
