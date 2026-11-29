import { cn } from "@/lib/utils";

/**
 * Il titolo del giocatore come targhetta (stile in globals.css).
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
  return (
    <span className={cn("title-plate", variant === "rainbow" && "title-plate--rainbow", className)}>
      <span className="title-plate-text">{title}</span>
      <span className="title-plate-shine" aria-hidden="true" />
    </span>
  );
}
