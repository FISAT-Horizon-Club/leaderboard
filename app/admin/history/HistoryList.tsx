"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { exportResults } from "@/lib/exportResults";
import { getSupabase } from "@/lib/supabase";

type Item = {
  id: number;
  name: string;
  status: string;
  is_public: boolean;
  created_at: string | null;
  winners: string[];
};

const buttonClass =
  "rounded-md border border-zinc-300 px-3 py-2 text-sm transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800";

async function loadHistory(): Promise<Item[]> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured. Check .env.local.");
  const [competitions, qualified] = await Promise.all([
    supabase
      .from("competitions")
      .select("id, name, status, is_public, created_at")
      .order("opened_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase
      .from("leaderboard")
      .select("competition_id, position, team_name, rank")
      .eq("status", "qualified")
      .order("rank"),
  ]);
  const error = competitions.error ?? qualified.error;
  if (error) throw new Error(error.message);

  return competitions.data!.map((c) => {
    // The winners are the teams that qualified in the last round.
    const rows = qualified.data!.filter((r) => r.competition_id === c.id);
    const last = Math.max(...rows.map((r) => r.position));
    return {
      ...c,
      winners:
        c.status === "finished"
          ? rows.filter((r) => r.position === last).map((r) => r.team_name)
          : [],
    };
  });
}

export default function HistoryList() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    loadHistory()
      .then(setItems)
      .catch((error: Error) => setError(error.message));
  }, []);

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (error) {
      setError((error as Error).message);
    }
    setPending(false);
  }

  const open = (item: Item) =>
    run(async () => {
      const { error } = await getSupabase()!.rpc("open_competition", { p_id: item.id });
      if (error) throw new Error(error.message);
      setItems(await loadHistory());
    });

  const remove = (item: Item) => {
    const typed = window.prompt(
      `This permanently deletes “${item.name}” with its teams and marks. Type its name to confirm:`,
    );
    if (typed === null) return;
    if (typed.trim() !== item.name) return setError("The name didn’t match, so nothing was deleted.");
    run(async () => {
      const { data, error } = await getSupabase()!
        .from("competitions")
        .delete()
        .eq("id", item.id)
        .select("id");
      if (error) throw new Error(error.message);
      if (data.length === 0) throw new Error("Nothing was deleted. Check that you’re an admin.");
      setItems(await loadHistory());
    });
  };

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {items === null && !error && <p className="text-sm text-zinc-500">Loading…</p>}
      {items?.length === 0 && <p className="text-sm text-zinc-500">No competitions yet.</p>}

      <ul className="space-y-3">
        {items?.map((item, index) => (
          <li
            key={item.id}
            className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="space-y-1 text-sm">
              <h2 className="text-base font-medium break-words">
                {item.name}
                {index === 0 && (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-1 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Showing now
                  </span>
                )}
              </h2>
              <p className="text-zinc-600 dark:text-zinc-400">
                {item.status === "finished"
                  ? "Finished"
                  : item.status === "setup"
                    ? "Setup"
                    : "In progress"}
                {!item.is_public && ", hidden from the public"}
                {item.created_at &&
                  `, created ${new Date(item.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}`}
              </p>
              {item.winners.length > 0 && <p>🏆 {item.winners.join(", ")}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {index !== 0 && (
                <button type="button" disabled={pending} onClick={() => open(item)} className={buttonClass}>
                  Open
                </button>
              )}
              <Link href={`/leaderboard?competition=${item.id}`} className={buttonClass}>
                Results
              </Link>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => exportResults(getSupabase()!, item))}
                className={buttonClass}
              >
                Export
              </button>
              <Link href={`/admin/setup?from=${item.id}`} className={buttonClass}>
                Reuse setup
              </Link>
              {index !== 0 && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => remove(item)}
                  className="rounded-md px-3 py-2 text-sm text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
