import type { NextRequest } from "next/server";
import { getCompetition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

// Read only. Any website may use it, and it can see only what the public can see.
const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

/** GET /api/leaderboard, or /api/leaderboard?competition=3 for a past one. */
export async function GET(request: NextRequest) {
  const supabase = getSupabase();
  if (!supabase) return fail("Supabase is not configured.", 500);

  const id = Number(request.nextUrl.searchParams.get("competition")) || undefined;
  if (!id) {
    const { data: hidden } = await supabase.rpc("newest_is_hidden");
    if (hidden) return fail("The results are hidden for now.", 403);
  }

  try {
    const { competition, rounds } = await getCompetition(supabase, id);
    const { data, error } = await supabase
      .from("leaderboard")
      .select("round_id, rank, team_name, round_score, cumulative_score, status")
      .eq("competition_id", competition.id)
      .order("rank")
      .order("team_name");
    if (error) return fail(error.message, 500);

    return Response.json(
      {
        competition: competition.name,
        status: competition.status,
        currentRound: competition.current_round,
        rounds: rounds.map((round) => ({
          name: round.name,
          position: round.position,
          teams: data
            .filter((row) => row.round_id === round.id)
            .map((row) => ({
              rank: row.rank,
              team: row.team_name,
              roundScore: row.round_score,
              totalScore: row.cumulative_score,
              status: row.status ?? "pending",
            })),
        })),
      },
      { headers },
    );
  } catch (error) {
    return fail((error as Error).message, 404);
  }
}
