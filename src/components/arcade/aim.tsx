"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AimMode, PlayProps } from "./games";

const DURATION = 30;
const RULES: Record<AimMode, { min: number; max: number; count: number; life: number; every: number }> = {
  normal: { min: 20, max: 36, count: 4, life: 2200, every: 480 },
  hard: { min: 14, max: 26, count: 5, life: 1600, every: 350 },
  precision: { min: 11, max: 18, count: 3, life: 2800, every: 600 },
};

type Target = { id: number; x: number; y: number; r: number; life: number };
type Mark = { id: number; x: number; y: number; text: string; hit: boolean };

export default function Aim({ onDone, mode }: PlayProps) {
  const arena = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [left, setLeft] = useState(DURATION);
  const [tally, setTally] = useState({ score: 0, hits: 0, misses: 0, combo: 0, best: 0 });
  const live = useRef(tally);
  const next = useRef(1);
  const alive = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const change = useCallback((f: (t: typeof tally) => typeof tally) => {
    live.current = f(live.current);
    setTally(live.current);
  }, []);
  const miss = useCallback(() => change((t) => ({ ...t, misses: t.misses + 1, combo: 0 })), [change]);
  const mark = useCallback((m: Omit<Mark, "id">) => {
    const id = next.current++;
    setMarks((all) => [...all, { ...m, id }]);
    setTimeout(() => setMarks((all) => all.filter((x) => x.id !== id)), 650);
  }, []);

  useEffect(() => {
    const rule = RULES[mode];
    const timers = alive.current;
    const spawn = () => {
      const box = arena.current;
      if (!box || timers.size >= rule.count) return;
      const r = rule.min + Math.random() * (rule.max - rule.min);
      const pad = r + 8;
      const id = next.current++;
      const life = rule.life + (Math.random() - 0.5) * 400;
      setTargets((all) => [...all, { id, r, life, x: pad + Math.random() * (box.clientWidth - pad * 2), y: pad + Math.random() * (box.clientHeight - pad * 2) }]);
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        setTargets((all) => all.filter((t) => t.id !== id));
        miss();
      }, life));
    };
    spawn();
    const spawner = setInterval(spawn, rule.every);
    const end = performance.now() + DURATION * 1000;
    const clock = setInterval(() => {
      const s = Math.max(0, (end - performance.now()) / 1000);
      setLeft(s);
      if (s > 0) return;
      clearInterval(clock);
      clearInterval(spawner);
      timers.forEach(clearTimeout);
      timers.clear();
      const { score, hits, misses, best } = live.current;
      const accuracy = hits + misses ? Math.round((hits / (hits + misses)) * 100) : 0;
      onDone({
        big: String(score),
        unit: "points",
        line: `${hits} hits, ${accuracy}% accurate, best streak ${best}`,
        good: score >= 350,
        payload: { score, accuracy, durationMs: DURATION * 1000 },
      });
    }, 100);
    return () => {
      clearInterval(clock);
      clearInterval(spawner);
      timers.forEach(clearTimeout);
      timers.clear();
      setTargets([]);
    };
  }, [mode, miss, onDone]);

  const shoot = (t: Target) => {
    const timer = alive.current.get(t.id);
    if (!timer) return;
    clearTimeout(timer);
    alive.current.delete(t.id);
    setTargets((all) => all.filter((x) => x.id !== t.id));
    const combo = live.current.combo + 1;
    const times = combo >= 10 ? 3 : combo >= 5 ? 2 : 1;
    const points = (10 + (t.r > 30 ? 8 : t.r > 20 ? 5 : 3)) * times;
    change((s) => ({ ...s, score: s.score + points, hits: s.hits + 1, combo, best: Math.max(s.best, combo) }));
    mark({ x: t.x, y: t.y, text: times > 1 ? `+${points} ×${times}` : `+${points}`, hit: true });
  };

  return (
    <div className="play play-aim">
      <div className="play-top">
        <b>{tally.score}</b>
        <span className="aim-combo" data-on={tally.combo >= 3}>
          {tally.combo} in a row
        </span>
        <b data-late={left < 6}>{Math.ceil(left)}</b>
      </div>
      <div
        ref={arena}
        className="aim-arena"
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget) return;
          const r = e.currentTarget.getBoundingClientRect();
          miss();
          mark({ x: e.clientX - r.left, y: e.clientY - r.top, text: "miss", hit: false });
        }}
      >
        {targets.map((t) => (
          <button key={t.id} type="button" className="aim-target" aria-label="Target" style={{ left: t.x, top: t.y, width: t.r * 2, height: t.r * 2, animationDuration: `180ms, ${t.life}ms` }} onPointerDown={() => shoot(t)} />
        ))}
        {marks.map((m) => (
          <span key={m.id} className="aim-mark" data-hit={m.hit} style={{ left: m.x, top: m.y }}>
            {m.text}
          </span>
        ))}
      </div>
    </div>
  );
}
