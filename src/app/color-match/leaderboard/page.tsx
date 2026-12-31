import type { Metadata } from "next";
import Leaderboard from "@/components/arcade/leaderboard";

export const metadata: Metadata = {
  title: "Match, top players",
  description: "The ten best scores so far.",
};

export default function Page() {
  return <Leaderboard game="colormatch" />;
}
