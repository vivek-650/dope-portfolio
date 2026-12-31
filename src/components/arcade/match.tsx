"use client";

import Image from "next/image";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { hsvToHex, scoreGuess, TARGET_COLOR } from "@/lib/color";
import type { PlayProps } from "./games";

const start = () => ({ h: Math.floor(Math.random() * 360), s: 25 + Math.floor(Math.random() * 55), v: 25 + Math.floor(Math.random() * 55) });
export const REAL_YELLOW = hsvToHex(TARGET_COLOR.h, TARGET_COLOR.s, TARGET_COLOR.v);

export default function Match({ onDone }: PlayProps) {
  const [c, setC] = useState(start);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState(false);
  const began = useRef(0);
  const hex = useMemo(() => hsvToHex(c.h, c.s, c.v), [c]);

  const set = (k: "h" | "s" | "v") => (e: React.ChangeEvent<HTMLInputElement>) => {
    began.current ||= performance.now();
    setC({ ...c, [k]: Number(e.target.value) });
  };

  const submit = () => {
    if (done) return;
    setDone(true);
    const { score, tier } = scoreGuess(c, TARGET_COLOR, hint);
    const durationMs = Math.min(300000, Math.max(500, Math.round(performance.now() - (began.current || performance.now()))));
    // Hold on the comparison for a moment: the reveal is the fun part.
    setTimeout(() => onDone({ big: `${score}`, unit: "out of 100", line: tier, good: score >= 90, payload: { score, accuracy: score, durationMs } }), 1700);
  };

  const tracks: [("h" | "s" | "v"), string, number, CSSProperties][] = [
    ["h", "Hue", 360, { background: "linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" }],
    ["s", "Richness", 100, { background: `linear-gradient(90deg,${hsvToHex(c.h, 0, c.v)},${hsvToHex(c.h, 100, c.v)})` }],
    ["v", "Light", 100, { background: `linear-gradient(90deg,#000,${hsvToHex(c.h, c.s, 100)})` }],
  ];

  return (
    <div className="play play-match" data-done={done}>
      <div className="match-pika" style={{ backgroundColor: hex }}>
        <i style={{ backgroundColor: REAL_YELLOW }} />
        <Image src="/pikachu-fur-overlay.webp" alt="Pikachu in the colour you mixed" fill sizes="320px" />
        {done && (
          <>
            <b>Yours</b>
            <b>Real</b>
          </>
        )}
      </div>
      <div className="match-mix">
        {tracks.map(([k, label, max, style]) => (
          <label key={k}>
            <span>{label}</span>
            <input type="range" min={0} max={max} value={c[k]} onChange={set(k)} style={style} disabled={done} />
          </label>
        ))}
        <div className="match-do">
          <button type="button" className="btn btn-sun" onClick={submit} disabled={done}>
            That&apos;s him
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setHint(true)} disabled={hint || done}>
            {hint ? `Hue is ${TARGET_COLOR.h}` : "Hint, costs 15"}
          </button>
        </div>
      </div>
    </div>
  );
}
