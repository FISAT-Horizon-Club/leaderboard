"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getCompetition, type Round } from "@/lib/competition";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Ranking = {
  team_id: number;
  team_name: string;
  rank: number;
  round_score: number;
  cumulative_score: number;
  status: "qualified" | "eliminated" | null;
};

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

export default function QualifyPanel() {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [roundId, setRoundId] = useState("");
  const [rankings, setRankings] = useState<Ranking[] | null>(null);
  const [topN, setTopN] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [version, setVersion] = useState(0); // goes up by 1 to reload the rankings

  // Load the rounds once, and open the current one.
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    getCompetition(supabase)
      .then(({ competition, rounds }) => {
        const current = rounds.find((r) => r.position === competition.current_round) ?? rounds[0];
        if (!current) return setError("There are no rounds yet.");
        setRounds(rounds);
        setRoundId(String(current.id));
        setTopN(String(current.qualify_count ?? 3));
      })
      .catch((error: Error) => setError(error.message));
  }, []);

  // Load the rankings whenever the round changes.
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !roundId) return;
    let stale = false;
    supabase
      .from("leaderboard")
      .select("team_id, team_name, rank, round_score, cumulative_score, status")
      .eq("round_id", roundId)
      .order("rank")
      .order("team_name")
      .then(({ data, error }) => {
        if (stale) return;
        if (error) setError(error.message);
        else setRankings(data);
      });
    return () => {
      stale = true;
    };
  }, [roundId, version]);

  const count = Number(topN);
  const round = rounds.find((r) => String(r.id) === roundId);
  const nextRound = rounds.find((r) => r.position === (round?.position ?? 0) + 1);
  const isFinal = Boolean(round) && !nextRound;
  const canAdvance = Boolean(round && rankings?.length) && Number.isInteger(count) && count > 0;

  async function handleAdvance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase || !round || !canAdvance) return;
    const question = nextRound
      ? `Send the top ${count} from “${round.name}” to “${nextRound.name}”?`
      : `Announce the top ${count} as winners and finish the competition?`;
    if (!window.confirm(question)) return;

    setPending(true);
    setError(null);
    setMessage(null);
    const { error } = await supabase.rpc("advance_top_n", { p_round_id: round.id, p_n: count });
    if (error) {
      setError(error.message);
    } else {
      setMessage(
        nextRound
          ? `Sent the top ${count} from “${round.name}” to “${nextRound.name}”.`
          : `Announced the top ${count}. The competition is finished.`,
      );
      setVersion((v) => v + 1);
    }
    setPending(false);
  }

  if (!isSupabaseConfigured) {
    return <p className="text-sm text-red-700">Supabase is not configured. Check .env.local.</p>;
  }

  return (
    <div className="max-w-xl space-y-5">
      <form onSubmit={handleAdvance} className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1 space-y-1">
          <label htmlFor="round" className="text-sm font-medium">
            Round
          </label>
          <select
            id="round"
            value={roundId}
            disabled={pending}
            onChange={(e) => {
              const selected = rounds.find((r) => String(r.id) === e.target.value);
              setRoundId(e.target.value);
              setTopN(String(selected?.qualify_count ?? 3));
              setRankings(null);
              setError(null);
              setMessage(null);
            }}
            className={inputClass}
          >
            {rounds.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        {round && (
          <>
            <div className="w-24 space-y-1">
              <label htmlFor="topN" className="text-sm font-medium">
                {isFinal ? "Winners" : "Top Teams"}
              </label>
              <input
                id="topN"
                type="number"
                min={1}
                required
                value={topN}
                onChange={(e) => setTopN(e.target.value)}
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={pending || !canAdvance}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
            >
              {pending ? "Saving…" : isFinal ? "Announce Winners" : "Send to Next Round"}
            </button>
          </>
        )}
      </form>

      {isFinal && (
        <p className="text-sm text-zinc-500">The final is ranked by the total of all rounds.</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
          {message}
        </p>
      )}

      {rankings === null ? (
        !error && <p className="text-sm text-zinc-500">Loading rankings…</p>
      ) : rankings.length === 0 ? (
        <p className="text-sm text-zinc-500">No teams in this round yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th scope="col" className="px-4 py-3 font-medium">Rank</th>
                <th scope="col" className="px-4 py-3 font-medium">Team</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Round Score</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Total</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rankings.map((row) => (
                <tr
                  key={row.team_id}
                  className={`border-b border-zinc-200 last:border-b-0 dark:border-zinc-800 ${
                    row.rank <= count ? "bg-emerald-50 dark:bg-emerald-950/30" : ""
                  }`}
                >
                  <td className="px-4 py-3 tabular-nums text-zinc-500">{row.rank}</td>
                  <td className="px-4 py-3 font-medium">{row.team_name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.round_score}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.cumulative_score}</td>
                  <td className="px-4 py-3 capitalize text-zinc-600 dark:text-zinc-400">
                    {isFinal && row.status === "qualified" ? "Winner" : (row.status ?? "Pending")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
