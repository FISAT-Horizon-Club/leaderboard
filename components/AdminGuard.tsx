"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

/**
 * Shows the admin pages only to a logged-in admin.
 * This only hides the pages. The database rules in schema.sql are what
 * actually stop other people from changing data.
 */
export default function AdminGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "allowed" | "denied">("checking");

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    async function check() {
      const { data } = await supabase!.auth.getSession();
      if (!data.session) return router.replace("/login");
      const { data: isAdmin } = await supabase!.rpc("is_admin");
      setState(isAdmin ? "allowed" : "denied");
    }
    check();

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  if (!isSupabaseConfigured) {
    return <p className="text-sm text-red-700">Supabase is not configured. Check .env.local.</p>;
  }
  if (state === "checking") return <p className="text-sm text-zinc-500">Checking login…</p>;
  if (state === "denied") {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-red-700 dark:text-red-400">Couldn’t confirm that this account is an admin.</p>
        <button type="button" className="underline" onClick={() => getSupabase()?.auth.signOut()}>
          Log out
        </button>
      </div>
    );
  }
  return children;
}
