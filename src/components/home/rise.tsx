"use client";

import { motion } from "motion/react";
import { Fragment, useState, type ReactNode } from "react";

/** Words come up from behind an edge, one after another. For headings only. */
export function RiseText({ text, as = "h2", className, delay = 0 }: { text: string; as?: "h1" | "h2" | "h3" | "p"; className?: string; delay?: number }) {
  const Tag = motion[as];
  return (
    <Tag className={className} initial="down" whileInView="up" viewport={{ once: true, margin: "0px 0px -12% 0px" }} transition={{ staggerChildren: 0.035, delayChildren: delay }}>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          <span className="rise">
            <motion.span variants={{ down: { y: "105%" }, up: { y: "0%", transition: { type: "spring", stiffness: 190, damping: 25 } } }}>{w}</motion.span>
          </span>{" "}
        </Fragment>
      ))}
    </Tag>
  );
}

/** Drifts into place once. `data-seen` lets CSS start its own story after that. */
export function Settle({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const [seen, setSeen] = useState(false);
  return (
    <motion.div data-seen={seen} onViewportEnter={() => setSeen(true)} className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -10% 0px" }} transition={{ type: "spring", stiffness: 160, damping: 24, delay }}>
      {children}
    </motion.div>
  );
}
