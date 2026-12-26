"use client";

import { usePathname } from "next/navigation";

export default function Footer() {
  if (usePathname() === "/embed") return null;
  return (
    <footer className="border-t border-zinc-200 py-4 text-center text-xs text-zinc-500 dark:border-zinc-800 print:hidden">
      LDBoard — Leaderboard + Judging
    </footer>
  );
}
