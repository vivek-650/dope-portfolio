"use client";

import confetti from "canvas-confetti";
import { useEffect } from "react";
import { mini, tellMini } from "@/components/mini/bus";
import { usePhase } from "@/lib/stage";

const MILESTONE_KEY = "portfolio-visitor-milestone";

/** Every hundredth visitor gets confetti, and he tells them why. */
export default function VisitorMilestone() {
  const phase = usePhase();

  useEffect(() => {
    if (phase !== "open") return;
    let alive = true;
    let timer: number | undefined;

    (async () => {
      try {
        const response = await fetch("/api/analytics/umami/visitors", { cache: "no-store" });
        const { visitors } = (await response.json()) as { visitors?: number | null };
        if (!alive || !visitors || visitors % 100 !== 0 || sessionStorage.getItem(MILESTONE_KEY) === String(visitors)) return;
        sessionStorage.setItem(MILESTONE_KEY, String(visitors));
        // Give him a moment to walk in and say hello first.
        timer = window.setTimeout(() => {
          const x = mini.x > 0 ? mini.x / innerWidth : 0.5;
          const y = mini.y > 0 ? Math.min(0.9, mini.y / innerHeight - 0.12) : 0.7;
          confetti({ particleCount: 110, spread: 75, startVelocity: 46, origin: { x, y }, colors: ["#a5161f", "#141318", "#f2b632", "#d8d6dc"], disableForReducedMotion: true, zIndex: 65 });
          tellMini({ say: `You're visitor number ${new Intl.NumberFormat("en-IN").format(visitors)}. That calls for confetti.`, act: "cheer" });
        }, 7000);
      } catch {
        // No numbers, no party.
      }
    })();

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [phase]);

  return null;
}
