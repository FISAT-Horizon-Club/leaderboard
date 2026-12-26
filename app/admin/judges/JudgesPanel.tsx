"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase";
import { toEmail } from "@/lib/username";

type Judge = { user_id: string; name: string; email: string };

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

async function loadJudges(): Promise<Judge[]> {
  const { data, error } = await getSupabase()!.rpc("list_judges");
  if (error) throw new Error(error.message);
  return data;
}

export default function JudgesPanel() {
  const [judges, setJudges] = useState<Judge[] | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    loadJudges()
      .then(setJudges)
      .catch((error: Error) => setError(error.message));
  }, []);

  async function run(call: string, values: Record<string, string>) {
    setPending(true);
    setError(null);
    try {
      const { error } = await getSupabase()!.rpc(call, values);
      if (error) throw new Error(error.message);
      setJudges(await loadJudges());
      setName("");
      setUsername("");
    } catch (error) {
      setError((error as Error).message);
    }
    setPending(false);
  }

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run("add_judge", { p_email: toEmail(username), p_name: name });
  }

  function handleRemove(judge: Judge) {
    if (!window.confirm(`Remove ${judge.name} as a judge? Marks they gave are kept.`)) return;
    run("remove_judge", { p_user_id: judge.user_id });
  }

  return (
    <div className="max-w-xl space-y-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
        <li>In Supabase, open Authentication, then Users, and add the judge’s login.</li>
        <li>Add the same username or email here.</li>
      </ol>

      <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1 space-y-1 text-sm">
          <span>Judge’s name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="min-w-40 flex-1 space-y-1 text-sm">
          <span>Username or email</span>
          <input
            required
            autoComplete="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          Add Judge
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {judges === null ? (
        !error && <p className="text-sm text-zinc-500">Loading…</p>
      ) : judges.length === 0 ? (
        <p className="text-sm text-zinc-500">No judges yet. Admins can always enter marks too.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {judges.map((judge) => (
            <li key={judge.user_id} className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
              <div className="min-w-0 break-words">
                <p className="font-medium">{judge.name}</p>
                <p className="text-zinc-500">{judge.email}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                aria-label={`Remove ${judge.name}`}
                onClick={() => handleRemove(judge)}
                className="rounded-md px-3 py-1.5 text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
