"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getCompetition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

type Team = { id: number; name: string };

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

async function fetchTeams() {
  const supabase = getSupabase();
  if (!supabase) {
    return { data: null, error: { message: "Supabase is not configured. Check .env.local." } };
  }
  try {
    const { competition } = await getCompetition(supabase);
    const { data, error } = await supabase
      .from("teams")
      .select("id, name")
      .eq("competition_id", competition.id)
      .order("name");
    return { data, error };
  } catch (error) {
    return { data: null, error: error as Error };
  }
}

export default function TeamsPanel() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const refresh = useCallback(
    () =>
      fetchTeams().then(({ data, error }) => {
        if (error) setError(error.message);
        else setTeams(data);
      }),
    [],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabase();
    const teamName = name.trim();
    if (!supabase || !teamName) return;

    setPending(true);
    setError(null);
    try {
      // Every team must belong to a competition.
      const { competition } = await getCompetition(supabase);
      const { error } = await supabase
        .from("teams")
        .insert({ name: teamName, competition_id: competition.id });
      if (error) {
        setError(error.code === "23505" ? `“${teamName}” already exists.` : error.message);
      } else {
        setName("");
        await refresh();
      }
    } catch (error) {
      setError((error as Error).message);
    }
    setPending(false);
  }

  async function handleDelete(team: Team) {
    const supabase = getSupabase();
    if (!supabase || !window.confirm(`Delete “${team.name}” and all its scores? This can’t be undone.`)) return;

    setPending(true);
    setError(null);
    const { data, error } = await supabase.from("teams").delete().eq("id", team.id).select("id");
    if (error) {
      setError(error.message);
    } else if (data.length === 0) {
      // Row level security blocks a delete without raising an error.
      setError("Nothing was deleted. Check that you’re signed in and allowed to delete teams.");
    } else {
      await refresh();
    }
    setPending(false);
  }

  return (
    <div className="max-w-md space-y-5">
      <form onSubmit={handleAdd} className="flex items-end gap-2">
        <div className="flex-1 space-y-1">
          <label htmlFor="teamName" className="text-sm font-medium">
            Team Name
          </label>
          <input
            id="teamName"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          Add Team
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {teams === null ? (
        !error && <p className="text-sm text-zinc-500">Loading teams…</p>
      ) : teams.length === 0 ? (
        <p className="text-sm text-zinc-500">No teams yet. Add the first one above.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {teams.map((team) => (
            <li key={team.id} className="flex items-center justify-between gap-4 px-4 py-2">
              <span className="min-w-0 break-words text-sm font-medium">{team.name}</span>
              <button
                type="button"
                disabled={pending}
                onClick={() => handleDelete(team)}
                aria-label={`Delete ${team.name}`}
                className="rounded-md px-3 py-1.5 text-sm text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
