"use client";

import { useEffect, useState } from "react";
import { getCompetition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

type Change = {
  id: number;
  changed_at: string;
  changed_by: string | null;
  round_name: string;
  team_name: string;
  criterion_name: string;
  old_marks: number | null;
  new_marks: number;
};

const LIMIT = 200;

async function loadChanges(): Promise<Change[]> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured. Check .env.local.");
  const { competition } = await getCompetition(supabase);
  const { data, error } = await supabase
    .from("score_log")
    .select("id, changed_at, changed_by, round_name, team_name, criterion_name, old_marks, new_marks")
    .eq("competition_id", competition.id)
    .order("id", { ascending: false })
    .limit(LIMIT);
  if (error) throw new Error(error.message);
  return data;
}

export default function ChangesTable() {
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      loadChanges()
        .then((changes) => {
          setChanges(changes);
          setError(null);
        })
        .catch((error: Error) => setError(error.message));
    load();
    // Check again every 5 seconds, to follow the judges while they work.
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-700 dark:text-red-400">
        {error}
      </p>
    );
  }
  if (!changes) return <p className="text-sm text-zinc-500">Loading…</p>;
  if (changes.length === 0) {
    return <p className="text-sm text-zinc-500">No marks have been given or changed yet.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-2xl text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              {["When", "Team", "Round", "Criterion", "Change", "By"].map((title) => (
                <th key={title} scope="col" className="px-4 py-3 font-medium">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {changes.map((c) => (
              <tr key={c.id} className="border-b border-zinc-200 last:border-b-0 dark:border-zinc-800">
                <td className="px-4 py-3 whitespace-nowrap text-zinc-500">
                  {new Date(c.changed_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </td>
                <td className="px-4 py-3 font-medium">{c.team_name}</td>
                <td className="px-4 py-3">{c.round_name}</td>
                <td className="px-4 py-3">{c.criterion_name}</td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                  {c.old_marks === null ? `New: ${c.new_marks}` : `${c.old_marks} → ${c.new_marks}`}
                </td>
                <td className="px-4 py-3 text-zinc-500">{c.changed_by ?? "Supabase dashboard"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {changes.length === LIMIT && (
        <p className="text-xs text-zinc-500">Showing the latest {LIMIT} changes.</p>
      )}
    </div>
  );
}
