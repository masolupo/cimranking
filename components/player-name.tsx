import { textWidth } from "@/lib/text-width";
import { cn } from "@/lib/utils";

/**
 * Nome del giocatore mai tagliato: va a capo fra le parole e, se una parola non ci sta,
 * si rimpicciolisce quanto basta. Il contenitore deve avere una larghezza definita
 * (blocco, w-full o flex-1).
 */
export function PlayerName({ name, className }: { name: string; className?: string }) {
  const longest = Math.max(1, ...name.split(/\s+/).map(textWidth));
  return (
    <span className={cn("@container block min-w-0", className)}>
      <span
        className="block leading-tight text-balance wrap-anywhere"
        style={{ fontSize: `max(0.4rem, min(1em, ${(100 / longest).toFixed(2)}cqw))` }}
      >
        {name}
      </span>
    </span>
  );
}
