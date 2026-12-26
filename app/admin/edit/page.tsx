import type { Metadata } from "next";
import SetupForm from "../setup/SetupForm";

export const metadata: Metadata = {
  title: "Edit Competition — LDBoard",
};

export default function EditPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Edit Competition</h1>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Names can be changed any time. Rounds and criteria that already have marks can’t be
          removed.
        </p>
      </div>
      <SetupForm mode="edit" />
    </div>
  );
}
