import type { SupabaseClient } from "@supabase/supabase-js";

/** Wraps a value for CSV. The ' stops Excel from running a team name as a formula. */
function cell(value: string | number | null) {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** Downloads every round's results as a file that opens in Excel. */
export async function exportResults(
  supabase: SupabaseClient,
  competition: { id: number; name: string },
) {
  const { data, error } = await supabase
    .from("leaderboard")
    .select("position, round_name, rank, team_name, round_score, cumulative_score, status")
    .eq("competition_id", competition.id)
    .order("position")
    .order("rank")
    .order("team_name");
  if (error) throw new Error(error.message);
  if (data.length === 0) throw new Error("There are no teams to export yet.");

  const lines = [
    ["Round", "Rank", "Team", "Round Score", "Total", "Status"],
    ...data.map((r) => [
      r.round_name, r.rank, r.team_name, r.round_score, r.cumulative_score, r.status ?? "pending",
    ]),
  ];
  const csv = "\uFEFF" + lines.map((line) => line.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${competition.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "results"} results.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
