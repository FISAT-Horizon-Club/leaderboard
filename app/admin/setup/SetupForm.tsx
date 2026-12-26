"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase";

type Criterion = { name: string; max: string };
type RoundInput = { name: string; count: string; criteria: Criterion[] };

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

export default function SetupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [rounds, setRounds] = useState([newRound("Round 1", "5"), newRound("Final", "3")]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
    if (!window.confirm(`Create “${name.trim()}”? The website will switch to it.`)) return;

    setPending(true);
    setError(null);
    const { error } = await supabase.rpc("create_competition", {
      p_name: name,
      p_rounds: rounds.map((r) => ({
        name: r.name.trim(),
        qualify_count: Number(r.count),
        criteria: r.criteria.map((c) => ({ name: c.name.trim(), max_marks: Number(c.max) })),
      })),
    });
    setPending(false);
    if (error) setError(error.message);
    else router.push("/admin/teams");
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
          {pending ? "Creating…" : "Create Competition"}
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
