import type { Metadata } from "next";
import SharePanel from "./SharePanel";

export const metadata: Metadata = {
  title: "Share — LDBoard",
};

export default function SharePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Share</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Give people the leaderboard. They can look, but not change anything.
        </p>
      </div>
      <SharePanel />
    </div>
  );
}
