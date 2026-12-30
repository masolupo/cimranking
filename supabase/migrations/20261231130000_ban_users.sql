-- Ban degli utenti: si spegne solo l'accesso. Partite, Elo, monete e oggetti restano,
-- quindi togliendo il ban torna tutto come prima.
--
-- banned NON è nei GRANT di update di profiles: si cambia solo con set_banned (solo masolupo).

alter table public.profiles
  add column banned boolean not null default false;

create function public.is_banned(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = p_user and banned);
$$;

revoke execute on function public.is_banned(uuid) from public;
grant execute on function public.is_banned(uuid) to anon, authenticated, service_role;

create or replace view public.player_cards
with (security_invoker = true) as
select
  p.id,
  p.display_name,
  p.avatar_url,
  p.coins,
  (select si.asset_key from public.user_items ui join public.shop_items si on si.id = ui.item_id
    where ui.user_id = p.id and ui.equipped and ui.item_type = 'crown') as crown,
  (select si.asset_key from public.user_items ui join public.shop_items si on si.id = ui.item_id
    where ui.user_id = p.id and ui.equipped and ui.item_type = 'frame') as frame,
  (select si.name from public.user_items ui join public.shop_items si on si.id = ui.item_id
    where ui.user_id = p.id and ui.equipped and ui.item_type = 'title') as title,
  (select si.asset_key from public.user_items ui join public.shop_items si on si.id = ui.item_id
    where ui.user_id = p.id and ui.equipped and ui.item_type = 'aura') as aura,
  (select si.asset_key from public.user_items ui join public.shop_items si on si.id = ui.item_id
    where ui.user_id = p.id and ui.equipped and ui.item_type = 'title') as title_style,
  p.banned
from public.profiles p
where p.onboarded;

create function public.set_banned(p_user_id uuid, p_banned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- solo masolupo, anche se in futuro ci saranno altri admin
  if auth.uid() is distinct from 'c3f9c838-0138-4d78-a828-8de31d85465c'::uuid then
    raise exception 'Non puoi bannare';
  end if;

  update public.profiles set banned = p_banned where id = p_user_id and id <> auth.uid();
  if not found then
    raise exception 'Utente non trovato';
  end if;
end;
$$;

revoke execute on function public.set_banned(uuid, boolean) from public, anon;
grant execute on function public.set_banned(uuid, boolean) to authenticated;

-- 1) Un bannato non può fare niente tramite le API. Può solo leggere i profili,
--    così l'app sa di dovergli mostrare la pagina "sospeso".
create function public.check_not_banned()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if public.is_banned(auth.uid())
     and not (current_setting('request.method', true) = 'GET'
              and current_setting('request.path', true) = '/profiles') then
    raise sqlstate 'PT403' using message = 'Account sospeso';
  end if;
end;
$$;

grant execute on function public.check_not_banned() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.check_not_banned';
notify pgrst, 'reload config';

-- lo storage non passa dal controllo qui sopra
create policy "i bannati non caricano file" on storage.objects
  as restrictive for insert to authenticated
  with check (not public.is_banned((select auth.uid())));

-- 2) Gli altri non possono coinvolgere un bannato (le sue monete e il suo Elo restano fermi)
create function public.check_player_not_banned()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_banned(new.player_id) then
    raise exception 'Giocatore sospeso';
  end if;
  return new;
end;
$$;

create trigger match_players_not_banned
  before insert on public.match_players
  for each row execute function public.check_player_not_banned();

create function public.check_offer_not_banned()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('pending', 'accepted')
     and (public.is_banned(new.buyer_id) or public.is_banned(new.seller_id)) then
    raise exception 'Giocatore sospeso';
  end if;
  return new;
end;
$$;

create trigger item_offers_not_banned
  before insert or update on public.item_offers
  for each row execute function public.check_offer_not_banned();
