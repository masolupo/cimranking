import { textWidth } from "@/lib/text-width";
import { cn } from "@/lib/utils";

/**
 * Il titolo del giocatore come targhetta (stile in globals.css), sempre intera su una riga:
 * se lo spazio non basta si rimpicciolisce. Il contenitore deve avere una larghezza definita.
 * `variant` è l'asset_key del titolo: "rainbow" = scritta arcobaleno animata,
 * qualsiasi altro valore = targhetta dorata.
 */
export function TitlePlate({
  title,
  variant,
  className,
}: {
  title: string;
  variant?: string | null;
  className?: string;
}) {
  // testo maiuscolo + spaziatura fra le lettere (0.04em) + margini laterali (1em per lato)
  const width = textWidth(title.toUpperCase()) + [...title].length * 0.04 + 2;
  return (
    <span className={cn("@container block w-full min-w-0 text-[0.68rem] leading-none", className)}>
      <span
        className={cn("title-plate", variant === "rainbow" && "title-plate--rainbow")}
        style={{ fontSize: `min(1em, calc((100cqw - 4px) / ${width.toFixed(2)}))` }}
      >
        <span className="title-plate-text">{title}</span>
        <span className="title-plate-shine" aria-hidden="true" />
      </span>
    </span>
  );
}
