-- =====================================================================
-- Monete: vittoria 15 (prima 10), partecipazione 5 (prima 1).
-- La classifica non usa più i punti fissi: la calcola l'app con OpenSkill
-- (lib/rating.ts) rigiocando tutte le partite.
--
-- Retroattivo: per ogni partita già giocata si accredita la differenza
-- (+5 a chi ha vinto, +4 agli altri) con un movimento legato alla partita.
-- Così, se l'admin elimina una partita vecchia, delete_match storna il
-- totale giusto (15 o 5).
--
-- Le viste overall_standings e game_standings (punti 5/1) restano finché
-- l'app pubblicata le usa: si eliminano con una migrazione dopo il deploy.
-- =====================================================================

create or replace function public.record_match(
  p_game_id uuid,
  p_played_at date,
  p_player_ids uuid[],
  p_winner_ids uuid[],
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_players uuid[];
  v_winners uuid[];
  v_match_id uuid;
  v_player uuid;
  v_found int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select array_agg(distinct x) into v_players from unnest(p_player_ids) as x;
  select array_agg(distinct x) into v_winners from unnest(p_winner_ids) as x;

  if coalesce(array_length(v_players, 1), 0) < 2 then
    raise exception 'Servono almeno 2 giocatori';
  end if;
  if coalesce(array_length(v_winners, 1), 0) < 1 then
    raise exception 'Scegli almeno un vincitore';
  end if;
  if not (v_winners <@ v_players) then
    raise exception 'I vincitori devono essere tra i giocatori';
  end if;
  if p_played_at > current_date + 1 then
    raise exception 'La data non può essere nel futuro';
  end if;
  if not exists (select 1 from public.games where id = p_game_id) then
    raise exception 'Gioco non trovato';
  end if;

  select count(*) into v_found from public.profiles
  where id = any (v_players) and onboarded;
  if v_found <> array_length(v_players, 1) then
    raise exception 'Giocatore non valido';
  end if;

  insert into public.matches (game_id, played_at, created_by, notes)
  values (p_game_id, coalesce(p_played_at, current_date), v_uid, nullif(trim(p_notes), ''))
  returning id into v_match_id;

  foreach v_player in array v_players loop
    insert into public.match_players (match_id, player_id) values (v_match_id, v_player);

    if v_player = any (v_winners) then
      insert into public.match_winners (match_id, player_id) values (v_match_id, v_player);
      update public.profiles set coins = coins + 15 where id = v_player;
      insert into public.coin_transactions (user_id, amount, reason, match_id)
      values (v_player, 15, 'win', v_match_id);
    else
      update public.profiles set coins = coins + 5 where id = v_player;
      insert into public.coin_transactions (user_id, amount, reason, match_id)
      values (v_player, 5, 'participation', v_match_id);
    end if;
  end loop;

  return v_match_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Conguaglio sulle partite già giocate: ognuno arriva a 15 (vittoria) o
-- 5 (partecipazione) per partita, contando quello che aveva già ricevuto.
-- ---------------------------------------------------------------------
with target as (
  select
    mp.match_id,
    mp.player_id,
    case when mw.player_id is null then 5 else 15 end as amount,
    case when mw.player_id is null then 'participation' else 'win' end as reason
  from public.match_players mp
  left join public.match_winners mw using (match_id, player_id)
),
given as (
  select match_id, user_id as player_id, sum(amount)::int as amount
  from public.coin_transactions
  where match_id is not null and reason in ('win', 'participation')
  group by match_id, user_id
),
diff as (
  select t.match_id, t.player_id, t.reason, t.amount - coalesce(g.amount, 0) as delta
  from target t
  left join given g using (match_id, player_id)
  where t.amount - coalesce(g.amount, 0) <> 0
),
tx as (
  insert into public.coin_transactions (user_id, amount, reason, match_id)
  select player_id, delta, reason, match_id from diff
  returning user_id, amount
)
update public.profiles p
set coins = p.coins + s.total
from (select user_id, sum(amount)::int as total from tx group by user_id) s
where p.id = s.user_id;
