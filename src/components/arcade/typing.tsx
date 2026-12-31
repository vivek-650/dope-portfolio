"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayProps } from "./games";

const PHRASES = [
  "the best interface is the one you forget you are using",
  "make it work then make it nice then make it feel right",
  "small towns have slow internet and very big plans",
  "one more match and then i will definitely go to sleep",
  "good animation is felt before it is ever noticed",
  "every pixel you fix is one that nobody will complain about",
  "the zone is closing and i still have not found a helmet",
  "ship it today and fix the shadow tomorrow morning",
];

export default function Typing({ onDone }: PlayProps) {
  const [phrase] = useState(() => PHRASES[Math.floor(Math.random() * PHRASES.length)]);
  const [typed, setTyped] = useState("");
  const [now, setNow] = useState(0);
  const start = useRef(0);
  const slips = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    const id = setInterval(() => start.current && setNow(performance.now() - start.current), 100);
    return () => clearInterval(id);
  }, []);

  const type = (raw: string) => {
    const next = raw.toLowerCase().slice(0, phrase.length);
    if (!start.current && next) start.current = performance.now();
    if (next.length > typed.length && next[next.length - 1] !== phrase[next.length - 1]) slips.current += 1;
    setTyped(next);
    if (next !== phrase) return;
    const minutes = Math.max(performance.now() - start.current, 1) / 60000;
    const wpm = Math.round(phrase.split(" ").length / minutes);
    const accuracy = Math.max(0, Math.round((1 - slips.current / phrase.length) * 100));
    onDone({
      big: String(wpm),
      unit: "words a minute",
      line: `${accuracy}% clean`,
      good: wpm >= 60,
      payload: { wpm, accuracy },
    });
  };

  const words = typed.trim() ? typed.trim().split(/\s+/).length : 0;
  const live = now > 800 ? Math.round(words / (now / 60000)) : 0;

  return (
    <div className="play play-type" onPointerDown={(e) => (e.preventDefault(), input.current?.focus())}>
      <p className="type-line" aria-label={phrase}>
        {phrase.split("").map((c, i) => (
          <span key={i} data-is={i < typed.length ? (typed[i] === c ? "ok" : "no") : i === typed.length ? "next" : undefined}>
            {c}
          </span>
        ))}
      </p>
      <input ref={input} value={typed} onChange={(e) => type(e.target.value)} onPaste={(e) => e.preventDefault()} aria-label="Type the sentence" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} />
      <p className="play-foot">{live ? `${live} wpm` : "Go when you're ready"}</p>
    </div>
  );
}
