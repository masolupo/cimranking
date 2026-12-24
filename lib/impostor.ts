import type { SupabaseClient } from "@supabase/supabase-js";

export type ImpostorStatus = "playing" | "voting" | "result" | "done";

export type ImpostorRoom = {
  id: string;
  host_id: string;
  status: ImpostorStatus;
  use_hint: boolean;
  track_words: boolean;
  secret_vote: boolean;
  impostor_count: number;
  rounds: number;
  turn: number;
  vote_stage: number;
  ejected: string[];
  final_word: string | null;
  final_impostors: string[] | null;
  match_id: string | null;
  created_at: string;
};

export type ImpostorSeat = { player_id: string; seat: number };
export type ImpostorSecret = { role: "innocent" | "impostor"; shown: string | null };
export type ImpostorClue = { turn: number; player_id: string; text: string };
export type ImpostorVote = { stage: number; voter_id: string; target_id: string };

export type ImpostorSnapshot = {
  room: ImpostorRoom;
  seats: ImpostorSeat[];
  secret: ImpostorSecret | null;
  clues: ImpostorClue[];
  votes: ImpostorVote[];
};

/** Consigliato: 1 impostore fino a 5 giocatori, 2 fino a 8, poi 3. */
export function defaultImpostors(players: number) {
  return players <= 5 ? 1 : players <= 8 ? 2 : 3;
}

/** Massimo impostori ammesso (devono essere meno della metà). */
export function maxImpostors(players: number) {
  return Math.max(1, Math.ceil(players / 2) - 1);
}

/** Legge lo stato di una partita; le regole di sicurezza (RLS) decidono cosa si vede. */
export async function fetchImpostorSnapshot(
  supabase: SupabaseClient,
  roomId: string,
): Promise<ImpostorSnapshot | null> {
  const [room, seats, secret, clues, votes] = await Promise.all([
    supabase.from("impostor_rooms").select("*").eq("id", roomId).maybeSingle<ImpostorRoom>(),
    supabase
      .from("impostor_room_players")
      .select("player_id, seat")
      .eq("room_id", roomId)
      .order("seat")
      .returns<ImpostorSeat[]>(),
    supabase
      .from("impostor_secrets")
      .select("role, shown")
      .eq("room_id", roomId)
      .maybeSingle<ImpostorSecret>(),
    supabase
      .from("impostor_clues")
      .select("turn, player_id, text")
      .eq("room_id", roomId)
      .order("turn")
      .returns<ImpostorClue[]>(),
    supabase
      .from("impostor_votes")
      .select("stage, voter_id, target_id")
      .eq("room_id", roomId)
      .returns<ImpostorVote[]>(),
  ]);
  if (!room.data) return null;
  return {
    room: room.data,
    seats: seats.data ?? [],
    secret: secret.data ?? null,
    clues: clues.data ?? [],
    votes: votes.data ?? [],
  };
}
