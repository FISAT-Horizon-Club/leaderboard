
import type { Metadata } from "next";
import LeaderboardClient from "./leaderboard-client";

export const metadata: Metadata = {
  title: "Leaderboard — LDBoard",
};

export default async function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  // /leaderboard?competition=3 shows a past competition.
  const id = Number((await searchParams).competition) || undefined;
  return <LeaderboardClient key={id} competitionId={id} />;
}
