import Link from "next/link";
import { Plus, Store, Trophy } from "lucide-react";
import { CoinBadge, CoinIcon } from "@/components/coin-badge";
import { MatchList } from "@/components/match-list";
import { SectionTitle } from "@/components/page-header";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { TitlePlate } from "@/components/title-plate";
import { buttonVariants } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth";
import { getEloDeltas, getMatches, getOverallLeaderboard, getPlayerCards, playersById } from "@/lib/data";
import { RATING } from "@/lib/rating";
import { RULES } from "@/lib/rules";
import { cn } from "@/lib/utils";

export default async function HomePage() {
  const { supabase, profile } = await requireProfile();
  const [leaderboard, matches, players, deltas] = await Promise.all([
    getOverallLeaderboard(supabase),
    getMatches(supabase, { limit: 8 }),
    getPlayerCards(supabase),
    getEloDeltas(supabase),
  ]);

  const me = players.find((p) => p.id === profile.id) ?? { ...profile, crown: null, frame: null, title: null };
  const myRow = leaderboard.find((r) => r.player_id === profile.id) ?? null;
  const tiedWith = myRow?.rank ? leaderboard.filter((r) => r.rank === myRow.rank).length - 1 : 0;

  return (
    <>
      <section className="mt-4 mb-6 flex flex-wrap items-center gap-x-4 gap-y-4">
        <Link href={`/profilo/${me.id}`} className="shrink-0" aria-label="Il mio profilo">
          <PlayerAvatar player={me} size="mdl" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            <PlayerName name={me.display_name} />
          </h1>
          {me.title && <TitlePlate title={me.title} variant={me.title_style} className="mt-1" />}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
            {myRow ? (
              <>
                {myRow.rank ? (
                  <Link href="/classifica" className="hover:underline">
                    <strong className="text-foreground">{myRow.rank}°</strong> in classifica
                    {tiedWith > 0 && " (pari merito)"}
                  </Link>
                ) : (
                  <span>
                    In valutazione ({myRow.played}/{RATING.minMatches} partite)
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {myRow.wins} {myRow.wins === 1 ? "vittoria" : "vittorie"}
                </span>
              </>
            ) : (
              <span>Ancora nessuna partita</span>
            )}
            <span aria-hidden="true">·</span>
            <Link href="/negozio" aria-label={`${profile.coins} monete, vai al negozio`}>
              <CoinBadge amount={profile.coins} />
            </Link>
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          <Link href="/partite/nuova" className={cn(buttonVariants({ size: "lg" }), "col-span-2 h-11 px-4")}>
            <Plus /> Registra partita
          </Link>
          <Link href="/negozio" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-11 px-4")}>
            <Store /> Negozio
          </Link>
          <Link href="/classifica" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-11 px-4")}>
            <Trophy /> Classifica
          </Link>
        </div>
      </section>

      <div className="mb-8 flex flex-wrap gap-3 rounded-xl border bg-accent/60 p-4 text-sm">
        <span className="inline-flex items-center gap-1">
          vittoria = {RULES.win.coins} <CoinIcon />
        </span>
        <span className="inline-flex items-center gap-1">
          partecipazione = {RULES.participation.coins} <CoinIcon />
        </span>
        <Link href="/negozio" className="font-medium text-primary underline-offset-4 hover:underline">
          Spendi le monete nel negozio
        </Link>
      </div>

      <section>
        <SectionTitle>Ultime partite</SectionTitle>
        <MatchList matches={matches} players={playersById(players)} canDelete={profile.is_admin} deltas={deltas} />
      </section>
    </>
  );
}
