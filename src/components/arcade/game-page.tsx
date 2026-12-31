import type { GameType } from "@/lib/game-types";
import Footer from "@/components/footer";
import { gameById } from "./games";
import Phone from "./phone";

/** One game on its own page, still on the big phone. */
export default function GamePage({ game }: { game: GameType }) {
  return (
    <>
      <main className="solo" data-scene="games">
        <div className="solo-in">
          <h1>{gameById(game).name}</h1>
          <div className="solo-perch" data-perch="games" data-at="0.76" data-scale="1.4" data-turn="-0.34" data-pad="70" />
          <Phone only={game} />
        </div>
      </main>
      <Footer />
    </>
  );
}
