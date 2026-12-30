import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Handshake, Palette } from "lucide-react";
import { buyItem, cancelOffer, equipItem, sellItem, unequipItem } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { CoinBadge, CoinIcon } from "@/components/coin-badge";
import { OfferForm } from "@/components/offer-form";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { PlayerAvatar } from "@/components/player-avatar";
import { TitlePlate } from "@/components/title-plate";
import { requireProfile } from "@/lib/auth";
import { sellPrice } from "@/lib/rules";
import type { ItemOffer, PlayerCard, ShopItem } from "@/lib/types";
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
  const [{ data: items }, { data: owned }, { data: me }, { data: owners }, { data: offers }, { data: names }] =
    await Promise.all([
    supabase.from("shop_items").select("*").eq("active", true).order("sort").returns<ShopItem[]>(),
    supabase.from("user_items").select("item_id, equipped").eq("user_id", profile.id),
    supabase.from("player_cards").select("*").eq("id", profile.id).single<PlayerCard>(),
    // proprietari degli oggetti esclusivi (tutto tranne i temi)
    supabase.from("user_items").select("item_id, user_id").not("item_type", "in", "(theme,background)"),
    // offerte in attesa che mi riguardano (le vede solo chi le fa o le riceve)
    supabase
      .from("item_offers")
      .select("id, item_id, buyer_id, seller_id, amount")
      .eq("status", "pending")
      .returns<Pick<ItemOffer, "id" | "item_id" | "buyer_id" | "seller_id" | "amount">[]>(),
    supabase.from("player_cards").select("id, display_name, banned"),
  ]);

  const ownedMap = new Map((owned ?? []).map((o) => [o.item_id as string, o.equipped as boolean]));
  const card = me ?? { ...profile, crown: null, frame: null, title: null };
  const ownerByItem = new Map((owners ?? []).map((o) => [o.item_id as string, o.user_id as string]));
  const bannedIds = new Set((names ?? []).filter((n) => n.banned).map((n) => n.id as string));
  const nameById = new Map((names ?? []).map((n) => [n.id as string, n.display_name as string]));
  const myOfferByItem = new Map(
    (offers ?? []).filter((o) => o.buyer_id === profile.id).map((o) => [o.item_id, o]),
  );
  const receivedCount = (offers ?? []).filter(
    (o) => o.seller_id === profile.id && !bannedIds.has(o.buyer_id),
  ).length;
  const sentCount = myOfferByItem.size;
  const themeCount = (items ?? []).filter((i) => i.type === "theme").length;

  return (
    <>
      <PageHeader
        title="Negozio"
        action={<CoinBadge amount={profile.coins} className="px-4 py-2 text-base" />}
      />

      <div className="mb-10 grid gap-4 lg:grid-cols-2">
      <Link
        href="/personalizza"
        className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted"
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

      <Link
        href="/offerte"
        className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary">
          <Handshake className="size-6" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading font-semibold">
            Offerte
            {receivedCount > 0 && (
              <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                {receivedCount} da valutare
              </span>
            )}
          </span>
          <span className="block text-sm text-muted-foreground">
            Gli oggetti sono esclusivi: se qualcuno ha già quello che vuoi, fagli un&apos;offerta.
            {sentCount > 0 && ` Ne hai ${sentCount} in attesa.`}
          </span>
        </span>
        <ArrowRight className="size-5 text-muted-foreground" aria-hidden="true" />
      </Link>
      </div>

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
                const ownerId = ownerByItem.get(item.id);
                const takenByOther = item.type !== "theme" && !isOwned && !!ownerId && ownerId !== profile.id;
                const myOffer = myOfferByItem.get(item.id);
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
                        <div className="flex w-full min-w-0 flex-col items-center gap-2 text-center">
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
                        ) : takenByOther ? (
                          <>
                            <p className="text-xs text-muted-foreground">
                              Posseduto da{" "}
                              <span className="font-semibold text-foreground">
                                {nameById.get(ownerId) ?? "un altro giocatore"}
                              </span>
                            </p>
                            {bannedIds.has(ownerId) ? null : myOffer ? (
                              <ActionButton
                                variant="outline"
                                className="w-full"
                                action={cancelOffer.bind(null, myOffer.id)}
                                confirmText={`Ritirare la tua offerta di ${myOffer.amount} monete?`}
                              >
                                Ritira offerta ({myOffer.amount})
                              </ActionButton>
                            ) : (
                              <OfferForm itemId={item.id} minAmount={item.price} maxAmount={profile.coins} />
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
