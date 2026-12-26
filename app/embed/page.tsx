import type { Metadata } from "next";
import LeaderboardClient from "../leaderboard/leaderboard-client";

export const metadata: Metadata = {
  title: "Leaderboard — LDBoard",
};

/** The leaderboard without the menu, for showing inside another website. */
export default async function EmbedPage({ searchParams }: PageProps<"/embed">) {
  const id = Number((await searchParams).competition) || undefined;
  return <LeaderboardClient key={id} competitionId={id} />;
}
