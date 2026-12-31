"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { usePhase } from "@/lib/stage";
import type { Bubble } from "./engine";

const word = { hidden: { opacity: 0, y: 5, filter: "blur(3px)" }, shown: { opacity: 1, y: 0, filter: "blur(0px)" } };

/** The small Vivek: a canvas that walks around, and whatever he has to say. */
export default function MiniVivek() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [bubble, setBubble] = useState<Bubble>(null);
  const [side, setSide] = useState<1 | -1>(-1);
  const phase = usePhase();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Let the laptop finish first; two scenes at once is a waste of battery.
    if (phase !== "open" || document.documentElement.dataset.intro === "wait") return;
    let stop: (() => void) | undefined;
    let gone = false;
    const timer = window.setTimeout(async () => {
      try {
        const { createMini } = await import("./engine");
        if (gone || !wrap.current || !canvas.current) return;
        const end = await createMini(wrap.current, canvas.current, (b, s) => {
          setSide(s);
          setBubble(b);
        });
        if (gone) return end();
        stop = end;
        setReady(true);
      } catch {
        // No WebGL: the page works fine without him.
      }
    }, 250);
    return () => {
      gone = true;
      clearTimeout(timer);
      stop?.();
      setBubble(null);
      setReady(false);
    };
  }, [phase]);

  if (phase !== "open") return null;

  return (
    <div ref={wrap} className="mini" data-ready={ready} aria-hidden>
      <canvas ref={canvas} />
      <div data-hit className="mini-hit" />
      <div data-say className="mini-say" data-side={side}>
        <AnimatePresence mode="popLayout">
          {bubble && (
            <motion.div
              key={bubble.id}
              className="bubble"
              data-thought={bubble.thought}
              initial={{ opacity: 0, scale: 0.6, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 4, transition: { duration: 0.14 } }}
              transition={{ type: "spring", stiffness: 520, damping: 28 }}
              style={{ transformOrigin: side === 1 ? "0% 100%" : "100% 100%" }}
            >
              <motion.p initial="hidden" animate="shown" transition={{ staggerChildren: 0.05, delayChildren: 0.05 }}>
                {bubble.text.split(" ").map((w, i) => (
                  <motion.span key={i} variants={word} transition={{ duration: 0.18 }}>
                    {w}{" "}
                  </motion.span>
                ))}
              </motion.p>
              {bubble.thought && (
                <>
                  <i />
                  <i />
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
