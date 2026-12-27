-- Classifica d'arrivo completa (giochi a punteggio): ogni giocatore ha la sua posizione.
-- Le partite già registrate restano con i soli vincitori (position null).

alter table public.match_players
  add column position smallint check (position between 1 and 50);

create or replace function public.record_match_ranked(
  p_game_id uuid,
  p_played_at date,
  p_player_ids uuid[],
  p_positions int[],
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_winners uuid[];
  v_match uuid;
  v_n int := coalesce(array_length(p_player_ids, 1), 0);
begin
  if auth.uid() is null then
    raise exception 'Devi essere loggato';
  end if;
  if v_n <> coalesce(array_length(p_positions, 1), 0) then
    raise exception 'Posizioni non valide';
  end if;
  if (select count(distinct x) from unnest(p_player_ids) as x) <> v_n then
    raise exception 'Giocatore ripetuto';
  end if;
  if exists (select 1 from unnest(p_positions) as x where x is null or x < 1 or x > v_n) then
    raise exception 'Posizioni non valide';
  end if;

  select array_agg(id) into v_winners
  from unnest(p_player_ids, p_positions) as t (id, pos)
  where pos = (select min(x) from unnest(p_positions) as x);

  v_match := public.record_match_core(auth.uid(), p_game_id, p_played_at, p_player_ids, v_winners, p_notes);

  update public.match_players mp
  set position = t.pos
  from unnest(p_player_ids, p_positions) as t (id, pos)
  where mp.match_id = v_match and mp.player_id = t.id;

  return v_match;
end;
$$;

revoke all on function public.record_match_ranked(uuid, date, uuid[], int[], text) from public, anon;
grant execute on function public.record_match_ranked(uuid, date, uuid[], int[], text) to authenticated;
