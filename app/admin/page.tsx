import type { Metadata } from "next";
import Dashboard from "./Dashboard";

export const metadata: Metadata = {
  title: "Admin — LDBoard",
};

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Where the competition is now, and what to do next.
        </p>
      </div>
      <Dashboard />
    </div>
  );
}
