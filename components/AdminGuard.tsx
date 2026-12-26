"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Role = "admin" | "judge";

const RoleContext = createContext<Role | null>(null);
/** The role of the person who is logged in. */
export const useRole = () => useContext(RoleContext);

const JUDGE_HOME = "/admin/scoring";

/**
 * Admins can open every admin page. Judges can open only Scoring.
 * This only hides the pages. The database rules in the supabase folder are what
 * actually stop other people from changing data.
 */
export default function AdminGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [role, setRole] = useState<Role | "checking" | "none">("checking");

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    async function check() {
      const { data } = await supabase!.auth.getSession();
      if (!data.session) return router.replace("/login");
      const { data: found } = await supabase!.rpc("my_role");
      setRole((found as Role | null) ?? "none");
    }
    check();

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  const wrongPage = role === "judge" && pathname !== JUDGE_HOME;
  useEffect(() => {
    if (wrongPage) router.replace(JUDGE_HOME);
  }, [wrongPage, router]);

  if (!isSupabaseConfigured) {
    return <p className="text-sm text-red-700">Supabase is not configured. Check .env.local.</p>;
  }
  if (role === "none") {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-red-700 dark:text-red-400">
          Couldn’t confirm that this account is an admin or a judge.
        </p>
        <button type="button" className="underline" onClick={() => getSupabase()?.auth.signOut()}>
          Log out
        </button>
      </div>
    );
  }
  if (role === "checking" || wrongPage) {
    return <p className="text-sm text-zinc-500">Checking login…</p>;
  }
  return <RoleContext value={role}>{children}</RoleContext>;
}
