"use client";

import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { flushSync } from "react-dom";
import { tellMini } from "@/components/mini/bus";
import type { GameType } from "@/lib/game-types";
import Aim from "./aim";
import { boardValue, gameById, GAMES, type AimMode, type BoardRow, type Outcome, type PlayProps } from "./games";
import Match from "./match";
import Tap from "./tap";
import Typing from "./typing";
import "./phone.css";

const PLAY: Record<GameType, ComponentType<PlayProps>> = { aimlab: Aim, typing: Typing, colormatch: Match, click: Tap };
const MODES: AimMode[] = ["normal", "hard", "precision"];
const cut = { initial: { opacity: 0, scale: 0.97 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 1.02 }, transition: { duration: 0.2, ease: [0.2, 0.7, 0.2, 1] } } as const;

type Screen = "lobby" | "count" | "play" | "over";

/** The board, or an honest note when it cannot be reached. */
function useBoard(game: GameType, bump: number) {
  const [board, setBoard] = useState<{ game: GameType; rows: BoardRow[] | "off" } | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/leaderboard?game=${game}`, { cache: "no-store", signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rows) => setBoard({ game, rows: Array.isArray(rows) ? rows : "off" }))
      .catch(() => !stop.signal.aborted && setBoard({ game, rows: "off" }));
    return () => stop.abort();
  }, [game, bump]);
  return board?.game === game ? board.rows : null;
}

function Art({ game }: { game: GameType }) {
  if (game === "aimlab") return <div className="art art-aim" aria-hidden><Image src="/real/dartboard.webp" alt="" width={560} height={560} /></div>;
  if (game === "typing") return <div className="art art-type" aria-hidden><Image src="/real/keys.webp" alt="" width={562} height={402} /></div>;
  if (game === "click") return <div className="art art-tap" aria-hidden><Image src="/real/button.webp" alt="" width={482} height={357} /></div>;
  return (
    <div className="art art-pika" aria-hidden>
      <Image src="/pikachu-fur-overlay.webp" alt="" fill sizes="220px" />
    </div>
  );
}

/** One big phone. `only` pins it to a single game, for that game's own page. */
export default function Phone({ only }: { only?: GameType }) {
  const [game, setGame] = useState<GameType>(only ?? "aimlab");
  const [mode, setMode] = useState<AimMode>("normal");
  const [screen, setScreen] = useState<Screen>("lobby");
  const [count, setCount] = useState(3);
  const [round, setRound] = useState(0);
  const [end, setEnd] = useState<Outcome | null>(null);
  const [name, setName] = useState("");
  const [sent, setSent] = useState<"no" | "busy" | "yes" | "failed">("no");
  const [bump, setBump] = useState(0);
  const shell = useRef<HTMLDivElement>(null);
  const rows = useBoard(game, bump);
  const g = gameById(game);
  const Game = PLAY[game];

  useEffect(() => {
    if (screen !== "count") return;
    const id = setTimeout(() => (count > 1 ? setCount(count - 1) : setScreen("play")), 620);
    return () => clearTimeout(id);
  }, [screen, count]);

  const begin = () => {
    // Synchronous, so phones let the typing game open the keyboard.
    flushSync(() => {
      setRound((r) => r + 1);
      setEnd(null);
      setSent("no");
      setCount(3);
      setScreen(game === "aimlab" ? "count" : "play");
    });
    shell.current?.querySelector<HTMLInputElement>(".play-type input")?.focus({ preventScroll: true });
    tellMini({ say: g.dare });
  };

  const done = useCallback((o: Outcome) => {
    setEnd(o);
    setScreen("over");
    setName((n) => n || localStorage.getItem("game:lastUsername") || "");
    tellMini(o.good ? { say: "Okay. That was actually good.", act: "cheer" } : { say: "Warm-up round. It doesn't count.", act: "shrug" });
    if (o.good && shell.current) {
      const r = shell.current.getBoundingClientRect();
      confetti({ particleCount: 90, spread: 80, startVelocity: 38, disableForReducedMotion: true, colors: ["#a5161f", "#141318", "#f2b632", "#d8d6dc"], origin: { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight } });
    }
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!end || sent === "busy" || sent === "yes") return;
    setSent("busy");
    const username = name.trim().slice(0, 24) || "anonymous";
    try {
      const res = await fetch("/api/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameType: game, username, ...end.payload }) });
      if (!res.ok) throw new Error();
      localStorage.setItem("game:lastUsername", username);
      localStorage.setItem(`game:lastUsername:${game}`, username);
      setSent("yes");
      setBump((b) => b + 1);
    } catch {
      setSent("failed");
    }
  };

  return (
    <div className="phone" ref={shell}>
      <div className="phone-screen">
        <AnimatePresence mode="popLayout" initial={false}>
          {screen === "lobby" && (
            <motion.div key="lobby" className="lobby" {...cut}>
              <div className="squad">
                <span className="slot slot-in">
                  <Image src="/real/face.webp" alt="" width={128} height={128} />
                </span>
                <span className="slot">You?</span>
                <p>Squad needs one more</p>
              </div>
              {!only && (
                <div className="modes" role="tablist" aria-label="Pick a game">
                  {GAMES.map((m) => (
                    <button key={m.id} type="button" role="tab" aria-selected={m.id === game} onClick={() => setGame(m.id)}>
                      {m.id === game && <motion.span layoutId="mode-on" className="mode-on" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                      <span>{m.name}</span>
                    </button>
                  ))}
                </div>
              )}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={game} className="brief" {...cut}>
                  <Art game={game} />
                  <div>
                    <h3>{g.name}</h3>
                    <p>{g.rule}</p>
                    {game === "aimlab" && (
                      <div className="diff" role="radiogroup" aria-label="Difficulty">
                        {MODES.map((m) => (
                          <button key={m} type="button" role="radio" aria-checked={m === mode} onClick={() => setMode(m)}>
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
              <div className="board">
                <p>
                  Top players <Link href={`${g.path}/leaderboard`}>All</Link>
                </p>
                {rows === "off" ? (
                  <span className="board-off">The board is offline right now. The games aren&apos;t.</span>
                ) : (
                  <ol data-loading={!rows}>
                    {(rows ?? Array.from({ length: 5 }, () => null)).slice(0, 5).map((r, i) => (
                      <li key={i}>
                        <span>{r?.username ?? "\u00a0"}</span>
                        <b>{r ? boardValue(game, r) : "\u00a0"}</b>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <button type="button" className="start" onClick={begin}>
                {g.go}
              </button>
            </motion.div>
          )}

          {screen === "count" && (
            <motion.div key="count" className="count" {...cut}>
              <motion.b key={count} initial={{ scale: 1.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22 }}>
                {count}
              </motion.b>
            </motion.div>
          )}

          {screen === "play" && (
            <motion.div key={`play-${round}`} className="play-wrap" {...cut}>
              <Game onDone={done} mode={mode} />
              <button type="button" className="quit" onClick={() => setScreen("lobby")}>
                Quit
              </button>
            </motion.div>
          )}

          {screen === "over" && end && (
            <motion.div key="over" className="over" {...cut}>
              <motion.p className="over-big" initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 320, damping: 15 }}>
                {end.big} <span>{end.unit}</span>
              </motion.p>
              <p className="over-line">{end.line}</p>
              <form onSubmit={send}>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Your name" aria-label="Your name for the board" disabled={sent === "yes"} />
                <button type="submit" className="btn btn-go" disabled={sent === "busy" || sent === "yes"}>
                  {sent === "yes" ? "On the board" : sent === "busy" ? "Sending" : "Put me on the board"}
                </button>
              </form>
              {sent === "failed" && <p className="over-bad">The board didn&apos;t answer. Your score is safe here, so try once more.</p>}
              <div className="over-do">
                <button type="button" onClick={begin}>
                  Play again
                </button>
                <button type="button" onClick={() => setScreen("lobby")}>
                  Back to lobby
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
