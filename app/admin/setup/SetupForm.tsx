"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getCompetition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

// An id means it is already saved in the database.
type Criterion = { id?: number; name: string; max: string };
type RoundInput = { id?: number; name: string; count: string; criteria: Criterion[] };

const newRound = (name: string, count: string): RoundInput => ({
  name,
  count,
  criteria: [
    { name: "Innovation", max: "10" },
    { name: "Execution", max: "10" },
  ],
});

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";
const smallButton =
  "rounded-md border border-zinc-300 px-3 py-2 text-sm transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800";

/** Reads a saved competition into the form. */
async function loadForm(id: number | undefined, keepIds: boolean) {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured. Check .env.local.");
  const { competition, rounds } = await getCompetition(supabase, id);
  const { data: criteria, error } = await supabase
    .from("criteria")
    .select("id, round_id, name, max_marks")
    .in(
      "round_id",
      rounds.map((r) => r.id),
    )
    .order("id");
  if (error) throw new Error(error.message);
  return {
    id: competition.id,
    name: competition.name,
    rounds: rounds.map((r) => ({
      id: keepIds ? r.id : undefined,
      name: r.name,
      count: String(r.qualify_count ?? 3),
      criteria: criteria
        .filter((c) => c.round_id === r.id)
        .map((c) => ({
          id: keepIds ? (c.id as number) : undefined,
          name: String(c.name),
          max: String(c.max_marks),
        })),
    })),
  };
}

/** Used for a new competition, and for editing the one that is open. */
export default function SetupForm({
  mode,
  copyFrom,
}: {
  mode: "create" | "edit";
  copyFrom?: number;
}) {
  const editing = mode === "edit";
  const needsLoading = editing || copyFrom !== undefined;
  const router = useRouter();
  const [name, setName] = useState("");
  const [rounds, setRounds] = useState([newRound("Round 1", "5"), newRound("Final", "3")]);
  const [competitionId, setCompetitionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(needsLoading);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!needsLoading) return;
    loadForm(copyFrom, editing)
      .then((saved) => {
        if (editing) {
          setCompetitionId(saved.id);
          setName(saved.name);
        }
        setRounds(saved.rounds);
        setLoading(false);
      })
      .catch((error: Error) => setError(error.message));
  }, [copyFrom, editing, needsLoading]);

  function updateRound(index: number, change: Partial<RoundInput>) {
    setRounds((all) => all.map((r, i) => (i === index ? { ...r, ...change } : r)));
  }
  function updateCriterion(index: number, c: number, change: Partial<Criterion>) {
    updateRound(index, {
      criteria: rounds[index].criteria.map((item, i) => (i === c ? { ...item, ...change } : item)),
    });
  }
  function addRound() {
    // The last round is always the final, so new rounds go just before it.
    setRounds((all) => [...all.slice(0, -1), newRound(`Round ${all.length}`, "5"), all[all.length - 1]]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return setError("Supabase is not configured. Check .env.local.");
    if (!editing && !window.confirm(`Create “${name.trim()}”? The website will switch to it.`)) return;

    setPending(true);
    setError(null);
    const values = {
      p_name: name,
      p_rounds: rounds.map((r) => ({
        id: r.id,
        name: r.name.trim(),
        qualify_count: Number(r.count),
        criteria: r.criteria.map((c) => ({ id: c.id, name: c.name.trim(), max_marks: Number(c.max) })),
      })),
    };
    const { error } = editing
      ? await supabase.rpc("update_competition", { p_id: competitionId, ...values })
      : await supabase.rpc("create_competition", values);
    setPending(false);
    if (error) setError(error.message);
    else router.push(editing ? "/admin" : "/admin/teams");
  }

  if (loading) {
    return error ? (
      <p role="alert" className="text-sm text-red-700 dark:text-red-400">
        {error}
      </p>
    ) : (
      <p className="text-sm text-zinc-500">Loading…</p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <label htmlFor="competitionName" className="text-sm font-medium">
          Competition Name
        </label>
        <input
          id="competitionName"
          required
          pattern=".*\S.*"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
        />
      </div>

      {rounds.map((round, index) => {
        const isFinal = index === rounds.length - 1;
        const total = round.criteria.reduce((sum, c) => sum + (Number(c.max) || 0), 0);
        return (
          <fieldset
            key={index}
            className="space-y-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <legend className="px-1 text-sm font-medium">
              {isFinal ? "Final round" : `Round ${index + 1}`}
            </legend>

            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-40 flex-1 space-y-1 text-sm">
                <span>Round name</span>
                <input
                  required
                  pattern=".*\S.*"
                  value={round.name}
                  onChange={(e) => updateRound(index, { name: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="w-36 space-y-1 text-sm">
                <span>{isFinal ? "Winners" : "Teams that move on"}</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={round.count}
                  onChange={(e) => updateRound(index, { count: e.target.value })}
                  className={inputClass}
                />
              </label>
              <button
                type="button"
                disabled={rounds.length === 1}
                onClick={() => setRounds((all) => all.filter((_, i) => i !== index))}
                className={smallButton}
              >
                Remove round
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-sm">Criteria (total {total} marks)</p>
              {round.criteria.map((criterion, c) => (
                <div key={c} className="flex gap-2">
                  <input
                    aria-label={`Criterion ${c + 1} name`}
                    required
                    pattern=".*\S.*"
                    placeholder="Criterion"
                    value={criterion.name}
                    onChange={(e) => updateCriterion(index, c, { name: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    aria-label={`Criterion ${c + 1} maximum marks`}
                    type="number"
                    min={1}
                    required
                    placeholder="Max"
                    value={criterion.max}
                    onChange={(e) => updateCriterion(index, c, { max: e.target.value })}
                    className={`${inputClass} max-w-24`}
                  />
                  <button
                    type="button"
                    aria-label={`Remove criterion ${c + 1}`}
                    disabled={round.criteria.length === 1}
                    onClick={() =>
                      updateRound(index, { criteria: round.criteria.filter((_, i) => i !== c) })
                    }
                    className={smallButton}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  updateRound(index, { criteria: [...round.criteria, { name: "", max: "10" }] })
                }
                className={smallButton}
              >
                Add criterion
              </button>
            </div>
          </fieldset>
        );
      })}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={addRound} className={smallButton}>
          Add round
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          {pending ? "Saving…" : editing ? "Save Changes" : "Create Competition"}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
