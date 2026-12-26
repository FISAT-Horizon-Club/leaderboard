import type { Metadata } from "next";
import HistoryList from "./HistoryList";

export const metadata: Metadata = {
  title: "History — LDBoard",
};

export default function HistoryPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Every competition is kept here. Open one to make the whole website show it.
        </p>
      </div>
      <HistoryList />
    </div>
  );
}
