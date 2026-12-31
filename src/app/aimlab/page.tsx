import type { Metadata } from "next";
import GamePage from "@/components/arcade/game-page";

export const metadata: Metadata = {
  title: "Aim, a game by Vivek Anand",
  description: "Thirty seconds of targets that shrink away.",
};

export default function Page() {
  return <GamePage game="aimlab" />;
}
