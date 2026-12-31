"use client";

import { useSyncExternalStore } from "react";

/**
 * The site is shown on a laptop before it fills the window.
 * intro: lid opening. open: normal page. closing/closed: the ending.
 */
export type Phase = "intro" | "open" | "closing" | "closed";

let phase: Phase = "open";
const listeners = new Set<() => void>();

export function setPhase(next: Phase) {
  if (phase === next) return;
  phase = next;
  listeners.forEach((l) => l());
}

export const getPhase = () => phase;

export function usePhase(): Phase {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => phase,
    () => "open",
  );
}
