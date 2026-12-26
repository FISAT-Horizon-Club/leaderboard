import type { Metadata } from "next";
import ChangesTable from "./ChangesTable";

export const metadata: Metadata = {
  title: "Score Changes — LDBoard",
};

export default function ChangesPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Score Changes</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Who gave or changed each mark, newest first. New ones appear by themselves. This record can’t be edited.
        </p>
      </div>
      <ChangesTable />
    </div>
  );
}
