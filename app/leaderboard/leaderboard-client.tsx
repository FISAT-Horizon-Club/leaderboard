
"use client";

import { useEffect, useMemo, useState } from "react";
import { getCompetition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

type LeaderboardRow = {
  position: number;
  competition_id: number;
  round_id: number;
  round_name: string;
  team_id: number;
  team_name: string;
  round_score: number;
  criteria_scored: number;
  criteria_total: number;
  cumulative_score: number;
  rank: number;
  status: string | null;
};

type Round = {
  id: number;
  name: string;
  position: number;
  qualify_count: number | null;
};

type Filter = "All" | "Top 5" | "Top 3";

export default function LeaderboardClient({
  competitionId,
}: {
  competitionId?: number;
}) {
  const supabaseClient = getSupabase();

  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [accent, setAccent] = useState<string | null>(null);
  const [competitionName, setCompetitionName] = useState("Leaderboard");
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [loading, setLoading] = useState(Boolean(supabaseClient));
  const [notStarted, setNotStarted] = useState(false);
  const [hidden, setHidden] = useState<"no" | "admin" | "public">("no");
  const [error, setError] = useState(
    supabaseClient ? "" : "Supabase is not configured."
  );
  const [realtimeStatus, setRealtimeStatus] = useState(
    supabaseClient
      ? "Connecting to live updates..."
      : "Live updates unavailable"
  );

  useEffect(() => {
    if (!supabaseClient) return;

    const supabase = supabaseClient;

    async function loadLeaderboard() {
      // A hidden competition can be seen only by an admin.
      const { data: isHidden } = competitionId
        ? { data: false }
        : await supabase.rpc("newest_is_hidden");
      if (isHidden) {
        const { data: isAdmin } = await supabase.rpc("is_admin");
        setHidden(isAdmin ? "admin" : "public");
        if (!isAdmin) {
          setRows([]);
          setLoading(false);
          return;
        }
      } else {
        setHidden("no");
      }

      let current;
      try {
        current = await getCompetition(supabase, competitionId);
      } catch (err) {
        setError((err as Error).message);
        setLoading(false);
        return;
      }

      const { competition, rounds: availableRounds } = current;

      const { data: leaderboardData, error: leaderboardError } =
        await supabase
          .from("leaderboard")
          .select("*")
          .eq("competition_id", competition.id)
          .order("rank", { ascending: true });

      if (leaderboardError) {
        setError(leaderboardError.message);
        setLoading(false);
        return;
      }

      setError("");
      setRows((leaderboardData ?? []) as LeaderboardRow[]);
      setCompetitionName(competition.name);
      setAccent(competition.accent);
      setNotStarted(competition.status === "setup");
      setRounds(availableRounds);

      setSelectedRound((currentRound) => {
        if (availableRounds.some((round) => round.id === currentRound)) {
          return currentRound;
        }

        // Open the round that is being judged now.
        const active = availableRounds.find(
          (round) => round.position === competition.current_round
        );
        return (active ?? availableRounds[0])?.id ?? null;
      });

      setLoading(false);
    }

    // Load the leaderboard when the page first opens.
    void loadLeaderboard();

    // Listen for database changes and refresh the leaderboard view.
    const channel = supabase
      .channel("public-leaderboard-updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "scores",
        },
        () => {
          void loadLeaderboard();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "round_results",
        },
        () => {
          void loadLeaderboard();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rounds",
        },
        () => {
          void loadLeaderboard();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "competitions",
        },
        () => {
          void loadLeaderboard();
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("Live updates connected");
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setRealtimeStatus("Live updates unavailable");
        } else {
          setRealtimeStatus("Connecting to live updates...");
        }
      });

    // Also check every 15 seconds, in case the live connection drops
    // or the admin hides or shows the leaderboard.
    const timer = setInterval(() => void loadLeaderboard(), 15000);

    // Remove the subscription when the page component unmounts.
    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabaseClient, competitionId]);

  const selectedRoundInfo = rounds.find(
    (round) => round.id === selectedRound
  );

  const isFinal =
    selectedRoundInfo !== undefined &&
    selectedRoundInfo.position === rounds.length;

  const filteredRows = useMemo(() => {
    const roundRows = rows
      .filter((row) => row.round_id === selectedRound)
      .sort((a, b) => a.rank - b.rank);

    if (filter === "Top 5") return roundRows.filter((row) => row.rank <= 5);
    if (filter === "Top 3") return roundRows.filter((row) => row.rank <= 3);

    return roundRows;
  }, [rows, selectedRound, filter]);

  if (hidden === "public") {
    return (
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Leaderboard</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          The results are hidden for now. This page will update when they are
          published.
        </p>
      </div>
    );
  }

  return (
    <main className="space-y-6">
      <div
        className={accent ? "space-y-1 border-l-4 pl-4" : "space-y-1"}
        style={accent ? { borderColor: accent } : undefined}
      >
        <p className="text-sm font-medium text-zinc-500">
          Public standings
        </p>

        <h1 className="text-3xl font-bold tracking-tight">
          {competitionName}
        </h1>

        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Competition leaderboard and team rankings
        </p>

        <p className="text-xs text-zinc-500 print:hidden">
          {realtimeStatus}
        </p>
      </div>

      {hidden === "admin" && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          Hidden from the public. Only admins can see this.
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-zinc-200 p-8 text-center text-sm text-zinc-500 dark:border-zinc-800">
          Loading leaderboard...
        </div>
      ) : notStarted ? (
        <div className="rounded-xl border border-zinc-200 p-8 text-center dark:border-zinc-800">
          <p className="font-medium">The competition hasn&apos;t started yet.</p>
          <p className="mt-1 text-sm text-zinc-500">
            {rows.filter((row) => row.position === 1).length} teams are taking
            part. Rankings will appear here when it starts.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2 print:hidden">
              {(["All", "Top 5", "Top 3"] as Filter[]).map((item) => (
                <button
                  key={item}
                  onClick={() => setFilter(item)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    filter === item
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                      : "border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  {item}
                </button>
              ))}
              <button
                onClick={() => window.print()}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Print / PDF
              </button>
            </div>

            <select
              value={selectedRound ?? ""}
              onChange={(event) =>
                setSelectedRound(Number(event.target.value))
              }
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              {rounds.map((round) => (
                <option key={round.id} value={round.id}>
                  {round.name}
                </option>
              ))}
            </select>
          </div>

          {selectedRoundInfo?.qualify_count && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {isFinal
                ? `Top ${selectedRoundInfo.qualify_count} teams win. The final is ranked by the total of all rounds.`
                : `Top ${selectedRoundInfo.qualify_count} teams qualify for the next round.`}
            </p>
          )}

          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full min-w-[650px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                  <th className="px-5 py-4 font-semibold">Rank</th>
                  <th className="px-5 py-4 font-semibold">Team</th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Round score
                  </th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Cumulative
                  </th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Status
                  </th>
                </tr>
              </thead>

              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={`${row.round_id}-${row.team_id}`}
                    className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
                  >
                    <td className="px-5 py-4 font-semibold tabular-nums">
                      {row.rank === 1
                        ? "🥇"
                        : row.rank === 2
                          ? "🥈"
                          : row.rank === 3
                            ? "🥉"
                            : `#${row.rank}`}
                    </td>

                    <td className="px-5 py-4 font-medium">
                      {row.team_name}
                    </td>

                    <td className="px-5 py-4 text-right tabular-nums">
                      {row.round_score}
                    </td>

                    <td className="px-5 py-4 text-right tabular-nums">
                      {row.cumulative_score}
                    </td>

                    <td className="px-5 py-4 text-right capitalize text-zinc-500">
                      {isFinal && row.status === "qualified"
                        ? "🏆 Winner"
                        : row.status || "—"}
                    </td>
                  </tr>
                ))}

                {filteredRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-zinc-500"
                    >
                      No leaderboard results are available for this round yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-zinc-500">
            Showing {filteredRows.length} of{" "}
            {rows.filter((row) => row.round_id === selectedRound).length} teams
            in {selectedRoundInfo?.name ?? "this round"}.
          </p>
        </>
      )}
    </main>
  );
}
