/** Monete date da record_match (SQL) a ogni partita. */
export const RULES = {
  win: { coins: 30 },
  participation: { coins: 10 },
  /** percentuale del prezzo restituita quando si rivende un oggetto (vedi sell_item in SQL) */
  sellPercent: 70,
} as const;

/** Monete ricevute vendendo un oggetto: stesso calcolo intero del database. */
export function sellPrice(price: number) {
  return Math.floor((price * RULES.sellPercent) / 100);
}

/** masolupo: l'unico che può bannare (controllato anche dal database). */
export const BAN_OWNER_ID = "c3f9c838-0138-4d78-a828-8de31d85465c";
