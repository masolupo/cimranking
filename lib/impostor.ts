/** Consigliato: 1 impostore fino a 5 giocatori, 2 fino a 8, poi 3. */
export function defaultImpostors(players: number) {
  return players <= 5 ? 1 : players <= 8 ? 2 : 3;
}

/** Massimo impostori ammesso (devono essere meno della metà). */
export function maxImpostors(players: number) {
  return Math.max(1, Math.ceil(players / 2) - 1);
}

/** Estrae `count` indici casuali distinti tra 0 e `n - 1`. */
export function pickImpostors(n: number, count: number) {
  const pool = Array.from({ length: n }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
