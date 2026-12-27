"use client";

import { useCallback, useEffect, useState } from "react";
import { getCompetition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

type Round = {
  id: number;
  position: number;
  name: string;
  qualify_count: number | null;
  is_locked: boolean;
};

type Team = {
  id: number;
  name: string;
};

type Criterion = {
  id: number;
  name: string;
  max_marks: number;
};

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-900 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

function database() {
  const client = getSupabase();

  if (!client) {
    throw new Error("Supabase is not configured.");
  }

  return client;
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

async function getEligibleTeams(round: Round) {
  const supabase = database();

  const { data, error } = await supabase
    .from("leaderboard")
    .select("team_id, team_name")
    .eq("round_id", round.id)
    .order("team_name");

  if (error) throw new Error(error.message);

  return data.map((row) => ({
    id: Number(row.team_id),
    name: String(row.team_name),
  }));
}

export default function ScoringPage() {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [criteria, setCriteria] = useState<Criterion[]>([]);

  const [round, setRound] = useState<Round | null>(null);
  const [notStarted, setNotStarted] = useState(false);
  const [teamId, setTeamId] = useState("");

  const [marks, setMarks] = useState<Record<number, string>>({});
  const [remark, setRemark] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Shows a round with its teams and criteria.
  const openRound = useCallback(async (selected: Round | null) => {
    setRound(selected);
    setTeams([]);
    setCriteria([]);
    setTeamId("");
    setMarks({});
    setRemark("");
    setEditing(false);
    setDirty(false);
    setError("");
    setSuccess("");

    if (!selected) return;

    setLoading(true);

    try {
      const supabase = database();

      const [teamData, criteriaResult] = await Promise.all([
        getEligibleTeams(selected),

        supabase
          .from("criteria")
          .select("id, name, max_marks")
          .eq("round_id", selected.id)
          .order("id"),
      ]);

      if (criteriaResult.error) {
        throw new Error(criteriaResult.error.message);
      }

      setTeams(teamData);
      setCriteria(criteriaResult.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadRounds() {
      try {
        const supabase = database();

        const { competition, rounds } = await getCompetition(supabase);

        if (!active) return;

        setRounds(rounds);
        setNotStarted(competition.status === "setup");

        // Start on the round that is being judged now.
        await openRound(
          rounds.find((r) => r.position === competition.current_round) ?? null
        );
      } catch (err) {
        if (active) setError(errorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRounds();

    return () => {
      active = false;
    };
  }, [openRound]);

  function clearScores() {
    setTeamId("");
    setMarks({});
    setRemark("");
    setEditing(false);
    setDirty(false);
    setError("");
    setSuccess("");
  }

  function canChangeSelection() {
    return !dirty || window.confirm("Discard unsaved marks?");
  }

  async function handleRoundChange(value: string) {
    if (!canChangeSelection()) return;

    await openRound(rounds.find((r) => r.id === Number(value)) ?? null);
  }

  async function handleTeamChange(value: string) {
    if (!canChangeSelection()) return;

    clearScores();

    if (!value || !round) return;

    setLoading(true);

    try {
      const supabase = database();

      const { data, error } = await supabase
        .from("scores")
        .select("criterion_id, marks")
        .eq("team_id", Number(value))
        .in(
          "criterion_id",
          criteria.map((c) => c.id)
        );

      if (error) throw new Error(error.message);

      const { data: savedRemark, error: remarkError } = await supabase
        .from("remarks")
        .select("comment")
        .eq("team_id", Number(value))
        .eq("round_id", round.id)
        .maybeSingle();

      if (remarkError) throw new Error(remarkError.message);

      const existing: Record<number, string> = {};

      data.forEach((score) => {
        existing[score.criterion_id] =
          String(score.marks ?? "");
      });

      setTeamId(value);
      setMarks(existing);
      setRemark(savedRemark?.comment ?? "");
      setEditing(data.length > 0);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function handleMarksChange(id: number, value: string) {
    setMarks((previous) => ({
      ...previous,
      [id]: value,
    }));

    setDirty(true);
    setSuccess("");
    setError("");
  }

  const totalMarks = criteria.reduce(
    (sum, c) => sum + Number(marks[c.id] || 0),
    0
  );

  const maximumMarks = criteria.reduce(
    (sum, c) => sum + Number(c.max_marks),
    0
  );

  const validMarks =
    criteria.length > 0 &&
    criteria.every((c) => {
      const value = marks[c.id];

      return (
        value !== undefined &&
        value !== "" &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0 &&
        Number(value) <= c.max_marks
      );
    });

  async function saveScores() {
    if (!round || !teamId || !validMarks || saving || !dirty) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const supabase = database();

      const { data: auth } = await supabase.auth.getUser();

      if (!auth.user) {
        throw new Error("Please log in before saving scores.");
      }

      const eligibleTeams = await getEligibleTeams(round);

      if (!eligibleTeams.some((t) => t.id === Number(teamId))) {
        throw new Error("This team is no longer eligible.");
      }

      const scores = criteria.map((c) => ({
        team_id: Number(teamId),
        criterion_id: c.id,
        marks: Number(marks[c.id]),
      }));

      const { error } = await supabase
        .from("scores")
        .upsert(scores, {
          onConflict: "team_id,criterion_id",
        });

      if (error) throw new Error(error.message);

      // An empty remark means there is nothing to keep.
      const comment = remark.trim();
      const { error: remarkError } = comment
        ? await supabase
            .from("remarks")
            .upsert(
              { team_id: Number(teamId), round_id: round.id, comment },
              { onConflict: "team_id,round_id" }
            )
        : await supabase
            .from("remarks")
            .delete()
            .eq("team_id", Number(teamId))
            .eq("round_id", round.id);

      if (remarkError) {
        throw new Error("Marks saved, but not the remark: " + remarkError.message);
      }

      setSuccess(
        editing
          ? "Scores updated successfully."
          : "Scores saved successfully."
      );

      setEditing(true);
      setDirty(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const selectedTeam = teams.find(
    (team) => team.id === Number(teamId)
  );

  const busy = loading || saving;
  const locked = round?.is_locked ?? false;
  const closed = locked || notStarted;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Scoring
        </h1>

        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Enter and manage team scores for each round.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="round" className="text-sm font-medium">
            Select Round
          </label>

          <select
            id="round"
            className={inputClass}
            value={round?.id ?? ""}
            disabled={busy}
            onChange={(e) => handleRoundChange(e.target.value)}
          >
            <option value="">Choose a round</option>

            {rounds.map((r) => (
              <option key={r.id} value={r.id}>
                Round {r.position} - {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="team" className="text-sm font-medium">
            Select Team
          </label>

          <select
            id="team"
            className={inputClass}
            value={teamId}
            disabled={
              busy || !round || !teams.length || !criteria.length
            }
            onChange={(e) => handleTeamChange(e.target.value)}
          >
            <option value="">Choose a team</option>

            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <p className="text-sm text-zinc-500">
          Loading data...
        </p>
      )}

      {!loading && !error && rounds.length === 0 && (
        <p className="text-sm text-zinc-500">
          No rounds available.
        </p>
      )}

      {notStarted && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          The competition hasn&apos;t started yet. After an admin starts it on
          the Dashboard, refresh this page to give marks.
        </p>
      )}

      {locked && !loading && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          This round is locked because its teams have already been chosen. To
          change marks, an admin must unlock it on the Qualify page.
        </p>
      )}

      {round && !loading && !error && teams.length === 0 && (
  <p className="rounded-lg border border-zinc-300 p-5 text-sm dark:border-zinc-700">
    No teams in this round yet.
  </p>
)}

      {round && !loading && !error && criteria.length === 0 && (
        <p className="text-sm text-zinc-500">
          No criteria configured for this round.
        </p>
      )}

      {teamId && !loading && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveScores();
          }}
          className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 p-5 dark:border-zinc-800">
            <div>
              <h2 className="text-lg font-semibold">
                {selectedTeam?.name}
              </h2>

              <p className="text-sm text-zinc-500">
                {round?.name}
              </p>
            </div>

            <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium dark:bg-zinc-800">
              {editing ? "Edit Scores" : "New Scores"}
            </span>
          </div>

          <div className="space-y-5 p-5">
            {criteria.map((c) => {
              const value = marks[c.id] ?? "";

              const invalid =
                value !== "" &&
                (Number(value) < 0 ||
                  Number(value) > c.max_marks);

              return (
                <div key={c.id}>
                  <div className="flex items-center justify-between gap-4">
                    <label
                      htmlFor={"criterion-" + c.id}
                      className="text-sm font-medium"
                    >
                      {c.name}
                    </label>

                    <div className="flex items-center gap-3">
                      <input
                        id={"criterion-" + c.id}
                        type="number"
                        min={0}
                        max={c.max_marks}
                        step="any"
                        required
                        disabled={saving || closed}
                        placeholder="0"
                        className={inputClass + " max-w-24 text-right"}
                        value={value}
                        onChange={(e) =>
                          handleMarksChange(c.id, e.target.value)
                        }
                      />

                      <span className="w-12 text-sm text-zinc-500">
                        / {c.max_marks}
                      </span>
                    </div>
                  </div>

                  {invalid && (
                    <p className="mt-1 text-right text-xs text-red-500">
                      Enter marks between 0 and {c.max_marks}.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-zinc-200 p-5 dark:border-zinc-800">
            <label htmlFor="remark" className="text-sm font-medium">
              Remarks (optional, only judges and admins can see this)
            </label>
            <textarea
              id="remark"
              rows={3}
              maxLength={500}
              disabled={saving || closed}
              className={inputClass}
              value={remark}
              onChange={(e) => {
                setRemark(e.target.value);
                setDirty(true);
                setSuccess("");
                setError("");
              }}
            />
          </div>

          <div className="space-y-4 border-t border-zinc-200 p-5 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="font-medium">Total Score</span>

              <span className="text-xl font-semibold tabular-nums">
                {Number(totalMarks.toFixed(4))}
                <span className="text-base text-zinc-500">
                  {" "}/ {maximumMarks}
                </span>
              </span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: maximumMarks
                    ? Math.max(
                        0,
                        Math.min(100, totalMarks / maximumMarks * 100)
                      ) + "%"
                    : "0%",
                }}
              />
            </div>

            <button
              type="submit"
              disabled={!validMarks || busy || !dirty || closed}
              className="w-full rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {saving
                ? "Saving..."
                : editing
                ? "Update Scores"
                : "Save Scores"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="text-sm text-emerald-500">
          {success}
        </p>
      )}
    </div>
  );
}
