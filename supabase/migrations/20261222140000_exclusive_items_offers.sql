-- Oggetti esclusivi + offerte tra giocatori.
--
-- Aure, corone, cornici e titoli diventano esclusivi: un solo proprietario per
-- oggetto. Chi lo vuole fa un'offerta al proprietario, che accetta o rifiuta.
-- I temi NON sono esclusivi e non si possono offrire.

-- 1) Esclusività garantita dal database (anche con acquisti simultanei)
create unique index if not exists user_items_exclusive_owner
  on public.user_items (item_id)
  where item_type <> 'theme';

-- 2) Nuove ragioni per i movimenti di monete
alter table public.coin_transactions drop constraint if exists coin_transactions_reason_check;
alter table public.coin_transactions add constraint coin_transactions_reason_check
  check (reason = any (array['win','participation','purchase','refund','sale','offer_sale','offer_purchase']));

-- 3) Offerte
create table if not exists public.item_offers (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.shop_items(id),
  buyer_id    uuid not null references public.profiles(id) on delete cascade,
  seller_id   uuid not null references public.profiles(id) on delete cascade,
  amount      integer not null check (amount > 0),
  status      text not null default 'pending'
              check (status in ('pending','accepted','rejected','cancelled')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

-- una sola offerta in attesa per giocatore e oggetto
create unique index if not exists item_offers_one_pending
  on public.item_offers (buyer_id, item_id) where status = 'pending';
create index if not exists item_offers_seller_idx on public.item_offers (seller_id, status);
create index if not exists item_offers_item_idx on public.item_offers (item_id, status);

alter table public.item_offers enable row level security;
drop policy if exists "offerte visibili a chi le fa o le riceve" on public.item_offers;
create policy "offerte visibili a chi le fa o le riceve" on public.item_offers
  for select to authenticated
  using ((select auth.uid()) in (buyer_id, seller_id));
revoke insert, update, delete on public.item_offers from anon, authenticated;

-- 4) Negozio: un oggetto esclusivo già posseduto non si compra
create or replace function public.buy_item(p_item_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_item public.shop_items;
  v_coins int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select * into v_item from public.shop_items where id = p_item_id and active;
  if not found then
    raise exception 'Oggetto non disponibile';
  end if;

  if exists (select 1 from public.user_items where user_id = v_uid and item_id = p_item_id) then
    raise exception 'Hai già questo oggetto';
  end if;

  if v_item.type <> 'theme'
     and exists (select 1 from public.user_items where item_id = p_item_id) then
    raise exception 'Oggetto già posseduto da un altro giocatore: fai un''offerta';
  end if;

  select coins into v_coins from public.profiles where id = v_uid for update;
  if v_coins < v_item.price then
    raise exception 'Monete insufficienti';
  end if;

  update public.profiles set coins = coins - v_item.price where id = v_uid;
  insert into public.user_items (user_id, item_id, item_type) values (v_uid, p_item_id, v_item.type);
  insert into public.coin_transactions (user_id, amount, reason, item_id)
  values (v_uid, -v_item.price, 'purchase', p_item_id);
exception
  when unique_violation then
    raise exception 'Oggetto già posseduto da un altro giocatore: fai un''offerta';
end;
$function$;

-- 5) Vendita al negozio: annulla le offerte in attesa su quell'oggetto
create or replace function public.sell_item(p_item_id uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_price int;
  v_refund int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select si.price into v_price
  from public.user_items ui
  join public.shop_items si on si.id = ui.item_id
  where ui.user_id = v_uid and ui.item_id = p_item_id
  for update of ui;

  if not found then
    raise exception 'Non possiedi questo oggetto';
  end if;
  if v_price = 0 then
    raise exception 'Gli oggetti gratuiti non si possono vendere';
  end if;

  v_refund := (v_price * 70) / 100;

  delete from public.user_items where user_id = v_uid and item_id = p_item_id;
  update public.item_offers set status = 'cancelled', resolved_at = now()
  where item_id = p_item_id and status = 'pending';
  update public.profiles set coins = coins + v_refund where id = v_uid;
  insert into public.coin_transactions (user_id, amount, reason, item_id)
  values (v_uid, v_refund, 'sale', p_item_id);

  return v_refund;
end;
$function$;

-- 6) Fare un'offerta
create or replace function public.make_offer(p_item_id uuid, p_amount integer)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_item public.shop_items;
  v_owner uuid;
  v_coins int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select * into v_item from public.shop_items where id = p_item_id and active;
  if not found then
    raise exception 'Oggetto non disponibile';
  end if;
  if v_item.type = 'theme' then
    raise exception 'I temi non sono esclusivi: si comprano dal negozio';
  end if;

  select user_id into v_owner from public.user_items where item_id = p_item_id;
  if not found then
    raise exception 'Nessuno possiede questo oggetto: compralo dal negozio';
  end if;
  if v_owner = v_uid then
    raise exception 'Hai già questo oggetto';
  end if;

  if p_amount is null or p_amount < v_item.price then
    raise exception 'L''offerta deve essere almeno %', v_item.price;
  end if;

  select coins into v_coins from public.profiles where id = v_uid;
  if v_coins < p_amount then
    raise exception 'Monete insufficienti';
  end if;

  insert into public.item_offers (item_id, buyer_id, seller_id, amount)
  values (p_item_id, v_uid, v_owner, p_amount);
exception
  when unique_violation then
    raise exception 'Hai già un''offerta in attesa per questo oggetto: ritirala per farne un''altra';
end;
$function$;

-- 7) Accettare un'offerta (solo il proprietario)
create or replace function public.accept_offer(p_offer_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_offer public.item_offers;
  v_buyer_coins int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select * into v_offer from public.item_offers where id = p_offer_id for update;
  if not found or v_offer.seller_id <> v_uid then
    raise exception 'Offerta non trovata';
  end if;
  if v_offer.status <> 'pending' then
    raise exception 'Offerta già conclusa';
  end if;

  -- l'oggetto deve essere ancora di chi riceve l'offerta
  perform 1 from public.user_items
  where user_id = v_uid and item_id = v_offer.item_id for update;
  if not found then
    raise exception 'Non possiedi più questo oggetto';
  end if;

  -- blocca i due profili in ordine fisso (evita deadlock)
  perform 1 from public.profiles
  where id in (v_offer.buyer_id, v_offer.seller_id) order by id for update;

  select coins into v_buyer_coins from public.profiles where id = v_offer.buyer_id;
  if v_buyer_coins < v_offer.amount then
    raise exception 'Chi ha fatto l''offerta non ha più abbastanza monete';
  end if;

  update public.profiles set coins = coins - v_offer.amount where id = v_offer.buyer_id;
  update public.profiles set coins = coins + v_offer.amount where id = v_offer.seller_id;

  delete from public.user_items where user_id = v_offer.seller_id and item_id = v_offer.item_id;
  insert into public.user_items (user_id, item_id, item_type)
  select v_offer.buyer_id, si.id, si.type from public.shop_items si where si.id = v_offer.item_id;

  insert into public.coin_transactions (user_id, amount, reason, item_id)
  values (v_offer.buyer_id, -v_offer.amount, 'offer_purchase', v_offer.item_id),
         (v_offer.seller_id, v_offer.amount, 'offer_sale', v_offer.item_id);

  update public.item_offers set status = 'accepted', resolved_at = now() where id = v_offer.id;
  update public.item_offers set status = 'cancelled', resolved_at = now()
  where item_id = v_offer.item_id and status = 'pending' and id <> v_offer.id;
end;
$function$;

-- 8) Rifiutare (proprietario) e ritirare (chi ha offerto)
create or replace function public.reject_offer(p_offer_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Devi essere loggato';
  end if;
  update public.item_offers set status = 'rejected', resolved_at = now()
  where id = p_offer_id and seller_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Offerta non trovata';
  end if;
end;
$function$;

create or replace function public.cancel_offer(p_offer_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Devi essere loggato';
  end if;
  update public.item_offers set status = 'cancelled', resolved_at = now()
  where id = p_offer_id and buyer_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Offerta non trovata';
  end if;
end;
$function$;

-- 9) Chi può chiamare le nuove funzioni
revoke execute on function public.make_offer(uuid, integer) from public, anon;
revoke execute on function public.accept_offer(uuid) from public, anon;
revoke execute on function public.reject_offer(uuid) from public, anon;
revoke execute on function public.cancel_offer(uuid) from public, anon;
grant execute on function public.make_offer(uuid, integer) to authenticated;
grant execute on function public.accept_offer(uuid) to authenticated;
grant execute on function public.reject_offer(uuid) to authenticated;
grant execute on function public.cancel_offer(uuid) to authenticated;
