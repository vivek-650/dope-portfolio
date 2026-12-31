import type { Metadata } from "next";
import GamePage from "@/components/arcade/game-page";

export const metadata: Metadata = {
  title: "Type, a game by Vivek Anand",
  description: "Type one sentence as fast and as clean as you can.",
};

export default function Page() {
  return <GamePage game="typing" />;
}
