import type { Metadata } from "next";
import GamePage from "@/components/arcade/game-page";

export const metadata: Metadata = {
  title: "Tap, a game by Vivek Anand",
  description: "Five seconds, one button.",
};

export default function Page() {
  return <GamePage game="click" />;
}
