-- Lo sfondo animato (bolle) diventa un oggetto a pagamento, non esclusivo come i temi.

alter table public.shop_items drop constraint shop_items_type_check;
alter table public.shop_items
  add constraint shop_items_type_check check (type in ('crown', 'frame', 'title', 'theme', 'aura', 'background'));

alter table public.user_items drop constraint user_items_item_type_check;
alter table public.user_items
  add constraint user_items_item_type_check check (item_type in ('crown', 'frame', 'title', 'theme', 'aura', 'background'));

drop index public.user_items_exclusive_owner;
create unique index user_items_exclusive_owner
  on public.user_items (item_id)
  where item_type not in ('theme', 'background');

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

  if v_item.type not in ('theme', 'background')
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

-- Niente offerte sugli oggetti non esclusivi
create function public.check_offer_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.shop_items where id = new.item_id and type in ('theme', 'background')) then
    raise exception 'Questo oggetto non è esclusivo: si compra dal negozio';
  end if;
  return new;
end;
$$;

create trigger item_offers_check_item
  before insert on public.item_offers
  for each row execute function public.check_offer_item();

insert into public.shop_items (slug, name, description, type, price, asset_key, sort) values
  ('sfondo-animato', 'Sfondo animato', 'Bolle colorate che si muovono dietro le pagine.', 'background', 100, 'lava', 400);
