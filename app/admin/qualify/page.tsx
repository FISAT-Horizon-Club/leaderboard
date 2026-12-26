import type { Metadata } from "next";
import QualifyPanel from "./QualifyPanel";

export const metadata: Metadata = {
  title: "Qualify — LDBoard",
};

export default function AdminQualifyPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Qualify</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Check a round’s rankings, then send the top teams through. In the final, this picks the winners.
        </p>
      </div>
      <QualifyPanel />
    </div>
  );
}
