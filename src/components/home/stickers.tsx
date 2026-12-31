"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useRef } from "react";
import { getTechIconPath, hasTechIcon } from "@/components/tech-icon-label";
import { DATA } from "@/data/resume";
import { RiseText } from "./rise";

const ALL = DATA.skillGroups.flatMap((g) => g.items as readonly string[]).filter((t) => !["AWS S3", "AWS EventBridge"].includes(t));

/** The toolkit, as the thing it really is: stickers on a laptop lid. */
export default function Stickers() {
  const lid = useRef<HTMLDivElement>(null);
  return (
    <section className="lid-scene wrap" data-scene="lid" aria-label="Tools I use">
      <div className="lid-head">
        <RiseText text="The stickers on my lid" />
        <p className="body">Everything I reach for most days. They peel off, so drag one.</p>
      </div>
      <div className="lid" ref={lid} data-perch="lid" data-at="0.88">
        {ALL.map((t, i) => {
          const turn = ((i * 47) % 23) - 11;
          return (
            <motion.div
              key={t}
              className="sticker"
              data-word={!hasTechIcon(t)}
              data-tone={i % 4}
              title={t}
              drag
              dragConstraints={lid}
              dragElastic={0.18}
              dragTransition={{ power: 0.12, timeConstant: 160 }}
              initial={{ opacity: 0, scale: 1.5, rotate: turn * 2.4 }}
              whileInView={{ opacity: 1, scale: 1, rotate: turn }}
              viewport={{ once: true, margin: "0px 0px -14% 0px" }}
              transition={{ type: "spring", stiffness: 420, damping: 24, delay: (i % 9) * 0.045 }}
              whileHover={{ scale: 1.07, rotate: turn * 0.4 }}
              whileDrag={{ scale: 1.16, rotate: turn * 0.2, zIndex: 5, filter: "drop-shadow(0 14px 14px rgb(43 6 20 / .28))" }}
              style={{ y: ((i * 31) % 17) - 8 }}
            >
              {hasTechIcon(t) ? <Image src={getTechIconPath(t)} alt={t} width={64} height={64} draggable={false} /> : <span>{t}</span>}
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
