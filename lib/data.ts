import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeRatings, standings, type PlayerRating, type RatedMatch } from "@/lib/rating";
import type { LeaderboardRow, MatchRow, PlayerCard } from "@/lib/types";

const MATCH_SELECT =
  "id, played_at, created_at, created_by, notes, game:games(name, slug, cover_path), match_players(player_id, position), match_winners(player_id)";

/** Supabase restituisce al massimo 1000 righe per richiesta: si legge a pagine. */
const PAGE = 1000;

type MatchResultRow = {
  id: string;
  game_id: string;
  played_at: string;
  created_at: string;
  match_players: { player_id: string; position: number | null }[];
  match_winners: { player_id: string }[];
};

/**
 * Punteggi OpenSkill di tutti, rigiocando tutte le partite (vedi lib/rating.ts).
 * Calcolati una volta per richiesta anche se più parti della pagina li usano.
 */
const getRatings = cache(async (supabase: SupabaseClient) => {
  // Le partite di L'impostore sono veloci: contano la metà sul punteggio.
  const { data: quick } = await supabase.from("games").select("id").eq("slug", "impostore");
  const halfWeight = new Set((quick ?? []).map((g: { id: string }) => g.id));
  const matches: RatedMatch[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("matches")
      .select("id, game_id, played_at, created_at, match_players(player_id, position), match_winners(player_id)")
      .order("played_at")
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1)
      .returns<MatchResultRow[]>();
    if (error) throw new Error(`Impossibile leggere le partite: ${error.message}`);
    for (const m of data) {
      matches.push({
        id: m.id,
        game_id: m.game_id,
        played_at: m.played_at,
        created_at: m.created_at,
        players: m.match_players.map((p) => p.player_id),
        winners: m.match_winners.map((p) => p.player_id),
        positions: m.match_players.every((p) => p.position !== null)
          ? Object.fromEntries(m.match_players.map((p) => [p.player_id, p.position as number]))
          : undefined,
        weight: halfWeight.has(m.game_id) ? 0.5 : 1,
      });
    }
    if (data.length < PAGE) break;
  }
  return computeRatings(matches);
});

/** Unisce la classifica ai dati dei giocatori (nome, avatar, cosmetici). */
async function toLeaderboard(supabase: SupabaseClient, table: Map<string, PlayerRating> | undefined) {
  const cards = playersById(await getPlayerCards(supabase));
  // i bannati spariscono dalle classifiche; il loro punteggio resta calcolato
  const visible = new Map([...(table ?? [])].filter(([id]) => !cards.get(id)?.banned));
  return standings(visible).flatMap((row): LeaderboardRow[] => {
    const card = cards.get(row.player_id);
    if (!card) return [];
    return [
      {
        ...row,
        display_name: card.display_name,
        avatar_url: card.avatar_url,
        crown: card.crown,
        frame: card.frame,
        title: card.title,
        aura: card.aura,
        title_style: card.title_style,
      },
    ];
  });
}

/** Ordine: posizione (pari merito sui punti), poi più vittorie, meno partite; in fondo chi è in valutazione. */
export async function getOverallLeaderboard(supabase: SupabaseClient) {
  const { overall } = await getRatings(supabase);
  return toLeaderboard(supabase, overall);
}

export async function getGameLeaderboard(supabase: SupabaseClient, gameId: string) {
  const { byGame } = await getRatings(supabase);
  return toLeaderboard(supabase, byGame.get(gameId));
}

/** Variazione di Elo di ogni giocatore in ogni partita (id partita → id giocatore → variazione). */
export async function getEloDeltas(supabase: SupabaseClient) {
  return (await getRatings(supabase)).deltas;
}

/** Riga del giocatore nella classifica generale e in quella di ogni gioco giocato. */
export async function getPlayerStandings(supabase: SupabaseClient, playerId: string) {
  const { overall, byGame } = await getRatings(supabase);
  const overallRow = (await toLeaderboard(supabase, overall)).find((r) => r.player_id === playerId) ?? null;
  const perGame: (LeaderboardRow & { game_id: string })[] = [];
  for (const [gameId, table] of byGame) {
    if (!table.has(playerId)) continue;
    const row = (await toLeaderboard(supabase, table)).find((r) => r.player_id === playerId);
    if (row) perGame.push({ ...row, game_id: gameId });
  }
  perGame.sort((a, b) => b.points - a.points);
  return { overall: overallRow, perGame };
}

export async function getMatches(
  supabase: SupabaseClient,
  opts: { gameId?: string; playerId?: string; limit?: number } = {},
) {
  let matchIds: string[] | null = null;
  if (opts.playerId) {
    const { data } = await supabase
      .from("match_players")
      .select("match_id")
      .eq("player_id", opts.playerId);
    matchIds = (data ?? []).map((r) => r.match_id as string);
    if (matchIds.length === 0) return [];
  }

  let q = supabase
    .from("matches")
    .select(MATCH_SELECT)
    .order("played_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 20);
  if (opts.gameId) q = q.eq("game_id", opts.gameId);
  if (matchIds) q = q.in("id", matchIds);

  const { data } = await q.returns<MatchRow[]>();
  return data ?? [];
}

/** Giocatori con il profilo completato. Una sola lettura per richiesta. */
export const getPlayerCards = cache(async (supabase: SupabaseClient) => {
  const { data } = await supabase
    .from("player_cards")
    .select("*")
    .order("display_name")
    .returns<PlayerCard[]>();
  return data ?? [];
});

/** Giocatori non bannati: quelli che si possono scegliere ed elencare. */
export async function getActivePlayerCards(supabase: SupabaseClient) {
  return (await getPlayerCards(supabase)).filter((p) => !p.banned);
}

export function playersById(players: PlayerCard[]) {
  return new Map(players.map((p) => [p.id, p]));
}
