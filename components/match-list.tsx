import Link from "next/link";
import { Trophy } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { PlayerAvatar } from "@/components/player-avatar";
import { deleteMatch } from "@/app/actions";
import type { EloDelta } from "@/lib/rating";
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
}) {
  if (matches.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Nessuna partita registrata.
      </p>
    );
  }

  return (
    <ul className="divide-y rounded-xl border bg-card">
      {matches.map((m) => {
        const winnerIds = new Set(m.match_winners.map((w) => w.player_id));
        const winners = [...winnerIds].map((id) => players.get(id)).filter((p): p is PlayerCard => !!p);
        const position = new Map(m.match_players.map((mp) => [mp.player_id, mp.position]));
        const others = m.match_players
          .map((mp) => players.get(mp.player_id))
          .filter((p): p is PlayerCard => !!p && !winnerIds.has(p.id))
          .sort((a, b) => (position.get(a.id) ?? 99) - (position.get(b.id) ?? 99));
        const delta = (id: string) => deltas?.get(m.id)?.get(id)?.[eloScope];

        return (
          <li key={m.id} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {showGame && m.game && (
                  <>
                    <Link href={`/giochi/${m.game.slug}`} className="font-medium text-foreground hover:underline">
                      {m.game.name}
                    </Link>
                    {" · "}
                  </>
                )}
                {formatDate(m.played_at)}
              </span>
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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {winners.map((winner) => (
                <Link key={winner.id} href={`/profilo/${winner.id}`} className="flex items-center gap-2 pt-2">
                  <PlayerAvatar player={winner} size="sm" />
                  <span className="font-semibold">{winner.display_name}</span>
                  <Trophy className="size-4 text-amber-500" aria-label="vincitore" />
                  <Delta value={delta(winner.id)} />
                </Link>
              ))}
              {others.length > 0 && (
                <span className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
                  contro
                  {others.map((p, i) => (
                    <span key={p.id}>
                      {position.get(p.id) != null && <span className="tabular-nums">{position.get(p.id)}° </span>}
                      <Link href={`/profilo/${p.id}`} className="hover:underline">
                        {p.display_name}
                      </Link>{" "}
                      <Delta value={delta(p.id)} />
                      {i < others.length - 1 && ","}
                    </span>
                  ))}
                </span>
              )}
            </div>
            {m.notes && <p className="text-sm italic text-muted-foreground">“{m.notes}”</p>}
          </li>
        );
      })}
    </ul>
  );
}
