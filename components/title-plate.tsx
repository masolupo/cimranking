import { cn } from "@/lib/utils";

/** Il titolo del giocatore come targhetta dorata (stile in globals.css). */
export function TitlePlate({ title, className }: { title: string; className?: string }) {
  return (
    <span className={cn("title-plate", className)}>
      <span className="title-plate-text">{title}</span>
      <span className="title-plate-shine" aria-hidden="true" />
    </span>
  );
}
