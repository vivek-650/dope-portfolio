"use client";

import Phone from "@/components/arcade/phone";
import { RiseText, Settle } from "./rise";

export default function Games() {
  return (
    <section className="games" id="games" data-scene="games">
      <div className="zone" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="games-in">
        <div className="games-say">
          <RiseText text="One last match. Pakka." />
          <Settle>
            <p className="body">
              When I&apos;m not building, I&apos;m on the floor, legs folded, four fingers on the glass, playing BGMI. These four games I made myself. He&apos;s busy, so use the big phone.
            </p>
          </Settle>
        </div>
        <div className="games-phone">
          <div className="games-perch" data-perch="games" data-at="0.72" data-scale="1.95" data-turn="-0.34" data-pad="70" />
          <Phone />
        </div>
      </div>
    </section>
  );
}
