-- Parola usata: contrassegnata appena esce, non esce più finché non sono finite tutte.
alter table public.impostor_words add column used_at timestamptz;
update public.impostor_words w set used_at = now()
where exists (select 1 from public.impostor_rooms r where r.word_id = w.id);
create index impostor_words_unused_idx on public.impostor_words (id) where used_at is null;

create or replace function public.impostor_create_room(
  p_player_ids uuid[],
  p_impostors int,
  p_use_hint boolean,
  p_track_words boolean,
  p_secret_vote boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_players uuid[];
  v_n int;
  v_room uuid;
  v_game uuid;
  v_word public.impostor_words;
  v_hint text;
  v_impostors uuid[];
  i int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  -- l'ordine dell'array è l'ordine di turno (come siete seduti)
  select array_agg(x order by ord) into v_players
  from (
    select distinct on (x) x, ord
    from unnest(p_player_ids) with ordinality as t(x, ord)
    order by x, ord
  ) d;
  v_n := coalesce(array_length(v_players, 1), 0);

  if v_n < 3 then
    raise exception 'Servono almeno 3 giocatori';
  end if;
  if not (v_uid = any (v_players)) then
    raise exception 'Devi partecipare alla partita';
  end if;
  if p_impostors < 1 or p_impostors * 2 >= v_n then
    raise exception 'Numero di impostori non valido';
  end if;
  if (select count(*) from public.profiles where id = any (v_players) and onboarded) <> v_n then
    raise exception 'Giocatore non valido';
  end if;

  -- il gioco entra in classifica: lo creo se non c'è ancora
  select id into v_game from public.games
  where slug = 'impostore' or lower(name) in ('l''impostore', 'impostore')
  order by (slug = 'impostore') desc
  limit 1;
  if v_game is null then
    insert into public.games (name, slug, created_by)
    values ('L''impostore', 'impostore', v_uid)
    returning id into v_game;
  end if;

  -- parola: una mai usata (one shot); finite tutte, si riparte da zero
  select * into v_word from public.impostor_words w
  where w.used_at is null
  order by random() limit 1
  for update skip locked;
  if not found then
    update public.impostor_words set used_at = null;
    select * into v_word from public.impostor_words order by random() limit 1;
  end if;
  update public.impostor_words set used_at = now() where id = v_word.id;
  if not found then
    raise exception 'Nessuna parola disponibile';
  end if;

  -- indizio: uno a caso tra quelli della parola, uguale per tutti gli impostori
  v_hint := v_word.hints[1 + floor(random() * cardinality(v_word.hints))::int];

  select array_agg(x) into v_impostors
  from (select x from unnest(v_players) as x order by random() limit p_impostors) s;

  insert into public.impostor_rooms (host_id, use_hint, track_words, secret_vote, impostor_count, word_id)
  values (v_uid, p_use_hint, p_track_words, p_secret_vote, p_impostors, v_word.id)
  returning id into v_room;

  for i in 1 .. v_n loop
    insert into public.impostor_room_players (room_id, player_id, seat)
    values (v_room, v_players[i], i - 1);

    insert into public.impostor_secrets (room_id, player_id, role, shown)
    values (
      v_room,
      v_players[i],
      case when v_players[i] = any (v_impostors) then 'impostor' else 'innocent' end,
      case
        when v_players[i] = any (v_impostors) then (case when p_use_hint then v_hint else null end)
        else v_word.word
      end
    );
  end loop;

  return v_room;
end;
$$;
