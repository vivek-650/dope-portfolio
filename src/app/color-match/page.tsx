import type { Metadata } from "next";
import GamePage from "@/components/arcade/game-page";

export const metadata: Metadata = {
  title: "Match, a game by Vivek Anand",
  description: "Mix Pikachu's yellow back from memory.",
};

export default function Page() {
  return <GamePage game="colormatch" />;
}
