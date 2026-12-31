"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayProps } from "./games";

const FOR = 5000;

export default function Tap({ onDone }: PlayProps) {
  const [n, setN] = useState(0);
  const [left, setLeft] = useState(1);
  const count = useRef(0);
  const began = useRef(0);
  const over = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!began.current || over.current) return;
      const gone = performance.now() - began.current;
      setLeft(Math.max(0, 1 - gone / FOR));
      if (gone < FOR) return;
      over.current = true;
      const cps = count.current / (FOR / 1000);
      onDone({ big: String(count.current), unit: "taps", line: `${cps.toFixed(1)} a second`, good: count.current >= 40, payload: { score: count.current, durationMs: FOR } });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  const tap = () => {
    if (over.current) return;
    began.current ||= performance.now();
    count.current += 1;
    setN(count.current);
  };

  return (
    <div className="play play-tap">
      <button
        ref={button}
        type="button"
        onPointerDown={tap}
        onKeyDown={(e) => {
          if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
          e.preventDefault();
          tap();
        }}
        style={{ "--left": left } as React.CSSProperties}
        aria-label="Tap"
      >
        <span key={n}>{n || "Tap"}</span>
      </button>
      <p className="play-foot">{n ? `${(left * 5).toFixed(1)} s` : "The clock starts on your first tap"}</p>
    </div>
  );
}
