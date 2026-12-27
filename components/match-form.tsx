"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Trophy } from "lucide-react";
import { toast } from "sonner";
import { recordMatch } from "@/app/actions";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Game, PlayerCard } from "@/lib/types";
import { cn } from "@/lib/utils";

function today() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function MatchForm({
  games,
  players,
  currentUserId,
  defaultGameSlug,
}: {
  games: Game[];
  players: PlayerCard[];
  currentUserId: string;
  defaultGameSlug?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [gameId, setGameId] = useState(
    games.find((g) => g.slug === defaultGameSlug)?.id ?? games[0]?.id ?? "",
  );
  const [playedAt, setPlayedAt] = useState(today);
  const [selected, setSelected] = useState<string[]>([currentUserId]);
  const [winnerIds, setWinnerIds] = useState<string[]>([]);
  // "ranked": classifica completa (giochi a punteggio), altrimenti solo chi ha vinto
  const [mode, setMode] = useState<"winners" | "ranked">("winners");
  const [positions, setPositions] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");

  function togglePlayer(id: string) {
    const next = selected.includes(id) ? selected.filter((p) => p !== id) : [...selected, id];
    setSelected(next);
    setWinnerIds((prev) => prev.filter((w) => next.includes(w)));
    setPositions((prev) => Object.fromEntries(Object.entries(prev).filter(([id, pos]) => next.includes(id) && pos <= next.length)));
  }

  function toggleWinner(id: string) {
    setWinnerIds((prev) => (prev.includes(id) ? prev.filter((w) => w !== id) : [...prev, id]));
  }

  const selectedPlayers = players.filter((p) => selected.includes(p.id));
  const rankedComplete = selected.every((id) => positions[id] !== undefined);
  const canSubmit =
    gameId &&
    selected.length >= 2 &&
    (mode === "ranked" ? rankedComplete : winnerIds.length > 0) &&
    !pending;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const ranked = mode === "ranked";
    const best = ranked ? Math.min(...selected.map((id) => positions[id])) : 0;
    startTransition(async () => {
      const res = await recordMatch({
        gameId,
        playedAt,
        playerIds: selected,
        winnerIds: ranked ? selected.filter((id) => positions[id] === best) : winnerIds,
        positions: ranked ? selected.map((id) => positions[id]) : undefined,
        notes,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success);
      const slug = games.find((g) => g.id === gameId)?.slug;
      router.push(slug ? `/giochi/${slug}` : "/");
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
      <div className="contents lg:grid lg:gap-8">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="grid gap-2">
          <Label htmlFor="game">Gioco</Label>
          <select
            id="game"
            value={gameId}
            onChange={(e) => setGameId(e.target.value)}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          >
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="played-at">Data</Label>
          <Input
            id="played-at"
            type="date"
            value={playedAt}
            max={today()}
            onChange={(e) => setPlayedAt(e.target.value)}
            className="h-11 text-base"
            required
          />
        </div>
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">
          1. Chi ha giocato? <span className="text-muted-foreground">({selected.length} selezionati, minimo 2)</span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {players.map((p) => {
            const on = selected.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => togglePlayer(p.id)}
                className={cn(
                  "relative flex min-h-14 items-center gap-2 rounded-xl border bg-card px-3 pt-3 pb-2 text-left text-sm font-medium transition-colors",
                  "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  on ? "border-primary bg-primary/10" : "hover:bg-muted",
                )}
              >
                <PlayerAvatar player={p} size="sm" />
                <PlayerName name={p.display_name} className="flex-1" />
                {on && <Check className="absolute top-1.5 right-1.5 size-4 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </fieldset>

      </div>

      <div className="contents lg:sticky lg:top-24 lg:grid lg:gap-6 lg:rounded-xl lg:border lg:bg-card lg:p-5">
      <fieldset className="grid gap-3" disabled={selected.length < 2}>
        <legend className="mb-3 text-sm font-medium">2. Com&apos;è finita?</legend>
        <div role="radiogroup" aria-label="Risultato" className="grid grid-cols-2 gap-1 rounded-xl border bg-muted p-1">
          {(
            [
              ["winners", "Chi ha vinto"],
              ["ranked", "Classifica"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "min-h-10 rounded-lg text-sm font-medium transition-colors",
                "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                mode === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {selected.length < 2 ? (
          <p className="text-sm text-muted-foreground">Seleziona almeno 2 giocatori.</p>
        ) : mode === "ranked" ? (
          <ul className="grid gap-2">
            {selectedPlayers.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                <PlayerAvatar player={p} size="sm" />
                <PlayerName name={p.display_name} className="flex-1 text-sm font-medium" />
                {positions[p.id] === 1 && <Trophy className="size-4 text-amber-500" aria-hidden="true" />}
                <select
                  aria-label={`Posizione di ${p.display_name}`}
                  value={positions[p.id] ?? ""}
                  onChange={(e) =>
                    setPositions((prev) => {
                      const next = { ...prev };
                      if (e.target.value) next[p.id] = Number(e.target.value);
                      else delete next[p.id];
                      return next;
                    })
                  }
                  className="h-10 w-20 rounded-lg border border-input bg-background px-2 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                >
                  <option value="">–</option>
                  {selectedPlayers.map((_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}°
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        ) : (
          <div role="group" aria-label="Vincitori" className="flex flex-wrap gap-2">
            {selectedPlayers.map((p) => {
              const on = winnerIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggleWinner(p.id)}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                    "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    on ? "border-amber-500 bg-gold/30" : "bg-card hover:bg-muted",
                  )}
                >
                  {on && <Trophy className="size-4 text-amber-600" aria-hidden="true" />}
                  {p.display_name}
                </button>
              );
            })}
          </div>
        )}
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="notes">Note (facoltative)</Label>
        <Textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={280}
          placeholder="es. rimonta all'ultimo turno"
          className="text-base"
        />
      </div>

      <div className="sticky bottom-20 z-10 flex flex-col gap-2 rounded-xl border bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <Button type="submit" size="lg" className="h-12 text-base" disabled={!canSubmit}>
          {pending ? "Salvataggio…" : "Registra partita"}
        </Button>
      </div>
      </div>
    </form>
  );
}
