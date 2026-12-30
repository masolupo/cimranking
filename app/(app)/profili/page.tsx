import type { Metadata } from "next";
import Link from "next/link";
import { AvatarLightbox } from "@/components/avatar-lightbox";
import { PageHeader } from "@/components/page-header";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { TitlePlate } from "@/components/title-plate";
import { requireProfile } from "@/lib/auth";
import { getOverallLeaderboard, getPlayerCards } from "@/lib/data";
import { BAN_OWNER_ID } from "@/lib/rules";
import { publicImageUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Profili" };

export default async function ProfiliPage() {
  const { supabase, profile } = await requireProfile();
  const [all, leaderboard] = await Promise.all([getPlayerCards(supabase), getOverallLeaderboard(supabase)]);
  // i bannati li vede solo chi può bannare, in fondo
  const players = all
    .filter((p) => profile.id === BAN_OWNER_ID || !p.banned)
    .sort((a, b) => Number(!!a.banned) - Number(!!b.banned));
  const rowById = new Map(leaderboard.map((r) => [r.player_id, r]));

  return (
    <>
      <PageHeader title="Profili" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {players.map((p) => {
          const row = rowById.get(p.id);
          return (
            <li key={p.id} className="flex flex-col items-center gap-3 rounded-xl border bg-card px-3 pt-10 pb-4 text-center">
              <AvatarLightbox src={publicImageUrl("avatars", p.avatar_url)} name={p.display_name}>
                <PlayerAvatar player={p} size="lg" />
              </AvatarLightbox>
              <Link href={`/profilo/${p.id}`} className="flex w-full min-w-0 flex-col items-center gap-1.5">
                <PlayerName name={p.display_name} className="w-full font-heading font-semibold hover:underline" />
                {p.title && <TitlePlate title={p.title} variant={p.title_style} className="text-[0.6rem]" />}
              </Link>
              <span className="text-sm text-muted-foreground tabular-nums">
                {p.banned ? (
                  "Bannato"
                ) : row ? (
                  <>
                    <span className="font-semibold text-foreground">{row.points}</span> Elo
                    {row.rank ? ` · ${row.rank}°` : " · in valutazione"}
                  </>
                ) : (
                  "Nessuna partita"
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
