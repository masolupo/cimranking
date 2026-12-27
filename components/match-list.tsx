import Image from "next/image";
import Link from "next/link";
import { Dices, Trophy } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { deleteMatch } from "@/app/actions";
import type { EloDelta } from "@/lib/rating";
import { publicImageUrl } from "@/lib/storage";
import type { MatchRow, PlayerCard } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils-app";

function Delta({ value }: { value: number | undefined }) {
  if (value === undefined) return null;
  return (
    <span
      className={cn(
        "text-sm font-semibold tabular-nums",
        value > 0 && "text-emerald-600 dark:text-emerald-400",
        value < 0 && "text-red-600 dark:text-red-400",
        value === 0 && "text-muted-foreground",
      )}
    >
      {value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "±0"}
    </span>
  );
}

export function MatchList({
  matches,
  players,
  canDelete = false,
  showGame = true,
  deltas,
  eloScope = "overall",
  className,
}: {
  matches: MatchRow[];
  players: Map<string, PlayerCard>;
  /** solo l'admin può cancellare le partite */
  canDelete?: boolean;
  showGame?: boolean;
  /** variazioni di Elo per partita e giocatore */
  deltas?: Map<string, Map<string, EloDelta>>;
  /** quale Elo mostrare: classifica generale o del gioco */
  eloScope?: keyof EloDelta;
  className?: string;
}) {
  if (matches.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Nessuna partita registrata.
      </p>
    );
  }

  return (
    <ul className={cn("grid gap-3", className)}>
      {matches.map((m) => {
        const winnerIds = new Set(m.match_winners.map((w) => w.player_id));
        const position = new Map(m.match_players.map((mp) => [mp.player_id, mp.position]));
        const present = m.match_players
          .map((mp) => players.get(mp.player_id))
          .filter((p): p is PlayerCard => !!p)
          .sort((a, b) => (position.get(a.id) ?? 99) - (position.get(b.id) ?? 99));
        const winners = present.filter((p) => winnerIds.has(p.id));
        const others = present.filter((p) => !winnerIds.has(p.id));
        const delta = (id: string) => deltas?.get(m.id)?.get(id)?.[eloScope];
        const cover = publicImageUrl("game-covers", m.game?.cover_path ?? null);

        return (
          <li key={m.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
            <div className="flex min-h-12 items-center gap-3 border-b px-3 py-2">
              {showGame && m.game && (
                <Link href={`/giochi/${m.game.slug}`} className="flex min-w-0 flex-1 items-center gap-2.5 hover:[&_.font-heading]:underline">
                  {cover ? (
                    <Image src={cover} alt="" width={32} height={32} className="size-8 shrink-0 rounded-md object-cover" />
                  ) : (
                    <span className="grid size-8 shrink-0 place-content-center rounded-md bg-secondary">
                      <Dices className="size-4 text-muted-foreground" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block font-heading leading-tight font-semibold wrap-anywhere">{m.game.name}</span>
                    <span className="block text-xs text-muted-foreground">{formatDate(m.played_at)}</span>
                  </span>
                </Link>
              )}
              {!(showGame && m.game) && (
                <span className="flex-1 text-sm text-muted-foreground">{formatDate(m.played_at)}</span>
              )}
              {canDelete && (
                <ActionButton
                  variant="ghost"
                  size="sm"
                  action={deleteMatch.bind(null, m.id)}
                  confirmText="Eliminare questa partita? Le monete verranno stornate."
                >
                  Elimina
                </ActionButton>
              )}
            </div>

            <ul className="grid gap-1 bg-gold/10 px-3 pt-1 pb-3">
              {winners.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 pt-2">
                  <Trophy className="size-4 shrink-0 text-amber-500" aria-label="Vincitore" />
                  <Link href={`/profilo/${p.id}`} className="flex min-w-0 flex-1 items-center gap-2.5 hover:underline">
                    <PlayerAvatar player={p} size="sm" />
                    <PlayerName name={p.display_name} className="flex-1 font-semibold" />
                  </Link>
                  <Delta value={delta(p.id)} />
                </li>
              ))}
            </ul>

            {others.length > 0 && (
              <ul className="grid gap-x-6 px-3 py-2">
                {others.map((p) => (
                  <li key={p.id} className="flex min-h-7 items-center gap-2.5 text-sm">
                    <span className="w-4 shrink-0 text-center text-xs text-muted-foreground tabular-nums">
                      {position.get(p.id) != null ? `${position.get(p.id)}°` : ""}
                    </span>
                    <Link href={`/profilo/${p.id}`} className="min-w-0 flex-1 text-muted-foreground hover:underline">
                      <PlayerName name={p.display_name} />
                    </Link>
                    <Delta value={delta(p.id)} />
                  </li>
                ))}
              </ul>
            )}
            {m.notes && <p className="mt-auto border-t px-3 py-2 text-sm italic text-muted-foreground">“{m.notes}”</p>}
          </li>
        );
      })}
    </ul>
  );
}
