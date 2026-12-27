"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { finishImpostorRound, startImpostorRound } from "@/app/actions";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { Button } from "@/components/ui/button";
import { defaultImpostors, maxImpostors, pickImpostors } from "@/lib/impostor";
import type { PlayerCard } from "@/lib/types";
import { cn } from "@/lib/utils";

type Round = {
  order: string[];
  impostors: number[]; // posizioni in `order`
  word: string;
  hint: string | null;
  phase: "reveal" | "play" | "end";
  step: number;
  first: number;
};

const STORAGE_KEY = "impostore-partita";
const STORAGE_EVENT = "impostore-partita-cambiata";

function subscribe(onChange: () => void) {
  window.addEventListener(STORAGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(STORAGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function parseRound(raw: string | null | undefined): Round | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Round;
  } catch {
    return null;
  }
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn(
        "flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-card px-4 text-left text-sm font-medium transition-colors",
        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        on ? "border-primary bg-primary/10" : "hover:bg-muted",
      )}
    >
      {children}
      <span
        className={cn(
          "grid size-5 place-content-center rounded-md border",
          on ? "border-primary bg-primary text-primary-foreground" : "border-input",
        )}
      >
        {on && <Check className="size-3.5" aria-hidden="true" />}
      </span>
    </button>
  );
}

export function ImpostorGame({ players, currentUserId }: { players: PlayerCard[]; currentUserId: string }) {
  const [pending, startTransition] = useTransition();
  // la partita vive nel telefono: si riprende anche se la pagina viene ricaricata
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STORAGE_KEY),
    () => undefined,
  );
  const loaded = raw !== undefined;
  const round = parseRound(raw);
  const [shown, setShown] = useState(false);

  // setup
  const [order, setOrder] = useState<string[]>([currentUserId]);
  const [impostors, setImpostors] = useState<number | null>(null);
  const [useHint, setUseHint] = useState(true);

  const byId = new Map(players.map((p) => [p.id, p]));

  function save(next: Round | null) {
    setShown(false);
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }

  const n = order.length;
  const max = maxImpostors(n);
  const count = Math.min(impostors ?? defaultImpostors(n), max);

  function toggle(id: string) {
    if (id === currentUserId) return;
    setOrder((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  function move(index: number, dir: -1 | 1) {
    setOrder((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  function start(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await startImpostorRound();
      if (res.error || !res.word) {
        toast.error(res.error ?? "Errore");
        return;
      }
      save({
        order,
        impostors: pickImpostors(n, count),
        word: res.word,
        hint: useHint ? (res.hint ?? null) : null,
        phase: "reveal",
        step: 0,
        first: Math.floor(Math.random() * n),
      });
    });
  }

  function finish(impostorsWon: boolean) {
    if (!round) return;
    const impostorIds = round.impostors.map((i) => round.order[i]);
    const winners = impostorsWon ? impostorIds : round.order.filter((id) => !impostorIds.includes(id));
    startTransition(async () => {
      const res = await finishImpostorRound(round.order, winners);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Partita registrata!");
      save(null);
    });
  }

  if (!loaded) return null;

  // ---------- partita in corso ----------
  if (round) {
    const turnOrder = round.order.map((_, i) => round.order[(round.first + i) % round.order.length]);

    if (round.phase === "reveal") {
      const id = round.order[round.step];
      const p = byId.get(id);
      const isImpostor = round.impostors.includes(round.step);
      const last = round.step === round.order.length - 1;
      return (
        <div className="grid gap-6 text-center">
          <div className="flex flex-col items-center gap-3">
            {p && <PlayerAvatar player={p} size="lg" />}
            <PlayerName name={p?.display_name ?? ""} className="w-full font-heading text-2xl font-semibold" />
          </div>
          {shown ? (
            <div className="grid gap-2 rounded-2xl border bg-card px-4 py-8">
              {isImpostor ? (
                <>
                  <p className="font-heading text-3xl font-bold text-destructive">Impostore</p>
                  {round.hint && <p className="text-lg">{round.hint}</p>}
                </>
              ) : (
                <p className="font-heading text-3xl font-bold">{round.word}</p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed px-4 py-8 text-muted-foreground">
              <EyeOff className="mx-auto size-8" aria-hidden="true" />
            </div>
          )}
          {shown ? (
            <Button
              size="lg"
              className="h-12 text-base"
              onClick={() =>
                save(
                  last
                    ? { ...round, phase: "play", step: 0 }
                    : { ...round, step: round.step + 1 },
                )
              }
            >
              {last ? "Inizia" : "Nascondi e passa"}
            </Button>
          ) : (
            <Button size="lg" className="h-12 text-base" onClick={() => setShown(true)}>
              <Eye /> Mostra
            </Button>
          )}
          <Button variant="ghost" onClick={() => save(null)}>
            Annulla
          </Button>
        </div>
      );
    }

    if (round.phase === "play") {
      return (
        <div className="grid gap-6">
          <ol className="grid gap-2">
            {turnOrder.map((id, i) => {
              const p = byId.get(id);
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                  <span className="w-5 text-center text-sm font-semibold text-muted-foreground">{i + 1}</span>
                  {p && <PlayerAvatar player={p} size="sm" />}
                  <PlayerName name={p?.display_name ?? ""} className="flex-1 text-sm font-medium" />
                </li>
              );
            })}
          </ol>
          <Button size="lg" className="h-12 text-base" onClick={() => save({ ...round, phase: "end" })}>
            Svela
          </Button>
          <Button variant="ghost" onClick={() => save(null)}>
            Annulla
          </Button>
        </div>
      );
    }

    const impostorIds = round.impostors.map((i) => round.order[i]);
    return (
      <div className="grid gap-6 text-center">
        <div className="rounded-2xl border bg-card px-4 py-8">
          <p className="font-heading text-3xl font-bold">{round.word}</p>
        </div>
        <ul className="grid gap-2">
          {impostorIds.map((id) => {
            const p = byId.get(id);
            return (
              <li key={id} className="flex items-center justify-center gap-3 rounded-xl border bg-card px-3 py-2">
                {p && <PlayerAvatar player={p} size="sm" />}
                <span className="text-sm font-medium">{p?.display_name}</span>
              </li>
            );
          })}
        </ul>
        <div className="grid gap-2">
          <Button size="lg" className="h-12 text-base" disabled={pending} onClick={() => finish(true)}>
            Vincono gli impostori
          </Button>
          <Button size="lg" variant="outline" className="h-12 text-base" disabled={pending} onClick={() => finish(false)}>
            Vincono gli innocenti
          </Button>
        </div>
        <Button variant="ghost" disabled={pending} onClick={() => save(null)}>
          Annulla
        </Button>
      </div>
    );
  }

  // ---------- nuova partita ----------
  return (
    <form onSubmit={start} className="grid gap-8">
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">
          Giocatori <span className="text-muted-foreground">({n}, minimo 3)</span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {players.map((p) => {
            const on = order.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={p.id === currentUserId}
                onClick={() => toggle(p.id)}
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

      {n >= 2 && (
        <section className="grid gap-3" aria-labelledby="order-title">
          <h2 id="order-title" className="text-sm font-medium">
            Ordine in cui vi passate il telefono
          </h2>
          <ol className="grid gap-2">
            {order.map((id, i) => {
              const p = byId.get(id);
              if (!p) return null;
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                  <span className="w-5 text-center text-sm font-semibold text-muted-foreground">{i + 1}</span>
                  <PlayerAvatar player={p} size="sm" />
                  <PlayerName name={p.display_name} className="flex-1 text-sm font-medium" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Sposta su ${p.display_name}`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Sposta giù ${p.display_name}`}
                    disabled={i === n - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </Button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="grid gap-3" aria-labelledby="options-title">
        <h2 id="options-title" className="text-sm font-medium">
          Opzioni
        </h2>
        <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-card px-4 text-sm font-medium">
          Impostori
          <span className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Meno impostori"
              disabled={count <= 1}
              onClick={() => setImpostors(count - 1)}
            >
              <Minus />
            </Button>
            <span className="w-6 text-center tabular-nums">{count}</span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Più impostori"
              disabled={count >= max}
              onClick={() => setImpostors(count + 1)}
            >
              <Plus />
            </Button>
          </span>
        </div>
        <Toggle on={useHint} onChange={setUseHint}>
          Indizio per gli impostori
        </Toggle>
      </section>

      <Button type="submit" size="lg" className="h-12 text-base" disabled={n < 3 || pending}>
        {pending ? "Avvio…" : "Inizia"}
      </Button>
    </form>
  );
}
