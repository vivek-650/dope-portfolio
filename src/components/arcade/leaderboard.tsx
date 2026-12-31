"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageShell from "@/components/page-shell";
import type { GameType } from "@/lib/game-types";
import { boardValue, gameById, type BoardRow } from "./games";

/** The ten best scores for one game. */
export default function Leaderboard({ game }: { game: GameType }) {
  const [rows, setRows] = useState<BoardRow[] | "off" | null>(null);
  const [me, setMe] = useState("");
  const meta = gameById(game);

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/leaderboard?game=${game}`, { cache: "no-store", signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((r) => {
        setMe((localStorage.getItem(`game:lastUsername:${game}`) || localStorage.getItem("game:lastUsername") || "").toLowerCase());
        setRows(Array.isArray(r) ? r : "off");
      })
      .catch(() => !stop.signal.aborted && setRows("off"));
    return () => stop.abort();
  }, [game]);

  return (
    <PageShell>
      <div className="rank-bar">
        <h1>{meta.name}</h1>
        <Link className="btn" href={meta.path}>
          Beat them
        </Link>
      </div>
      {rows === "off" ? (
        <p className="body">The board is offline right now. The game isn&apos;t.</p>
      ) : (
        <ol className="rank" aria-busy={rows === null}>
          {(rows ?? []).map((r, i) => (
            <li key={`${r.username}-${i}`} data-you={me !== "" && r.username.toLowerCase() === me}>
              <span>{i + 1}</span>
              <span>
                {r.username}
                {r.accuracy !== null && (game === "typing" || game === "aimlab") && <small>{r.accuracy}% accurate</small>}
              </span>
              <b>{boardValue(game, r)}</b>
            </li>
          ))}
        </ol>
      )}
    </PageShell>
  );
}
