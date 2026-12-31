import type { Metadata } from "next";
import Leaderboard from "@/components/arcade/leaderboard";

export const metadata: Metadata = {
  title: "Tap, top players",
  description: "The ten best scores so far.",
};

export default function Page() {
  return <Leaderboard game="click" />;
}
