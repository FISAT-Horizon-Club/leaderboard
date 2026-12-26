import type { Metadata } from "next";
import JudgesPanel from "./JudgesPanel";

export const metadata: Metadata = {
  title: "Judges — LDBoard",
};

export default function JudgesPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Judges</h1>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Judges can open only the Scoring page. All judges share one set of marks for each team, and
          Score changes shows who gave each mark.
        </p>
      </div>
      <JudgesPanel />
    </div>
  );
}
