import type { Metadata } from "next";
import SetupForm from "./SetupForm";

export const metadata: Metadata = {
  title: "New Competition — LDBoard",
};

export default async function AdminSetupPage({ searchParams }: PageProps<"/admin/setup">) {
  // /admin/setup?from=3 starts with the same rounds and criteria as competition 3.
  const from = Number((await searchParams).from) || undefined;
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">New Competition</h1>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Choose the rounds, what judges score, and how many teams go through. The website then
          switches to this competition. Older ones stay in History.
        </p>
      </div>
      <SetupForm key={from} mode="create" copyFrom={from} />
    </div>
  );
}
