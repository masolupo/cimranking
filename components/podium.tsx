import Link from "next/link";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { TitlePlate } from "@/components/title-plate";
import type { LeaderboardRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type Place = 1 | 2 | 3;
type AvatarSize = "sm" | "md" | "mdl" | "lg";

/** Stile di ogni gradino: 1° oro, 2° argento, 3° bronzo. */
const STEPS = {
  1: {
    height: "h-36 sm:h-44",
    block: "from-[#ffe27a] via-[#f5b82e] to-[#b7791f] text-[#4a2c00]",
    glow: "shadow-[0_0_40px_-6px_rgb(245_184_46/0.7)]",
    avatar: "lg" as AvatarSize,
    label: "1°",
  },
  2: {
    height: "h-24 sm:h-32",
    block: "from-[#f1f5f9] via-[#cbd5e1] to-[#8a97a8] text-[#1e293b]",
    glow: "shadow-[0_0_28px_-8px_rgb(203_213_225/0.6)]",
    avatar: "mdl" as AvatarSize,
    label: "2°",
  },
  3: {
    height: "h-16 sm:h-24",
    block: "from-[#f3b27a] via-[#c47a3a] to-[#8a4b1c] text-[#fff4e8]",
    glow: "shadow-[0_0_24px_-8px_rgb(196_122_58/0.6)]",
    avatar: "mdl" as AvatarSize,
    label: "3°",
  },
};

/** Avatar un po' più piccoli quando più giocatori condividono lo stesso gradino. */
const SHRINK: Record<AvatarSize, AvatarSize> = { lg: "mdl", mdl: "md", md: "sm", sm: "sm" };

/**
 * Podio delle prime tre posizioni: 2° a sinistra, 1° al centro e più in alto, 3° a destra.
 * Chi è a pari merito (stessi punti) sta sullo stesso gradino, uno accanto all'altro;
 * il gradino si allarga in proporzione.
 */
export function Podium({ rows }: { rows: LeaderboardRow[] }) {
  // sul podio solo chi è in classifica (non chi è ancora in valutazione)
  if (rows.filter((r) => r.rank !== null).length < 2) return null;

  const places = ([1, 2, 3] as const)
    .map((place) => ({ place, group: rows.filter((r) => r.rank === place) }))
    .filter((p) => p.group.length > 0);

  return (
    <section aria-label="Podio" className="-mx-2 mb-8 pt-10 sm:mx-0">
      <ol className="mx-auto flex max-w-xl items-end gap-1.5 sm:gap-4">
        {places.map(({ place, group }) => (
          <Step key={place} place={place} group={group} />
        ))}
      </ol>
    </section>
  );
}

function Step({ place, group }: { place: Place; group: LeaderboardRow[] }) {
  const s = STEPS[place];
  const shared = group.length > 1;
  const avatar = group.length > 2 ? SHRINK[SHRINK[s.avatar]] : shared ? SHRINK[s.avatar] : s.avatar;

  return (
    <li
      className={cn("flex min-w-0 flex-col items-center", place === 1 ? "order-2" : place === 2 ? "order-1" : "order-3")}
      // un gradino con più giocatori è più largo
      style={{ flex: `${Math.min(group.length, 3)} 1 0%` }}
      aria-label={`${place}° posto${shared ? " a pari merito" : ""}`}
    >
      <div className="mb-3 flex w-full min-w-0 flex-col items-center gap-1.5">
        <div className="flex w-full min-w-0 flex-wrap items-end justify-center gap-x-1.5 gap-y-3 sm:gap-x-2">
          {group.map((row) => (
            <Link
              key={row.player_id}
              href={`/profilo/${row.player_id}`}
              className={cn(
                "podium-player group flex min-w-0 flex-col items-center gap-2 text-center",
                shared ? "max-w-[6.5rem] flex-1 sm:max-w-[9rem] basis-0" : "w-full",
                place === 1 && "podium-winner",
              )}
            >
              <PlayerAvatar player={row} size={avatar} />
              <span className="w-full min-w-0">
                <PlayerName
                  name={row.display_name}
                  className={cn(
                    "font-heading font-semibold group-hover:underline",
                    shared ? "text-xs sm:text-sm" : place === 1 ? "text-base sm:text-lg" : "text-sm sm:text-base",
                  )}
                />
                {row.title && (
                  <TitlePlate
                    title={row.title}
                    variant={row.title_style}
                    className="mt-1 text-[0.62rem] sm:text-[0.68rem]"
                  />
                )}
              </span>
            </Link>
          ))}
        </div>
        <span className="podium-player text-sm tabular-nums text-muted-foreground">
          <span className="font-bold text-foreground">{group[0].points}</span> Elo
          {shared && <span className="ml-1 hidden sm:inline">· pari merito</span>}
        </span>
      </div>
      <div
        className={cn(
          "podium-step relative flex w-full items-start justify-center overflow-hidden rounded-t-xl bg-gradient-to-b pt-2",
          s.height,
          s.block,
          s.glow,
        )}
        style={{ animationDelay: place === 1 ? "0.25s" : place === 2 ? "0.1s" : "0s" }}
      >
        <span className="font-heading text-3xl font-black drop-shadow-sm sm:text-4xl">
          {s.label}
        </span>
        {place === 1 && <span aria-hidden="true" className="podium-shine" />}
      </div>
    </li>
  );
}
