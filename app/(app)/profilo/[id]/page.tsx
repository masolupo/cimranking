import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setBanned } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { AvatarLightbox } from "@/components/avatar-lightbox";
import { CoinBadge } from "@/components/coin-badge";
import { MatchList } from "@/components/match-list";
import { SectionTitle } from "@/components/page-header";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { ProfileForm } from "@/components/profile-form";
import { TitlePlate } from "@/components/title-plate";
import { requireProfile } from "@/lib/auth";
import { getEloDeltas, getMatches, getPlayerCards, getPlayerStandings, playersById } from "@/lib/data";
import { BAN_OWNER_ID } from "@/lib/rules";
import { publicImageUrl } from "@/lib/storage";
import type { PlayerCard } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getPlayer = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const { supabase } = await requireProfile();
  const { data } = await supabase.from("player_cards").select("*").eq("id", id).maybeSingle<PlayerCard>();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/profilo/[id]">): Promise<Metadata> {
  const { id } = await params;
  const player = await getPlayer(id);
  return { title: player?.display_name ?? "Profilo" };
}

export default async function ProfiloPage({ params }: PageProps<"/profilo/[id]">) {
  const { id } = await params;
  const { supabase, profile } = await requireProfile();

  const player = await getPlayer(id);
  const canBan = profile.id === BAN_OWNER_ID;
  if (!player || (player.banned && !canBan)) notFound();

  const [{ overall, perGame }, matches, players, { data: games }, deltas] = await Promise.all([
    getPlayerStandings(supabase, player.id),
    getMatches(supabase, { playerId: player.id, limit: 15 }),
    getPlayerCards(supabase),
    supabase.from("games").select("id, name, slug"),
    getEloDeltas(supabase),
  ]);
  const gameById = new Map((games ?? []).map((g) => [g.id as string, g as { name: string; slug: string }]));

  const isMe = player.id === profile.id;
  const stats = [
    {
      label: overall?.rank ? `Elo · ${overall.rank}° posto` : "Elo · in valutazione",
      value: overall?.points ?? 1000,
    },
    { label: "Vittorie", value: overall?.wins ?? 0 },
    { label: "Partite", value: overall?.played ?? 0 },
    { label: "% vittorie", value: `${overall?.win_rate ?? 0}%` },
  ];

  return (
    <>
      <div className="mb-8 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-end sm:text-left">
        <AvatarLightbox src={publicImageUrl("avatars", player.avatar_url)} name={player.display_name} className="mt-6">
          <PlayerAvatar player={player} size="lg" />
        </AvatarLightbox>
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h1 className="font-heading text-3xl font-bold tracking-tight"><PlayerName name={player.display_name} /></h1>
          {player.title && <TitlePlate title={player.title} variant={player.title_style} className="mt-2 text-xs" />}
        </div>
        <CoinBadge amount={player.coins} className="px-4 py-2 text-base" />
        {canBan && !isMe && (
          <ActionButton
            variant={player.banned ? "outline" : "destructive"}
            action={setBanned.bind(null, player.id, !player.banned)}
            confirmText={player.banned ? undefined : `Bannare ${player.display_name}?`}
          >
            {player.banned ? "Sbanna" : "Banna"}
          </ActionButton>
        )}
      </div>

      <dl className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="font-heading text-2xl font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-8">
        <section>
          <SectionTitle>Per gioco</SectionTitle>
          {perGame.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Nessuna partita ancora.
            </p>
          ) : (
            <ul className="divide-y rounded-xl border bg-card lg:grid lg:grid-cols-4 lg:gap-3 lg:divide-y-0 lg:rounded-none lg:border-0 lg:bg-transparent">
              {perGame.map((g) => {
                const game = gameById.get(g.game_id);
                return (
                <li key={g.game_id} className="flex items-center justify-between gap-3 px-4 py-3 lg:flex-col lg:items-start lg:justify-start lg:gap-0.5 lg:rounded-xl lg:border lg:bg-card">
                  <Link href={`/giochi/${game?.slug}`} className="min-w-0 truncate font-medium hover:underline">
                    {game?.name}
                  </Link>
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                    {g.rank ? `${g.rank}°` : "in valutazione"} · <span className="font-semibold text-foreground">{g.points} Elo</span> · {g.wins}/{g.played}{" "}
                    vinte
                  </span>
                </li>
                );
              })}
            </ul>
          )}
        </section>
        <section>
          <SectionTitle>Ultime partite</SectionTitle>
          <MatchList
            matches={matches}
            players={playersById(players)}
            canDelete={profile.is_admin}
            deltas={deltas}
            className="md:grid-cols-2 lg:grid-cols-3"
          />
        </section>
      </div>

      {isMe && (
        <section className="mt-10 max-w-md">
          <SectionTitle>Modifica profilo</SectionTitle>
          <ProfileForm
            displayName={profile.display_name}
            avatarUrl={publicImageUrl("avatars", profile.avatar_url)}
          />
        </section>
      )}
    </>
  );
}
