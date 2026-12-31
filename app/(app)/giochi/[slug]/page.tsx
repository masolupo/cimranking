import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Play, Plus } from "lucide-react";
import { GameCoverEditor } from "@/components/game-cover-editor";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { Podium } from "@/components/podium";
import { MatchList } from "@/components/match-list";
import { SectionTitle } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth";
import { getEloDeltas, getGameLeaderboard, getMatches, getPlayerCards, playersById } from "@/lib/data";
import { publicImageUrl } from "@/lib/storage";
import type { Game } from "@/lib/types";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/giochi/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: slug.replace(/-/g, " ") };
}

export default async function GamePage({ params }: PageProps<"/giochi/[slug]">) {
  const { slug } = await params;
  const { supabase, profile } = await requireProfile();

  const { data: game } = await supabase.from("games").select("*").eq("slug", slug).maybeSingle<Game>();
  if (!game) notFound();

  const [rows, matches, players, deltas] = await Promise.all([
    getGameLeaderboard(supabase, game.id),
    getMatches(supabase, { gameId: game.id, limit: 30 }),
    getPlayerCards(supabase),
    getEloDeltas(supabase),
  ]);

  const cover = publicImageUrl("game-covers", game.cover_path);
  const isOwner = game.created_by === profile.id;
  const champion = rows[0]?.rank === 1 ? rows[0] : null;

  return (
    <>
      <header className="mb-8 flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="w-full shrink-0 sm:w-52">
          {isOwner ? (
            <GameCoverEditor gameId={game.id} currentUrl={cover} />
          ) : (
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-secondary">
              {cover && (
                <Image src={cover} alt={game.name} fill sizes="(min-width: 640px) 208px, 100vw" className="object-cover" priority />
              )}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-balance">{game.name}</h1>
          <p className="mt-1 text-muted-foreground">
            {matches.length === 1 ? "1 partita giocata" : `${matches.length} partite giocate`}
            {champion && (
              <>
                {" · campione attuale: "}
                <Link href={`/profilo/${champion.player_id}`} className="font-semibold text-foreground hover:underline">
                  {champion.display_name}
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-col gap-2 lg:flex-row">
          <Link href={`/partite/nuova?gioco=${game.slug}`} className={cn(buttonVariants({ size: "lg" }), "h-11 px-4")}>
            <Plus /> Registra una partita
          </Link>
          {game.slug === "impostore" && (
            <Link href="/impostore" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-11 px-4")}>
              <Play /> Gioca
            </Link>
          )}
        </div>
      </header>

      <section className="mb-10">
        <SectionTitle>Classifica</SectionTitle>
        <Podium rows={rows} />
        <LeaderboardTable rows={rows} />
      </section>

      <section>
        <SectionTitle>Storico partite</SectionTitle>
        <MatchList
          matches={matches}
          players={playersById(players)}
          canDelete={profile.is_admin}
          showGame={false}
          deltas={deltas}
          eloScope="game"
          className="md:grid-cols-2 lg:grid-cols-3"
        />
      </section>
    </>
  );
}
