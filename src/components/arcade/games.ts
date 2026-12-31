import type { GameType } from "@/lib/game-types";

export type Outcome = {
  /** The number that matters, already formatted. */
  big: string;
  unit: string;
  line: string;
  good: boolean;
  payload: { score?: number; wpm?: number; accuracy?: number; durationMs?: number };
};

export type AimMode = "normal" | "hard" | "precision";
export type PlayProps = { onDone: (o: Outcome) => void; mode: AimMode };

export const GAMES: { id: GameType; name: string; path: string; rule: string; go: string; dare: string }[] = [
  { id: "aimlab", name: "Aim", path: "/aimlab", rule: "Thirty seconds. Hit every target before it shrinks away. Streaks score double, then triple.", go: "Drop in", dare: "Headshots only. No pressure." },
  { id: "typing", name: "Type", path: "/typing", rule: "One sentence, as fast and as clean as you can. The clock starts on your first letter.", go: "Start typing", dare: "I type faster with gloves on." },
  { id: "colormatch", name: "Match", path: "/color-match", rule: "Pikachu has lost his yellow. Mix it back from memory with three sliders.", go: "Fix Pikachu", dare: "You've seen him a thousand times. Easy, right?" },
  { id: "click", name: "Tap", path: "/click", rule: "Five seconds, one button. Tap like the revive timer is running out.", go: "Get ready", dare: "Use two fingers. I won't tell." },
];

export const gameById = (id: GameType) => GAMES.find((g) => g.id === id)!;

type Row = { username: string; score: number | null; wpm: number | null; cps: number | string | null; accuracy: number | null };
export type BoardRow = Row;

export function boardValue(id: GameType, r: Row) {
  if (id === "typing") return `${r.wpm ?? 0} wpm`;
  if (id === "click") return `${r.score ?? 0} taps`;
  return `${r.score ?? 0}`;
}
