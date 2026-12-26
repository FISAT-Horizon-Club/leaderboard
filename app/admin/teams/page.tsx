import type { Metadata } from "next";
import TeamsPanel from "./TeamsPanel";

export const metadata: Metadata = {
  title: "Teams — LDBoard",
};

export default function AdminTeamsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Teams</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Add or remove the teams in the competition.
        </p>
      </div>
      <TeamsPanel />
    </div>
  );
}
