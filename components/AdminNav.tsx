"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useRole } from "./AdminGuard";

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/scoring", label: "Scoring" },
  { href: "/admin/qualify", label: "Qualify" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/admin/judges", label: "Judges" },
  { href: "/admin/history", label: "History" },
  { href: "/admin/setup", label: "New Competition" },
] as const;

export default function AdminNav() {
  const pathname = usePathname();
  const role = useRole();
  const visible =
    role === "admin"
      ? links
      : links.filter((l) => l.href === "/admin/scoring" || l.href === "/leaderboard");

  return (
    <nav className="border-b border-zinc-200 dark:border-zinc-800">
      <ul className="flex flex-wrap items-center gap-1 text-sm">
        {visible.map((link) => {
          const isActive =
            link.href === "/admin" ? pathname === "/admin" : pathname.startsWith(link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-block rounded-md px-3 py-2 transition-colors ${
                  isActive
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => getSupabase()?.auth.signOut()}
            className="inline-block rounded-md px-3 py-2 text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            Log out
          </button>
        </li>
      </ul>
    </nav>
  );
}
