"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { createImpostorRoom } from "@/app/actions";
import { PlayerAvatar } from "@/components/player-avatar";
import { Button } from "@/components/ui/button";
import { defaultImpostors, maxImpostors } from "@/lib/impostor";
import type { PlayerCard } from "@/lib/types";
import { cn } from "@/lib/utils";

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

export function ImpostorSetup({ players, currentUserId }: { players: PlayerCard[]; currentUserId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // l'ordine della lista è l'ordine di turno (come siete seduti)
  const [order, setOrder] = useState<string[]>([currentUserId]);
  const [impostors, setImpostors] = useState<number | null>(null);
  const [useHint, setUseHint] = useState(true);
  const [trackWords, setTrackWords] = useState(false);
  const [secretVote, setSecretVote] = useState(true);

  const byId = new Map(players.map((p) => [p.id, p]));
  const n = order.length;
  const max = maxImpostors(n);
  const count = Math.min(impostors ?? defaultImpostors(n), max);
  const canSubmit = n >= 3 && !pending;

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

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createImpostorRoom({ playerIds: order, impostors: count, useHint, trackWords, secretVote });
      if (res.error || !res.id) {
        toast.error(res.error ?? "Errore");
        return;
      }
      router.push(`/impostore/${res.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-8">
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
                <span className="truncate">{p.display_name}</span>
                {on && <Check className="absolute top-1.5 right-1.5 size-4 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </fieldset>

      {n >= 2 && (
        <section className="grid gap-3" aria-labelledby="order-title">
          <h2 id="order-title" className="text-sm font-medium">
            Ordine di turno
          </h2>
          <ol className="grid gap-2">
            {order.map((id, i) => {
              const p = byId.get(id);
              if (!p) return null;
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                  <span className="w-5 text-center text-sm font-semibold text-muted-foreground">{i + 1}</span>
                  <PlayerAvatar player={p} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.display_name}</span>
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
        <Toggle on={trackWords} onChange={setTrackWords}>
          Scrivi le parole nell&apos;app
        </Toggle>
        <Toggle on={secretVote} onChange={setSecretVote}>
          Voto segreto
        </Toggle>
      </section>

      <Button type="submit" size="lg" className="h-12 text-base" disabled={!canSubmit}>
        {pending ? "Avvio…" : "Inizia"}
      </Button>
    </form>
  );
}
