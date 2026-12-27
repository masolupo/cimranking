import Link from "next/link";
import { Plus, Store, Trophy } from "lucide-react";
import { CoinBadge } from "@/components/coin-badge";
import { MatchList } from "@/components/match-list";
import { SectionTitle } from "@/components/page-header";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { TitlePlate } from "@/components/title-plate";
import { buttonVariants } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth";
import { getEloDeltas, getMatches, getOverallLeaderboard, getPlayerCards, playersById } from "@/lib/data";
import { RATING } from "@/lib/rating";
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
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <section className="mt-4 mb-8 flex flex-wrap items-center gap-x-4 gap-y-4 lg:sticky lg:top-24 lg:mt-0 lg:mb-0 lg:gap-y-5 lg:rounded-xl lg:border lg:bg-card lg:p-5 lg:pt-8">
        <Link href={`/profilo/${me.id}`} className="shrink-0" aria-label="Il mio profilo">
          <PlayerAvatar player={me} size="mdl" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-3xl font-bold tracking-tight lg:text-2xl">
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
            {/* su computer le monete sono già nella barra in alto */}
            <span aria-hidden="true" className="lg:hidden">
              ·
            </span>
            <Link href="/negozio" className="lg:hidden" aria-label={`${profile.coins} monete, vai al negozio`}>
              <CoinBadge amount={profile.coins} />
            </Link>
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto lg:w-full">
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

      <section>
        <SectionTitle>Ultime partite</SectionTitle>
        <MatchList
          matches={matches}
          players={playersById(players)}
          canDelete={profile.is_admin}
          deltas={deltas}
          className="md:grid-cols-2"
        />
      </section>
    </div>
  );
}
