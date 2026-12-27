import Link from "next/link";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerName } from "@/components/player-name";
import { TitlePlate } from "@/components/title-plate";
import { cn } from "@/lib/utils";

export type ChipPlayer = {
  player_id: string;
  display_name: string;
  avatar_url: string | null;
  crown?: string | null;
  frame?: string | null;
  title?: string | null;
  title_style?: string | null;
};

export function PlayerChip({
  player,
  size = "sm",
  className,
  suffix,
}: {
  player: ChipPlayer;
  size?: "sm" | "md";
  className?: string;
  suffix?: React.ReactNode;
}) {
  return (
    <Link
      href={`/profilo/${player.player_id}`}
      className={cn("group flex min-w-0 items-center gap-2 rounded-md sm:gap-3", className)}
    >
      <PlayerAvatar player={player} size={size} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5 font-medium group-hover:underline">
          <PlayerName name={player.display_name} className="flex-1" />
          {suffix}
        </span>
        {player.title && <TitlePlate title={player.title} variant={player.title_style} className="mt-1 text-[0.6rem]" />}
      </span>
    </Link>
  );
}
