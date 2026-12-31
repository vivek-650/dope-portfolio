"use client";

import { motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ModeToggle } from "@/components/mode-toggle";

const LINKS = [
  { href: "/#story", label: "Story" },
  { href: "/#things", label: "Things" },
  { href: "/#games", label: "Games" },
] as const;

export default function Navbar() {
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [over, setOver] = useState<string | null>(null);
  const home = usePathname() === "/";

  useMotionValueEvent(scrollY, "change", (y) => {
    const before = scrollY.getPrevious() ?? 0;
    if (Math.abs(y - before) > 3) setHidden(y > before && y > 160);
  });

  return (
    <motion.header className="nav" animate={{ y: hidden ? "-120%" : "0%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }}>
      <Link href="/" className="nav-name" aria-label="Vivek Anand, home">
        {!home && <span aria-hidden>←</span>}Vivek<span className="nav-last"> Anand</span>
      </Link>
      <nav aria-label="Main" onPointerLeave={() => setOver(null)}>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} onPointerEnter={() => setOver(l.href)} onFocus={() => setOver(l.href)} onBlur={() => setOver(null)}>
            {over === l.href && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
            <span>{l.label}</span>
          </Link>
        ))}
        <Link href="/#hi" className="nav-hi">
          Say hi
        </Link>
      </nav>
      <ModeToggle />
    </motion.header>
  );
}
