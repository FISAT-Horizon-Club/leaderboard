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
  const [picked, setPicked] = useState<number[] | null>(null); // null = just use Top N
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [version, setVersion] = useState(0); // goes up by 1 to reload the rankings

  // Load the rounds, and open the current one the first time.
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    getCompetition(supabase)
      .then(({ competition, rounds }) => {
        const current = rounds.find((r) => r.position === competition.current_round) ?? rounds[0];
        if (!current) return setError("There are no rounds yet.");
        setRounds(rounds);
        setRoundId((old) => old || String(current.id));
        setTopN((old) => old || String(current.qualify_count ?? 3));
      })
      .catch((error: Error) => setError(error.message));
  }, [version]);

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
    supabase
      .from("remarks")
      .select("team_id, comment")
      .eq("round_id", roundId)
      .then(({ data }) => {
        if (stale || !data) return;
        setRemarks(Object.fromEntries(data.map((r) => [r.team_id, r.comment])));
      });
    return () => {
      stale = true;
    };
  }, [roundId, version]);

  const count = Number(topN);
  const round = rounds.find((r) => String(r.id) === roundId);
  const nextRound = rounds.find((r) => r.position === (round?.position ?? 0) + 1);
  const isFinal = Boolean(round) && !nextRound;
  const locked = round?.is_locked ?? false;

  // Ticked teams: the admin's own choice, or the Top N if nothing was changed.
  const topTeams = (rankings ?? []).filter((r) => r.rank <= count).map((r) => r.team_id);
  const chosen = picked ?? topTeams;
  const canAdvance = Boolean(round && rankings?.length) && !locked && chosen.length > 0;

  function toggle(teamId: number) {
    setPicked(chosen.includes(teamId) ? chosen.filter((id) => id !== teamId) : [...chosen, teamId]);
  }

  async function handleAdvance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase || !round || !canAdvance) return;
    const question = nextRound
      ? `Send ${chosen.length} teams from “${round.name}” to “${nextRound.name}”? This locks “${round.name}”.`
      : `Announce ${chosen.length} winners and finish the competition?`;
    if (!window.confirm(question)) return;

    setPending(true);
    setError(null);
    setMessage(null);
    const { error } = await supabase.rpc("qualify_teams", {
      p_round_id: round.id,
      p_team_ids: chosen,
    });
    if (error) {
      setError(error.message);
    } else {
      setMessage(
        nextRound
          ? `Sent ${chosen.length} teams from “${round.name}” to “${nextRound.name}”.`
          : `Announced ${chosen.length} winners. The competition is finished.`,
      );
      setPicked(null);
      setVersion((v) => v + 1);
    }
    setPending(false);
  }

  async function handleUnlock() {
    const supabase = getSupabase();
    if (!supabase || !round) return;
    const question = `Unlock “${round.name}”? The results of this round and any later rounds are cleared, so you’ll need to choose the teams again. All marks are kept.`;
    if (!window.confirm(question)) return;

    setPending(true);
    setError(null);
    setMessage(null);
    const { error } = await supabase.rpc("unlock_round", { p_round_id: round.id });
    if (error) {
      setError(error.message);
    } else {
      setMessage(`“${round.name}” is unlocked. You can change its marks now.`);
      setPicked(null);
      setVersion((v) => v + 1);
    }
    setPending(false);
  }

  if (!isSupabaseConfigured) {
    return <p className="text-sm text-red-700">Supabase is not configured. Check .env.local.</p>;
  }

  return (
    <div className="max-w-2xl space-y-5">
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
              setRemarks({});
              setPicked(null);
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
        {round && !locked && (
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
                onChange={(e) => {
                  setTopN(e.target.value);
                  setPicked(null);
                }}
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

      {locked ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p>This round is locked. Its marks can’t be changed.</p>
          <button
            type="button"
            disabled={pending}
            onClick={handleUnlock}
            className="rounded-md border border-zinc-300 px-3 py-2 transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Unlock round
          </button>
        </div>
      ) : (
        <p className="text-sm text-zinc-500">
          The top teams are ticked for you. Tick or untick any team to choose yourself.
        </p>
      )}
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
                {!locked && (
                  <th scope="col" className="px-4 py-3 font-medium">
                    {isFinal ? "Winner" : "Send"}
                  </th>
                )}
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
                    (locked ? row.status === "qualified" : chosen.includes(row.team_id)) ? "bg-emerald-50 dark:bg-emerald-950/30" : ""
                  }`}
                >
                  {!locked && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Choose ${row.team_name}`}
                        disabled={pending}
                        checked={chosen.includes(row.team_id)}
                        onChange={() => toggle(row.team_id)}
                        className="size-4"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3 tabular-nums text-zinc-500">{row.rank}</td>
                  <td className="px-4 py-3 font-medium">
                    {row.team_name}
                    {remarks[row.team_id] && (
                      <p className="mt-1 max-w-xs text-xs font-normal break-words text-zinc-500">
                        {remarks[row.team_id]}
                      </p>
                    )}
                  </td>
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
