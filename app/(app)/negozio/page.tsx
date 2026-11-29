import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Palette } from "lucide-react";
import { buyItem, equipItem, sellItem, unequipItem } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { CoinBadge, CoinIcon } from "@/components/coin-badge";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { PlayerAvatar } from "@/components/player-avatar";
import { TitlePlate } from "@/components/title-plate";
import { requireProfile } from "@/lib/auth";
import { sellPrice } from "@/lib/rules";
import type { PlayerCard, ShopItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Negozio" };

const SECTIONS: { type: ShopItem["type"]; title: string }[] = [
  { type: "aura", title: "Effetti animati" },
  { type: "crown", title: "Corone" },
  { type: "frame", title: "Cornici" },
  { type: "title", title: "Titoli" },
];

export default async function NegozioPage() {
  const { supabase, profile } = await requireProfile();
  const [{ data: items }, { data: owned }, { data: me }] = await Promise.all([
    supabase.from("shop_items").select("*").eq("active", true).order("sort").returns<ShopItem[]>(),
    supabase.from("user_items").select("item_id, equipped").eq("user_id", profile.id),
    supabase.from("player_cards").select("*").eq("id", profile.id).single<PlayerCard>(),
  ]);

  const ownedMap = new Map((owned ?? []).map((o) => [o.item_id as string, o.equipped as boolean]));
  const card = me ?? { ...profile, crown: null, frame: null, title: null };
  const themeCount = (items ?? []).filter((i) => i.type === "theme").length;

  return (
    <>
      <PageHeader
        title="Negozio"
        action={<CoinBadge amount={profile.coins} className="px-4 py-2 text-base" />}
      />

      <Link
        href="/personalizza"
        className="mb-10 flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-[conic-gradient(var(--lava-1),var(--lava-2),var(--lava-3),var(--lava-1))]">
          <Palette className="size-6" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading font-semibold">Temi e personalizzazione</span>
          <span className="block text-sm text-muted-foreground">
            {themeCount} temi (alcuni gratis, altri da comprare), sfondo, font e forme.
          </span>
        </span>
        <ArrowRight className="size-5 text-muted-foreground" aria-hidden="true" />
      </Link>

      {SECTIONS.map((section) => {
        const list = (items ?? []).filter((i) => i.type === section.type);
        if (list.length === 0) return null;
        return (
          <section key={section.type} className="mb-10">
            <SectionTitle>{section.title}</SectionTitle>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((item) => {
                const isOwned = ownedMap.has(item.id);
                const isEquipped = ownedMap.get(item.id) === true;
                const affordable = profile.coins >= item.price;
                const preview = {
                  ...card,
                  crown: item.type === "crown" ? item.asset_key : card.crown,
                  frame: item.type === "frame" ? item.asset_key : card.frame,
                  aura: item.type === "aura" ? item.asset_key : card.aura,
                };
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "flex flex-col overflow-hidden rounded-xl border bg-card",
                      isEquipped && "border-primary ring-1 ring-primary",
                    )}
                  >
                    <div className="relative flex h-36 items-center justify-center bg-[radial-gradient(circle_at_50%_60%,color-mix(in_oklch,var(--primary)_22%,transparent),transparent_70%)] px-3">
                      {isEquipped && (
                        <span className="absolute top-2 right-2 rounded-full bg-primary px-2 py-0.5 text-[0.65rem] font-semibold text-primary-foreground">
                          In uso
                        </span>
                      )}
                      {item.type === "title" ? (
                        <div className="flex min-w-0 flex-col items-center gap-2">
                          <PlayerAvatar player={card} size="md" />
                          <TitlePlate title={item.name} variant={item.asset_key} />
                        </div>
                      ) : (
                        <div className={cn(item.type === "aura" ? "pt-2" : "pt-6")}>
                          <PlayerAvatar player={preview} size="mdl" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-3 border-t p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 font-heading text-sm font-semibold leading-tight">{item.name}</p>
                        {!isOwned && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
                            <CoinIcon /> {item.price}
                          </span>
                        )}
                      </div>
                      <div className="mt-auto flex flex-col gap-1.5">
                        {isOwned ? (
                          <>
                            {isEquipped ? (
                              <ActionButton
                                variant="outline"
                                className="w-full"
                                action={unequipItem.bind(null, item.type)}
                              >
                                Togli
                              </ActionButton>
                            ) : (
                              <ActionButton className="w-full" action={equipItem.bind(null, item.id)}>
                                Equipaggia
                              </ActionButton>
                            )}
                            {item.price > 0 && (
                              <ActionButton
                                variant="ghost"
                                size="sm"
                                className="w-full text-muted-foreground"
                                action={sellItem.bind(null, item.id)}
                                confirmText={`Vendere "${item.name}" per ${sellPrice(item.price)} monete?${isEquipped ? " Verrà tolto dal tuo avatar." : ""}`}
                              >
                                Vendi per {sellPrice(item.price)}
                              </ActionButton>
                            )}
                          </>
                        ) : (
                          <ActionButton
                            className="w-full"
                            action={buyItem.bind(null, item.id)}
                            disabled={!affordable}
                            confirmText={`Comprare "${item.name}" per ${item.price} monete?`}
                          >
                            {affordable ? "Compra" : `Mancano ${item.price - profile.coins}`}
                          </ActionButton>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
