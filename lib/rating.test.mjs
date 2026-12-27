// Test del calcolo della classifica: `npm test`
import { test } from "node:test";
import assert from "node:assert/strict";
import { rate } from "openskill";
import { applyMatch, computeRatings, points, RATING, standings, winnerOnly } from "./rating.ts";

let seq = 0;
const match = (players, winners, extra = {}) => ({
  id: `m${++seq}`,
  game_id: "g1",
  played_at: "2026-11-01",
  created_at: new Date(Date.UTC(2026, 10, 1, 0, 0, seq)).toISOString(),
  players,
  winners,
  ...extra,
});

/** generatore pseudo-casuale con seme fisso: test ripetibili */
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

test("perdere non fa mai salire, vincere fa sempre salire", () => {
  const rand = rng(42);
  const shapes = [
    [2, 1], // 1 contro 1
    [4, 1], // Farshore
    [8, 4], // Capitan Sonar
    [7, 3], // squadre diverse (3 contro 4)
    [5, 2], // due vincitori su cinque
    [6, 1], // uno contro tutti
  ];
  for (let i = 0; i < 3000; i++) {
    const [n, w] = shapes[i % shapes.length];
    const ids = Array.from({ length: n }, (_, k) => `p${k}`);
    const table = new Map(
      ids.map((id) => [id, { mu: 10 + rand() * 30, sigma: 1 + rand() * 7.33, played: 0, wins: 0 }]),
    );
    const before = new Map([...table].map(([id, r]) => [id, r.mu]));
    applyMatch(table, match(ids, ids.slice(0, w)));
    for (const [k, id] of ids.entries()) {
      const delta = table.get(id).mu - before.get(id);
      if (k < w) assert.ok(delta > 0, `vincitore ${id} non è salito (${n} giocatori, ${w} vincitori)`);
      else assert.ok(delta < 0, `perdente ${id} è salito (${n} giocatori, ${w} vincitori)`);
    }
  }
});

test("con due squadre il modello 'solo chi ha vinto' coincide con quello della libreria", () => {
  const rand = rng(7);
  const p = () => ({ mu: 10 + rand() * 30, sigma: 1 + rand() * 7.33 });
  for (const [a, b] of [[1, 1], [4, 4], [3, 4], [1, 5], [2, 3]]) {
    const teams = [Array.from({ length: a }, p), Array.from({ length: b }, p)];
    const ours = rate(teams, { rank: [1, 2], model: winnerOnly });
    const lib = rate(teams, { rank: [1, 2] });
    ours.flat().forEach((r, i) => {
      assert.ok(Math.abs(r.mu - lib.flat()[i].mu) < 1e-9);
      assert.ok(Math.abs(r.sigma - lib.flat()[i].sigma) < 1e-9);
    });
  }
});

test("un giocatore nuovo parte da 1000", () => {
  const { overall } = computeRatings([match(["a", "b"], ["a", "b"])]);
  assert.equal(points(overall.get("a")), 25 * RATING.scale);
});

test("se vincono tutti il punteggio non cambia, ma la partita conta", () => {
  const { overall } = computeRatings([match(["a", "b", "c"], ["a", "b", "c"])]);
  const a = overall.get("a");
  assert.equal(points(a), 1000);
  assert.equal(a.played, 1);
  assert.equal(a.wins, 1);
});

test("vincere a Farshore vale più che vincere a Capitan Sonar", () => {
  const farshore = computeRatings([match(["a", "b", "c", "d"], ["a"])]).overall;
  const sonar = computeRatings([
    match(["a", "b", "c", "d", "e", "f", "g", "h"], ["a", "b", "c", "d"]),
  ]).overall;
  assert.ok(points(farshore.get("a")) > points(sonar.get("a")));
  // e perdere a Farshore costa meno che perdere a Sonar
  assert.ok(points(farshore.get("b")) > points(sonar.get("e")));
});

test("conta l'ordine delle date, non quello di inserimento", () => {
  const m1 = match(["a", "b"], ["a"], { played_at: "2026-10-01" });
  const m2 = match(["a", "b"], ["b"], { played_at: "2026-10-02" });
  const m3 = match(["a", "b", "c"], ["c"], { played_at: "2026-10-03" });
  const x = computeRatings([m1, m2, m3]).overall;
  const y = computeRatings([m3, m1, m2]).overall;
  for (const id of ["a", "b", "c"]) assert.deepEqual(x.get(id), y.get(id));
});

test("classifiche per gioco separate da quella generale", () => {
  const { overall, byGame } = computeRatings([
    match(["a", "b"], ["a"], { game_id: "sonar" }),
    match(["a", "b"], ["b"], { game_id: "farshore" }),
  ]);
  assert.equal(overall.get("a").played, 2);
  assert.equal(byGame.get("sonar").get("a").played, 1);
  assert.ok(points(byGame.get("sonar").get("a")) > 1000);
  assert.ok(points(byGame.get("farshore").get("a")) < 1000);
});

test("in classifica solo chi ha almeno minMatches partite, gli altri in fondo senza posizione", () => {
  const matches = [];
  for (let i = 0; i < RATING.minMatches; i++) matches.push(match(["a", "b"], ["a"]));
  matches.push(match(["c", "a"], ["c"])); // c: 1 partita, vinta
  const rows = standings(computeRatings(matches).overall);
  assert.deepEqual(
    rows.map((r) => [r.player_id, r.rank]),
    [["a", 1], ["b", 2], ["c", null]],
  );
});

test("le variazioni per partita sommate danno il punteggio finale", () => {
  const ms = [
    match(["a", "b", "c", "d"], ["a"], { game_id: "farshore" }),
    match(["a", "b", "c", "d"], ["b", "c"], { game_id: "sonar" }),
    match(["a", "c"], ["c"], { game_id: "farshore" }),
  ];
  const { overall, byGame, deltas } = computeRatings(ms);
  for (const id of ["a", "b", "c", "d"]) {
    const sum = (key, gameId) =>
      ms
        .filter((m) => !gameId || m.game_id === gameId)
        .reduce((s, m) => s + (deltas.get(m.id).get(id)?.[key] ?? 0), 0);
    assert.equal(1000 + sum("overall"), points(overall.get(id)));
    if (byGame.get("farshore").has(id)) {
      assert.equal(1000 + sum("game", "farshore"), points(byGame.get("farshore").get(id)));
    }
  }
  // chi vince sale, chi perde scende
  assert.ok(deltas.get(ms[0].id).get("a").overall > 0);
  assert.ok(deltas.get(ms[0].id).get("b").overall < 0);
});

test("pari merito: stessi punti, stessa posizione", () => {
  const matches = [];
  for (let i = 0; i < RATING.minMatches; i++) matches.push(match(["a", "b", "c"], ["a", "b", "c"]));
  const rows = standings(computeRatings(matches).overall);
  assert.deepEqual(rows.map((r) => r.rank), [1, 1, 1]);
});

test("una partita con peso 0.5 sposta il punteggio la metà di una normale", () => {
  const base = { id: "m", game_id: "g", played_at: "2026-01-01", created_at: "2026-01-01", players: ["a", "b", "c"], winners: ["a"] };
  const full = computeRatings([base]).overall.get("a");
  const half = computeRatings([{ ...base, weight: 0.5 }]).overall.get("a");
  const start = 25;
  assert.ok(Math.abs(half.mu - start - (full.mu - start) / 2) < 1e-9);
});

test("con la classifica completa il secondo guadagna sul terzo e l'ultimo perde di più", () => {
  const m = { id: "r", game_id: "g", played_at: "2026-01-01", created_at: "2026-01-01", players: ["a", "b", "c", "d"], winners: ["a"], positions: { a: 1, b: 2, c: 3, d: 4 } };
  const t = computeRatings([m]).overall;
  assert.ok(t.get("a").mu > t.get("b").mu);
  assert.ok(t.get("b").mu > t.get("c").mu);
  assert.ok(t.get("c").mu > t.get("d").mu);
  const old = computeRatings([{ ...m, positions: undefined }]).overall;
  assert.ok(t.get("b").mu > old.get("b").mu, "il secondo sta meglio che con i soli vincitori");
});

test("classifica fra giocatori nuovi: distacchi regolari e simmetrici, il primo come una vittoria normale", () => {
  const ps = ["a", "b", "c", "d", "e", "f"];
  const m = { id: "s", game_id: "g", played_at: "2026-01-01", created_at: "2026-01-01", players: ps, winners: ["a"] };
  const d = computeRatings([{ ...m, positions: Object.fromEntries(ps.map((p, i) => [p, i + 1])) }]).deltas.get("s");
  const v = ps.map((p) => d.get(p).overall);
  for (let i = 0; i < 3; i++) assert.equal(v[i], -v[5 - i]);
  assert.ok(Math.abs((v[0] - v[1]) - (v[1] - v[2])) <= 1);
  const normal = computeRatings([m]).deltas.get("s").get("a").overall;
  assert.ok(Math.abs(v[0] - normal) <= 10);
});

test("classifica fra giocatori pari: punti simmetrici e a distanza regolare", () => {
  const ps = ["a", "b", "c", "d", "e", "f"];
  const m = { id: "s", game_id: "g", played_at: "2026-01-01", created_at: "2026-01-01", players: ps, winners: ["a"], positions: Object.fromEntries(ps.map((p, i) => [p, i + 1])) };
  const t = computeRatings([m]).overall;
  const d = ps.map((p) => t.get(p).mu - 25);
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(d[i] + d[5 - i]) < 1e-9);
  const step = d[0] - d[1];
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(d[i] - d[i + 1] - step) < 1e-9);
});
