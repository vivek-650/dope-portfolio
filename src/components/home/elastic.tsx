"use client";

import { useEffect, useRef } from "react";
import { mini } from "@/components/mini/bus";
import { cn } from "@/lib/utils";

/**
 * A line of display type that always fills its width. Letters near the cursor,
 * or near the little man when he walks past, stretch wide; the rest give up
 * exactly enough room. Uses the font's width axis (75 to 100), not scaling.
 */
export default function Elastic({ text, as: Tag = "p", className, watch = true }: { text: string; as?: "h1" | "h2" | "p" | "span"; className?: string; watch?: boolean }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current!;
    const letters = [...el.querySelectorAll<HTMLElement>("[data-l]")];
    const n = letters.length;
    let lo: number[] = [];
    let hi: number[] = [];
    let room = 0;
    let raf = 0;
    let gone = false;
    let visible = true;
    const now = letters.map(() => 0.5);
    let pointer = { x: -9999, y: -9999 };
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const measure = () => {
      // Natural widths at both ends of the axis, for a 100px font. Measured on the
      // body, because during the opening film the page itself is in perspective.
      const { fontFamily, fontWeight } = getComputedStyle(el);
      const probe = document.createElement("span");
      Object.assign(probe.style, { position: "absolute", visibility: "hidden", whiteSpace: "pre", transition: "none", fontSize: "100px", fontFamily, fontWeight, letterSpacing: "-0.045em" });
      document.body.appendChild(probe);
      const width = (ch: string, w: string) => {
        probe.style.fontStretch = w;
        probe.textContent = ch;
        return probe.getBoundingClientRect().width;
      };
      lo = letters.map((l) => width(l.textContent!, "75%"));
      hi = letters.map((l) => width(l.textContent!, "100%"));
      probe.remove();
      room = el.clientWidth;
      const mid = lo.reduce((s, v, i) => s + (v + hi[i]) / 2, 0);
      el.style.fontSize = `${((room - 1) / mid) * 100}px`;
      paint(true);
    };

    /** Solve for the base stretch that keeps the total width constant. */
    const paint = (snap = false) => {
      const size = parseFloat(el.style.fontSize) / 100;
      const box = el.getBoundingClientRect();
      const near = pointer.y > box.top - 90 && pointer.y < box.bottom + 60;
      const him = mini.x > 0 && Math.abs(mini.y - box.bottom) < 90;
      let left = box.left;
      const pull = letters.map((_, i) => {
        const w = (lo[i] + (hi[i] - lo[i]) * now[i]) * size;
        const c = left + w / 2;
        left += w;
        const g = (px: number, s: number) => Math.exp(-(((c - px) / (box.width * s)) ** 2));
        return Math.max(near && watch ? g(pointer.x, 0.13) : 0, him ? g(mini.x, 0.09) * 0.8 : 0);
      });
      const total = letters.reduce((s, _, i) => s + (lo[i] + hi[i]) / 2, 0);
      const strong = Math.max(...pull);
      let a = -2;
      let b = 2;
      const at = (base: number, i: number) => Math.min(1, Math.max(0, base + pull[i] * 0.95 * strong));
      for (let j = 0; j < 18; j++) {
        const m = (a + b) / 2;
        const sum = lo.reduce((s, v, i) => s + v + (hi[i] - v) * at(m, i), 0);
        if (sum > total) b = m;
        else a = m;
      }
      let moved = 0;
      for (let i = 0; i < n; i++) {
        const next = snap ? at(a, i) : now[i] + (at(a, i) - now[i]) * 0.13;
        moved = Math.max(moved, Math.abs(next - now[i]));
        now[i] = next;
      }
      if (moved > 0.0006 || snap) letters.forEach((l, i) => (l.style.fontStretch = `${(75 + now[i] * 25).toFixed(2)}%`));
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (visible) paint();
    };
    const move = (e: PointerEvent) => (pointer = { x: e.clientX, y: e.clientY });
    const seen = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    const size = new ResizeObserver(() => el.clientWidth !== room && measure());
    // `fonts.ready` can resolve before this face has even been asked for, so ask.
    const { fontFamily, fontWeight } = getComputedStyle(el);
    document.fonts.load(`${fontWeight} 100px ${fontFamily}`, text).catch(() => {}).then(() => {
      if (gone) return;
      measure();
      size.observe(el);
      seen.observe(el);
      if (!calm) loop();
    });
    addEventListener("pointermove", move, { passive: true });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
      seen.disconnect();
      size.disconnect();
    };
  }, [text, watch]);

  return (
    <Tag ref={ref as never} className={cn("elastic", className)} aria-label={text}>
      {[...text].map((c, i) => (
        <span key={i} data-l aria-hidden>
          {c === " " ? "\u00a0" : c}
        </span>
      ))}
    </Tag>
  );
}
