import type { Metadata } from "next";
import SetupForm from "./SetupForm";

export const metadata: Metadata = {
  title: "New Competition — LDBoard",
};

export default function AdminSetupPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">New Competition</h1>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Choose the rounds, what judges score, and how many teams go through. The website then
          switches to this competition. Older ones stay saved in the database.
        </p>
      </div>
      <SetupForm />
    </div>
  );
}
