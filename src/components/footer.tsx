"use client";

import { useEffect, useState } from "react";
import { setPhase } from "@/lib/stage";

type VisitorsResponse = { success?: boolean; visitors?: number | null };

/** `closable` adds the ending: the page folds back into the laptop. */
export default function Footer({ closable = false }: { closable?: boolean }) {
  const [visitors, setVisitors] = useState(8579);

  useEffect(() => {
    let mounted = true;
    let timer: number | undefined;
    const load = async (attempt = 0) => {
      try {
        const res = await fetch("/api/analytics/umami/visitors", { cache: "no-store" });
        const data = res.ok ? ((await res.json()) as VisitorsResponse) : null;
        if (!mounted) return;
        if (typeof data?.visitors === "number") return setVisitors(data.visitors);
      } catch {
        // Analytics being down is not the visitor's problem.
      }
      if (mounted && attempt < 3) timer = window.setTimeout(() => void load(attempt + 1), 1200 * (attempt + 1));
    };
    void load();
    return () => {
      mounted = false;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <footer className="foot">
      <span>© {new Date().getFullYear()} Vivek Anand</span>
      <span>{new Intl.NumberFormat("en-IN").format(visitors)} people have stopped by</span>
      {closable && (
        <button type="button" className="btn" onClick={() => setPhase("closing")}>
          Close the laptop
        </button>
      )}
    </footer>
  );
}
