import type { SupabaseClient } from "@supabase/supabase-js";

export type Competition = {
  id: number;
  name: string;
  status: string;
  current_round: number;
  is_public: boolean;
  accent: string | null;
};
export type Round = {
  id: number;
  name: string;
  position: number;
  qualify_count: number | null;
  is_locked: boolean;
};

/**
 * A competition and its rounds. Without an id, this is the one that was
 * opened last, which is what every page shows.
 */
export async function getCompetition(supabase: SupabaseClient, id?: number) {
  const competitions = supabase
    .from("competitions")
    .select("id, name, status, current_round, is_public, accent")
    .order("opened_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  const { data: competition, error } = await (id ? competitions.eq("id", id) : competitions)
    .maybeSingle<Competition>();
  if (error) throw new Error(error.message);
  if (!competition) throw new Error(id ? "That competition wasn’t found." : "There is no competition yet.");

  const { data: rounds, error: roundsError } = await supabase
    .from("rounds")
    .select("id, name, position, qualify_count, is_locked")
    .eq("competition_id", competition.id)
    .order("position")
    .returns<Round[]>();
  if (roundsError) throw new Error(roundsError.message);

  return { competition, rounds: rounds ?? [] };
}
