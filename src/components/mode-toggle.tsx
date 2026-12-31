"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { tellMini } from "@/components/mini/bus";

/** A pull-cord lamp instead of a sun and moon. */
const never = () => () => {};

export function ModeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  // The saved theme is only known in the browser.
  const mounted = useSyncExternalStore(never, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      className="lamp"
      data-lit={!dark}
      aria-label={dark ? "Turn the lights on" : "Turn the lights off"}
      onClick={() => {
        setTheme(dark ? "light" : "dark");
        tellMini(dark ? { say: "Too bright. Shades.", act: "shades" } : { say: "Better. My eyes thank you." });
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M7.5 3h6l3.5 8.5H4z" className="lamp-shade" />
        <path d="M10.5 11.5V20M6.5 20.5h8" />
        <path d="M15 11.5v3.6" className="lamp-cord" />
      </svg>
    </button>
  );
}
