import type { SupabaseClient } from "@supabase/supabase-js";

export type Competition = {
  id: number;
  name: string;
  status: string;
  current_round: number;
  is_public: boolean;
};
export type Round = {
  id: number;
  name: string;
  position: number;
  qualify_count: number | null;
  is_locked: boolean;
};

/** The newest competition and its rounds. Every page uses this one. */
export async function getCompetition(supabase: SupabaseClient) {
  const { data: competition, error } = await supabase
    .from("competitions")
    .select("id, name, status, current_round, is_public")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle<Competition>();
  if (error) throw new Error(error.message);
  if (!competition) throw new Error("There is no competition yet.");

  const { data: rounds, error: roundsError } = await supabase
    .from("rounds")
    .select("id, name, position, qualify_count, is_locked")
    .eq("competition_id", competition.id)
    .order("position")
    .returns<Round[]>();
  if (roundsError) throw new Error(roundsError.message);

  return { competition, rounds: rounds ?? [] };
}
