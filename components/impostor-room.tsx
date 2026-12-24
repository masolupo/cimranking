"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, Skull } from "lucide-react";
import { toast } from "sonner";
import {
  cancelImpostorRoom,
  endImpostorRoom,
  finishImpostorRoom,
  submitImpostorClue,
  voteImpostor,
} from "@/app/actions";
import { PlayerAvatar } from "@/components/player-avatar";
import { SectionTitle } from "@/components/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchImpostorSnapshot, type ImpostorSnapshot } from "@/lib/impostor";
import { createClient } from "@/lib/supabase/client";
import type { PlayerCard } from "@/lib/types";
import { cn } from "@/lib/utils";

type Result = { error?: string; success?: string };

export function ImpostorRoomView({
  roomId,
  initial,
  players,
  currentUserId,
}: {
  roomId: string;
  initial: ImpostorSnapshot;
  players: PlayerCard[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [snap, setSnap] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [showRole, setShowRole] = useState(false);
  const [text, setText] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { room, seats, secret, clues, votes } = snap;
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.display_name ?? "?";
  const n = seats.length;
  const isHost = room.host_id === currentUserId;
  const currentId = n > 0 ? seats[room.turn % n]?.player_id : undefined;
  const round = n > 0 ? Math.min(Math.floor(room.turn / n) + 1, room.rounds) : 1;
  const amOut = room.ejected.includes(currentUserId);

  const load = useCallback(async () => {
    const next = await fetchImpostorSnapshot(createClient(), roomId);
    if (next) setSnap(next);
    else router.replace("/impostore");
  }, [roomId, router]);

  // Aggiornamento in tempo reale, con un controllo periodico di riserva.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`impostor-${roomId}`);
    const watch = (table: string, column: string) =>
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `${column}=eq.${roomId}` },
        () => void load(),
      );
    watch("impostor_rooms", "id");
    watch("impostor_clues", "room_id");
    watch("impostor_votes", "room_id");
    channel.subscribe();
    const timer = setInterval(() => void load(), 5000);
    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [roomId, load]);

  function run(action: () => Promise<Result>, onOk?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (res.error) {
        toast.error(res.error);
        return;
      }
      if (res.success) toast.success(res.success);
      onOk?.();
      await load();
    });
  }

  const myVote = votes.find((v) => v.stage === room.vote_stage && v.voter_id === currentUserId)?.target_id;
  const pick = target && !room.ejected.includes(target) ? target : null;
  const stageVotes = votes.filter((v) => v.stage === room.vote_stage);
  const tally = new Map<string, number>();
  if (!room.secret_vote) for (const v of stageVotes) tally.set(v.target_id, (tally.get(v.target_id) ?? 0) + 1);

  const cluesOf = (id: string) => clues.filter((c) => c.player_id === id).map((c) => c.text);
  const canAct = room.status === "playing" && (currentId === currentUserId || isHost);

  return (
    <div className="grid gap-8">
      <section aria-label="Il tuo ruolo" className="rounded-2xl border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="font-heading text-lg font-semibold">
            {showRole ? (secret?.role === "impostor" ? "Sei l'impostore" : "La parola") : "Il tuo ruolo"}
          </p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => setShowRole((v) => !v)}
            aria-label={showRole ? "Nascondi" : "Mostra"}
          >
            {showRole ? <EyeOff /> : <Eye />}
            {showRole ? "Nascondi" : "Mostra"}
          </Button>
        </div>
        {showRole && (
          <p className="mt-3 font-heading text-3xl font-bold tracking-tight">
            {secret ? (secret.shown ?? "Nessun indizio") : "—"}
          </p>
        )}
      </section>

      {room.status === "playing" && (
        <section>
          <SectionTitle>
            Giro {round} di {room.rounds}
          </SectionTitle>
          <ol className="grid gap-2">
            {seats.map((s) => {
              const p = byId.get(s.player_id);
              const isCurrent = s.player_id === currentId;
              const said = cluesOf(s.player_id);
              return (
                <li
                  key={s.player_id}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border bg-card px-3 py-2",
                    isCurrent && "border-primary bg-primary/10",
                  )}
                >
                  {p && <PlayerAvatar player={p} size="sm" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{name(s.player_id)}</span>
                    {said.length > 0 && <span className="block truncate text-sm text-muted-foreground">{said.join(" · ")}</span>}
                  </span>
                </li>
              );
            })}
          </ol>

          {canAct && currentId && (
            <form
              className="mt-4 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  () => submitImpostorClue(roomId, room.track_words ? text : null),
                  () => setText(""),
                );
              }}
            >
              <p className="text-sm font-medium">
                {currentId === currentUserId ? "Tocca a te" : `Turno di ${name(currentId)}`}
              </p>
              {room.track_words && (
                <Input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={40}
                  autoComplete="off"
                  aria-label="Parola"
                  className="h-11 text-base"
                />
              )}
              <Button type="submit" size="lg" className="h-12 text-base" disabled={pending || (room.track_words && !text.trim())}>
                {room.track_words ? "Invia" : "Fatto"}
              </Button>
            </form>
          )}
        </section>
      )}

      {room.status === "voting" && (
        <section>
          <SectionTitle>
            Voto {Math.min(room.vote_stage + 1, room.impostor_count)} di {room.impostor_count}
          </SectionTitle>
          {room.track_words && clues.length > 0 && (
            <ul className="mb-4 grid gap-1 text-sm">
              {seats.map((s) => (
                <li key={s.player_id}>
                  <span className="font-medium">{name(s.player_id)}</span>
                  <span className="text-muted-foreground">: {cluesOf(s.player_id).join(" · ") || "—"}</span>
                </li>
              ))}
            </ul>
          )}
          {amOut ? (
            <p className="text-muted-foreground">Sei stato eliminato</p>
          ) : (
            <div className="grid gap-2">
              {seats
                .filter((s) => s.player_id !== currentUserId)
                .map((s) => {
                  const out = room.ejected.includes(s.player_id);
                  const p = byId.get(s.player_id);
                  const picked = (pick ?? myVote) === s.player_id;
                  const count = tally.get(s.player_id) ?? 0;
                  return (
                    <button
                      key={s.player_id}
                      type="button"
                      disabled={out}
                      aria-pressed={picked}
                      onClick={() => setTarget(s.player_id)}
                      className={cn(
                        "flex min-h-12 items-center gap-3 rounded-xl border bg-card px-3 text-left text-sm font-medium transition-colors",
                        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        picked ? "border-primary bg-primary/10" : "hover:bg-muted",
                        out && "opacity-50",
                      )}
                    >
                      {p && <PlayerAvatar player={p} size="sm" />}
                      <span className="min-w-0 flex-1 truncate">{name(s.player_id)}</span>
                      {out && <Skull className="size-4" aria-label="Eliminato" />}
                      {count > 0 && <span className="tabular-nums text-muted-foreground">{count}</span>}
                      {picked && <Check className="size-4 text-primary" aria-hidden="true" />}
                    </button>
                  );
                })}
              <Button
                type="button"
                size="lg"
                className="mt-2 h-12 text-base"
                disabled={pending || !pick || pick === myVote}
                onClick={() => {
                  if (pick) run(() => voteImpostor(roomId, pick), () => setTarget(null));
                }}
              >
                {myVote ? "Cambia voto" : "Vota"}
              </Button>
            </div>
          )}
        </section>
      )}

      {(room.status === "result" || room.status === "done") && (
        <section className="grid gap-4">
          <SectionTitle>{room.impostor_count === 1 ? "L'impostore" : "Gli impostori"}</SectionTitle>
          <ul className="grid gap-2">
            {(room.final_impostors ?? []).map((id) => {
              const p = byId.get(id);
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                  {p && <PlayerAvatar player={p} size="sm" />}
                  <span className="font-medium">{name(id)}</span>
                </li>
              );
            })}
          </ul>
          <p>
            La parola era <span className="font-heading text-xl font-bold">{room.final_word}</span>
          </p>

          {room.status === "result" && isHost && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                size="lg"
                className="h-12 text-base"
                disabled={pending}
                onClick={() => run(() => finishImpostorRoom(roomId, true))}
              >
                Vincono gli impostori
              </Button>
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="h-12 text-base"
                disabled={pending}
                onClick={() => run(() => finishImpostorRoom(roomId, false))}
              >
                Vincono gli innocenti
              </Button>
            </div>
          )}
          {room.status === "result" && !isHost && <p className="text-muted-foreground">Decide {name(room.host_id)}</p>}
          {room.status === "done" && (
            <Link href="/giochi/impostore" className={cn(buttonVariants({ size: "lg" }), "h-12 text-base")}>
              Classifica
            </Link>
          )}
        </section>
      )}

      {isHost && room.status !== "done" && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {(room.status === "playing" || room.status === "voting") && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => endImpostorRoom(roomId))}>
              Svela
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (!confirmCancel) {
                setConfirmCancel(true);
                return;
              }
              run(() => cancelImpostorRoom(roomId), () => router.replace("/impostore"));
            }}
          >
            {confirmCancel ? "Conferma annullamento" : "Annulla partita"}
          </Button>
        </div>
      )}
    </div>
  );
}
