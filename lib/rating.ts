// Classifica con OpenSkill (Weng-Lin, modello Plackett-Luce).
// Il calcolo rigioca tutte le partite in ordine di data ogni volta: così resta
// giusto anche con partite registrate in ritardo o eliminate dall'admin.
//
// File senza alias "@/" e senza sintassi solo-TypeScript (enum, ecc.):
// lo eseguono anche i test con `node --test`.
import { rate, rating, type Model, type Rating } from "openskill";

export const RATING = {
  /** punti mostrati = bravura stimata (mu) × scale: un giocatore nuovo parte da 1000 */
  scale: 40,
  /** partite minime (in quel gioco, o in totale) per entrare in classifica */
  minMatches: 3,
} as const;

export type RatedMatch = {
  id: string;
  game_id: string;
  played_at: string;
  created_at: string;
  players: string[];
  winners: string[];
  /** posizione d'arrivo per giocatore (giochi a punteggio); assente = si sa solo chi ha vinto */
  positions?: Record<string, number>;
  /** quanto pesa la partita sul punteggio (1 = normale, 0.5 = metà); assente = 1 */
  weight?: number;
};

export type PlayerRating = Rating & { played: number; wins: number };

export type Standing = {
  player_id: string;
  /** posizione con pari merito (1, 1, 2, ...); null = meno di minMatches partite */
  rank: number | null;
  points: number;
  played: number;
  wins: number;
  win_rate: number;
};

/** Quanto Elo ha preso o perso un giocatore in una partita, nella generale e nel gioco. */
export type EloDelta = { overall: number; game: number };

export type Ratings = {
  overall: Map<string, PlayerRating>;
  byGame: Map<string, Map<string, PlayerRating>>;
  /** id partita → id giocatore → variazione */
  deltas: Map<string, Map<string, EloDelta>>;
};

export function points(r: Rating) {
  return Math.round(r.mu * RATING.scale);
}

function chronological(a: RatedMatch, b: RatedMatch) {
  return (
    a.played_at.localeCompare(b.played_at) ||
    a.created_at.localeCompare(b.created_at) ||
    a.id.localeCompare(b.id)
  );
}

function get(table: Map<string, PlayerRating>, id: string) {
  let r = table.get(id);
  if (!r) {
    r = { ...rating(), played: 0, wins: 0 };
    table.set(id, r);
  }
  return r;
}

function set(table: Map<string, PlayerRating>, id: string, r: Rating) {
  const cur = get(table, id);
  cur.mu = r.mu;
  cur.sigma = r.sigma;
}

// Valori predefiniti di OpenSkill (beta = 25/6, kappa = 0.0001).
const BETA_SQ = (25 / 6) ** 2;
const KAPPA = 1e-4;

/**
 * Plackett-Luce quando si sa SOLO chi ha vinto. Il modello vede una partita come
 * una serie di tappe: chi vince fra tutti, poi chi vince fra i rimasti, e così via.
 * Se non si conosce l'ordine dei perdenti, la formula esatta è la sola prima tappa
 * (le altre, sommate su tutti gli ordini possibili, valgono 1). È lo stesso calcolo
 * del modello predefinito della libreria, fermato alla prima tappa: la libreria
 * invece tratterebbe i perdenti "secondi a pari merito" come un pareggio fra loro,
 * e un perdente debole potrebbe salire.
 *
 * La prima squadra è quella che ha vinto. Con due squadre il risultato coincide
 * con il modello predefinito (lo verifica un test).
 */
export const winnerOnly: Model = (teams) => {
  const stats = teams.map((team) => ({
    mu: team.reduce((s, p) => s + p.mu, 0),
    sigSq: team.reduce((s, p) => s + p.sigma ** 2, 0),
  }));
  const c = Math.sqrt(stats.reduce((s, t) => s + t.sigSq + BETA_SQ, 0));
  const sumQ = stats.reduce((s, t) => s + Math.exp(t.mu / c), 0);

  return teams.map((team, i) => {
    const { mu, sigSq } = stats[i];
    const quotient = Math.exp(mu / c) / sumQ;
    const omega = ((i === 0 ? 1 : 0) - quotient) * (sigSq / c);
    const gamma = Math.sqrt(sigSq) / c;
    const delta = quotient * (1 - quotient) * (sigSq / c ** 2) * gamma;
    return team.map((p) => ({
      mu: p.mu + (p.sigma ** 2 / sigSq) * omega,
      sigma: p.sigma * Math.sqrt(Math.max(1 - (p.sigma ** 2 / sigSq) * delta, KAPPA)),
    }));
  });
};

/**
 * Aggiorna una tabella con una partita. Sappiamo solo chi ha vinto, quindi:
 * - un solo vincitore (es. Farshore): il vincitore contro ognuno degli altri,
 *   ciascuno per conto suo; fra i perdenti non si stabilisce nulla.
 * - più vincitori (es. Capitan Sonar, Avalon): squadra dei vincitori contro
 *   squadra dei perdenti.
 * - hanno vinto tutti (cooperativo): la partita conta tra le giocate ma il
 *   punteggio non cambia.
 * - classifica completa (giochi a punteggio): duelli 1 contro 1 fra tutte le
 *   coppie secondo il piazzamento, in media: il secondo prende meno del primo
 *   ma più del terzo, e così via.
 */
export function applyMatch(table: Map<string, PlayerRating>, match: RatedMatch) {
  const players = [...new Set(match.players)];
  const winners = players.filter((id) => match.winners.includes(id));
  const losers = players.filter((id) => !match.winners.includes(id));

  for (const id of players) {
    const r = get(table, id);
    r.played += 1;
    if (winners.includes(id)) r.wins += 1;
  }
  if (winners.length === 0 || losers.length === 0) return;

  const current = (id: string) => rating({ mu: get(table, id).mu, sigma: get(table, id).sigma });
  const pos = match.positions;
  const ranked = !!pos && players.every((id) => pos[id] !== undefined);

  let groups: string[][];
  let updated: Rating[][];
  if (ranked) {
    // classifica completa ("Elo a più giocatori"): ogni coppia è un duello 1 contro 1
    // (chi è arrivato davanti vince, stessa posizione = pareggio) e ognuno prende la
    // media dei suoi duelli. Così il distacco fra un posto e l'altro è regolare e una
    // partita in tanti non pesa più di una normale.
    groups = players.map((id) => [id]);
    const start = players.map(current);
    const sum = players.map(() => ({ mu: 0, sigma: 0 }));
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const [[a], [b]] = rate([[start[i]], [start[j]]], { rank: [pos[players[i]], pos[players[j]]] });
        sum[i].mu += a.mu - start[i].mu;
        sum[i].sigma += a.sigma - start[i].sigma;
        sum[j].mu += b.mu - start[j].mu;
        sum[j].sigma += b.sigma - start[j].sigma;
      }
    }
    const duels = players.length - 1;
    updated = start.map((r, i) => [
      rating({ mu: r.mu + sum[i].mu / duels, sigma: r.sigma + sum[i].sigma / duels }),
    ]);
  } else {
    groups = winners.length === 1 ? [winners, ...losers.map((id) => [id])] : [winners, losers];
    updated = rate(
      groups.map((ids) => ids.map(current)),
      { rank: groups.map((_, i) => i + 1), model: winnerOnly },
    );
  }
  const w = match.weight ?? 1;
  groups.forEach((ids, g) =>
    ids.forEach((id, k) => {
      const before = get(table, id);
      const after = updated[g][k];
      set(table, id, {
        mu: before.mu + w * (after.mu - before.mu),
        sigma: before.sigma + w * (after.sigma - before.sigma),
      });
    }),
  );
}

/** Rigioca tutte le partite: classifica generale (tutti i giochi insieme) e per gioco. */
export function computeRatings(matches: RatedMatch[]): Ratings {
  const overall = new Map<string, PlayerRating>();
  const byGame = new Map<string, Map<string, PlayerRating>>();
  const deltas = new Map<string, Map<string, EloDelta>>();
  const shown = (table: Map<string, PlayerRating>, id: string) => {
    const r = table.get(id);
    return r ? points(r) : points(rating());
  };
  for (const match of [...matches].sort(chronological)) {
    let game = byGame.get(match.game_id);
    if (!game) {
      game = new Map();
      byGame.set(match.game_id, game);
    }
    const players = [...new Set(match.players)];
    const before = players.map((id) => [shown(overall, id), shown(game, id)]);
    applyMatch(overall, match);
    applyMatch(game, match);
    deltas.set(
      match.id,
      new Map(
        players.map((id, i) => [
          id,
          { overall: shown(overall, id) - before[i][0], game: shown(game, id) - before[i][1] },
        ]),
      ),
    );
  }
  return { overall, byGame, deltas };
}

/**
 * Classifica ordinata: prima chi ha almeno minMatches partite (per punti, poi più
 * vittorie, meno partite), poi chi è ancora "in valutazione" (rank null).
 */
export function standings(table: Map<string, PlayerRating> | undefined): Standing[] {
  const rows: Standing[] = [...(table ?? new Map<string, PlayerRating>())].map(([player_id, r]) => ({
    player_id,
    rank: null,
    points: points(r),
    played: r.played,
    wins: r.wins,
    win_rate: Math.round((100 * r.wins) / r.played),
  }));

  const byScore = (a: Standing, b: Standing) =>
    b.points - a.points || b.wins - a.wins || a.played - b.played;
  const ranked = rows.filter((r) => r.played >= RATING.minMatches).sort(byScore);
  const pending = rows
    .filter((r) => r.played < RATING.minMatches)
    .sort((a, b) => b.played - a.played || byScore(a, b));

  let rank = 0;
  ranked.forEach((row, i) => {
    if (i === 0 || row.points !== ranked[i - 1].points) rank += 1;
    row.rank = rank;
  });
  return [...ranked, ...pending];
}
