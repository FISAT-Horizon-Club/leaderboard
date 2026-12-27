"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { exportResults } from "@/lib/exportResults";
import { getCompetition, type Competition, type Round } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

type Row = {
  round_id: number;
  team_name: string;
  rank: number;
  criteria_scored: number;
  criteria_total: number;
  status: "qualified" | "eliminated" | null;
};
const primaryButton =
  "rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white";
const secondaryButton =
  "rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800";

type Overview = { competition: Competition; rounds: Round[]; rows: Row[] };

async function loadOverview(): Promise<Overview> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured. Check .env.local.");
  const { competition, rounds } = await getCompetition(supabase);
  const { data, error } = await supabase
    .from("leaderboard")
    .select("round_id, team_name, rank, criteria_scored, criteria_total, status")
    .eq("competition_id", competition.id)
    .order("rank");
  if (error) throw new Error(error.message);
  return { competition, rounds, rows: data };
}

export default function Dashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadOverview()
      .then(setOverview)
      .catch((error: Error) => setError(error.message));
  }, []);

  async function setVisible(competition: Competition, isPublic: boolean) {
    setSaving(true);
    const { data, error } = await getSupabase()!
      .from("competitions")
      .update({ is_public: isPublic })
      .eq("id", competition.id)
      .select("id");
    setSaving(false);
    if (error || data.length === 0) {
      return setError(error?.message ?? "Nothing changed. Check that you’re logged in as an admin.");
    }
    setOverview(
      (old) => old && { ...old, competition: { ...old.competition, is_public: isPublic } },
    );
  }

  async function start(competition: Competition) {
    setSaving(true);
    const { error } = await getSupabase()!.rpc("start_competition", { p_id: competition.id });
    setSaving(false);
    if (error) return window.alert(error.message);
    setOverview((old) => old && { ...old, competition: { ...old.competition, status: "active" } });
  }

  if (error) {
    return (
      <div className="space-y-3 text-sm">
        <p role="alert" className="text-red-700 dark:text-red-400">
          {error}
        </p>
        <Link href="/admin/setup" className="underline">
          Set up a competition
        </Link>
      </div>
    );
  }
  if (!overview) return <p className="text-sm text-zinc-500">Loading…</p>;

  const { competition, rounds, rows } = overview;
  const round = rounds.find((r) => r.position === competition.current_round);
  const inRound = (r: Round) => rows.filter((row) => row.round_id === r.id);
  const isScored = (row: Row) => row.criteria_total > 0 && row.criteria_scored === row.criteria_total;

  const current = round ? inRound(round) : [];
  const scored = current.filter(isScored).length;
  const finished = competition.status === "finished";
  const inSetup = competition.status === "setup";
  const canStart = inSetup && current.length >= 2;
  const isFinal = round?.position === rounds.length;

  let next = { href: "/admin/scoring", label: "Enter scores" };
  if (finished) next = { href: "/leaderboard", label: "See the results" };
  else if (current.length === 0 || inSetup) next = { href: "/admin/teams", label: "Add teams" };
  else if (scored === current.length)
    next = { href: "/admin/qualify", label: isFinal ? "Announce winners" : "Choose who moves on" };

  const details = [
    { label: "Competition", value: competition.name },
    { label: "Status", value: finished ? "Finished" : inSetup ? "Setup" : "Active" },
    { label: "Current round", value: round ? `${round.name} (${round.position} of ${rounds.length})` : "-" },
    { label: "Teams scored in this round", value: `${scored} of ${current.length}` },
    { label: "Public leaderboard", value: competition.is_public ? "Visible to everyone" : "Hidden" },
  ];

  return (
    <div className="space-y-6">
      <dl className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {details.map((detail) => (
          <div
            key={detail.label}
            className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 last:border-b-0 dark:border-zinc-800"
          >
            <dt className="text-sm text-zinc-600 dark:text-zinc-400">{detail.label}</dt>
            <dd className="text-right text-sm font-medium">{detail.value}</dd>
          </div>
        ))}
      </dl>

      {inSetup && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {canStart
            ? `${current.length} teams are ready. Judges can give marks after you start.`
            : "Add at least 2 teams, then start the competition."}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {canStart ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => start(competition)}
            className={primaryButton}
          >
            Start competition
          </button>
        ) : (
          <Link href={next.href} className={primaryButton}>
            Next: {next.label}
          </Link>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={() => setVisible(competition, !competition.is_public)}
          className={secondaryButton}
        >
          {competition.is_public ? "Hide leaderboard" : "Show leaderboard"}
        </button>
        <Link href="/admin/edit" className={secondaryButton}>
          Edit competition
        </Link>
        <Link href="/admin/changes" className={secondaryButton}>
          Score changes
        </Link>
        <Link href="/admin/share" className={secondaryButton}>
          Share
        </Link>
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            exportResults(getSupabase()!, competition).catch((e: Error) => window.alert(e.message))
          }
          className={secondaryButton}
        >
          Export results
        </button>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Rounds</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {rounds.map((r) => {
            const teams = inRound(r);
            const through = teams.filter((row) => row.status === "qualified");
            const last = r.position === rounds.length;
            return (
              <li
                key={r.id}
                className="space-y-1 rounded-lg border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <p className="font-medium">
                  {r.name} {r.is_locked && <span className="text-zinc-500">(locked)</span>}
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  {teams.length === 0 ? "No teams yet" : `${teams.length} teams`}
                </p>
                {through.length > 0 && (
                  <p className="text-emerald-700 dark:text-emerald-400">
                    {last ? "Winners: " : "Moved on: "}
                    {through.map((row) => row.team_name).join(", ")}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
