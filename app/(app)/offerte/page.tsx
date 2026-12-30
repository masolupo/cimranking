import type { Metadata } from "next";
import Link from "next/link";
import { acceptOffer, cancelOffer, rejectOffer } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { CoinBadge, CoinIcon } from "@/components/coin-badge";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { requireProfile } from "@/lib/auth";
import type { ItemOffer } from "@/lib/types";

export const metadata: Metadata = { title: "Offerte" };

type OfferRow = Pick<ItemOffer, "id" | "item_id" | "buyer_id" | "seller_id" | "amount" | "created_at">;

export default async function OffertePage() {
  const { supabase, profile } = await requireProfile();
  const [{ data: offers }, { data: items }, { data: names }] = await Promise.all([
    supabase
      .from("item_offers")
      .select("id, item_id, buyer_id, seller_id, amount, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .returns<OfferRow[]>(),
    supabase.from("shop_items").select("id, name"),
    supabase.from("player_cards").select("id, display_name, banned"),
  ]);

  const itemName = new Map((items ?? []).map((i) => [i.id as string, i.name as string]));
  const playerName = new Map((names ?? []).map((n) => [n.id as string, n.display_name as string]));
  // le offerte di un bannato restano in attesa e ricompaiono se viene sbannato
  const banned = new Set((names ?? []).filter((n) => n.banned).map((n) => n.id as string));
  const received = (offers ?? []).filter((o) => o.seller_id === profile.id && !banned.has(o.buyer_id));
  const sent = (offers ?? []).filter((o) => o.buyer_id === profile.id);

  return (
    <>
      <PageHeader
        title="Offerte"
        description="Aure, corone, cornici e titoli sono esclusivi: si comprano da chi li possiede."
        action={<CoinBadge amount={profile.coins} className="px-4 py-2 text-base" />}
      />

      <section className="mb-10">
        <SectionTitle>Ricevute</SectionTitle>
        {received.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessuna offerta da valutare.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {received.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{playerName.get(o.buyer_id) ?? "Un giocatore"}</span> offre{" "}
                  <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                    <CoinIcon /> {o.amount}
                  </span>{" "}
                  per <span className="font-semibold">{itemName.get(o.item_id) ?? "un oggetto"}</span>
                </p>
                <div className="flex gap-2">
                  <ActionButton
                    action={acceptOffer.bind(null, o.id)}
                    confirmText={`Vendere "${itemName.get(o.item_id) ?? "l'oggetto"}" per ${o.amount} monete?`}
                  >
                    Accetta
                  </ActionButton>
                  <ActionButton variant="outline" action={rejectOffer.bind(null, o.id)}>
                    Rifiuta
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-10">
        <SectionTitle>Inviate</SectionTitle>
        {sent.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Non hai offerte in attesa. Vai al <Link href="/negozio" className="underline">negozio</Link> per farne una.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {sent.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
                <p className="min-w-0 flex-1 text-sm">
                  Hai offerto{" "}
                  <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                    <CoinIcon /> {o.amount}
                  </span>{" "}
                  a <span className="font-semibold">{playerName.get(o.seller_id) ?? "un giocatore"}</span> per{" "}
                  <span className="font-semibold">{itemName.get(o.item_id) ?? "un oggetto"}</span>
                </p>
                <ActionButton variant="outline" action={cancelOffer.bind(null, o.id)}>
                  Ritira
                </ActionButton>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
