-- =====================================================================
-- L'IMPOSTORE: partita giocata nell'app, risultato registrato in automatico.
--
-- Segretezza: parola e ruolo di ognuno stanno in impostor_secrets, leggibile
-- solo dal proprietario della riga. Tutte le scritture passano da funzioni.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) La logica di record_match diventa riusabile (chi crea la partita è un
--    parametro). record_match resta identica per l'app.
-- ---------------------------------------------------------------------
create or replace function public.record_match_core(
  p_creator uuid,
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
  v_players uuid[];
  v_winners uuid[];
  v_match_id uuid;
  v_player uuid;
  v_found int;
begin
  if p_creator is null then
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
  values (p_game_id, coalesce(p_played_at, current_date), p_creator, nullif(trim(p_notes), ''))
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

revoke all on function public.record_match_core(uuid, uuid, date, uuid[], uuid[], text) from public, anon, authenticated;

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
begin
  return public.record_match_core(auth.uid(), p_game_id, p_played_at, p_player_ids, p_winner_ids, p_notes);
end;
$$;

-- ---------------------------------------------------------------------
-- 2) Tabelle
-- ---------------------------------------------------------------------
create table public.impostor_words (
  id uuid primary key default gen_random_uuid(),
  word text not null unique,
  hint text not null
);
-- RLS senza policy: i giocatori non leggono mai l'elenco, solo le funzioni.
alter table public.impostor_words enable row level security;

create table public.impostor_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id),
  status text not null default 'playing' check (status in ('playing', 'voting', 'result', 'done')),
  use_hint boolean not null,
  track_words boolean not null,
  secret_vote boolean not null,
  impostor_count int not null check (impostor_count >= 1),
  rounds int not null default 2,
  turn int not null default 0,
  vote_stage int not null default 0,
  ejected uuid[] not null default '{}',
  word_id uuid references public.impostor_words (id) on delete set null,
  final_word text,
  final_impostors uuid[],
  match_id uuid references public.matches (id) on delete set null,
  created_at timestamptz not null default now()
);
create index impostor_rooms_host_idx on public.impostor_rooms (host_id);
create index impostor_rooms_word_idx on public.impostor_rooms (word_id);
create index impostor_rooms_match_idx on public.impostor_rooms (match_id);

create table public.impostor_room_players (
  room_id uuid not null references public.impostor_rooms (id) on delete cascade,
  player_id uuid not null references public.profiles (id),
  seat int not null,
  primary key (room_id, player_id),
  unique (room_id, seat)
);
create index impostor_room_players_player_idx on public.impostor_room_players (player_id);

create table public.impostor_secrets (
  room_id uuid not null references public.impostor_rooms (id) on delete cascade,
  player_id uuid not null references public.profiles (id),
  role text not null check (role in ('innocent', 'impostor')),
  shown text,
  primary key (room_id, player_id)
);
create index impostor_secrets_player_idx on public.impostor_secrets (player_id);

create table public.impostor_clues (
  room_id uuid not null references public.impostor_rooms (id) on delete cascade,
  turn int not null,
  player_id uuid not null references public.profiles (id),
  text text not null,
  primary key (room_id, turn)
);
create index impostor_clues_player_idx on public.impostor_clues (player_id);

create table public.impostor_votes (
  room_id uuid not null references public.impostor_rooms (id) on delete cascade,
  stage int not null,
  voter_id uuid not null references public.profiles (id),
  target_id uuid not null references public.profiles (id),
  primary key (room_id, stage, voter_id)
);
create index impostor_votes_voter_idx on public.impostor_votes (voter_id);
create index impostor_votes_target_idx on public.impostor_votes (target_id);

-- ---------------------------------------------------------------------
-- 3) Accesso in lettura (la scrittura è solo via funzioni)
-- ---------------------------------------------------------------------
create or replace function public.impostor_is_member(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.impostor_room_players
    where room_id = p_room and player_id = (select auth.uid())
  );
$$;
revoke all on function public.impostor_is_member(uuid) from public, anon;
grant execute on function public.impostor_is_member(uuid) to authenticated;

alter table public.impostor_rooms enable row level security;
alter table public.impostor_room_players enable row level security;
alter table public.impostor_secrets enable row level security;
alter table public.impostor_clues enable row level security;
alter table public.impostor_votes enable row level security;

create policy "membri vedono la stanza" on public.impostor_rooms
  for select to authenticated using (public.impostor_is_member(id));

create policy "membri vedono i giocatori" on public.impostor_room_players
  for select to authenticated using (public.impostor_is_member(room_id));

create policy "ognuno vede il proprio segreto" on public.impostor_secrets
  for select to authenticated using (player_id = (select auth.uid()));

create policy "membri vedono le parole dette" on public.impostor_clues
  for select to authenticated using (public.impostor_is_member(room_id));

-- Voto segreto: i voti degli altri si vedono solo a votazione chiusa.
create policy "membri vedono i voti" on public.impostor_votes
  for select to authenticated using (
    public.impostor_is_member(room_id)
    and (
      voter_id = (select auth.uid())
      or exists (
        select 1 from public.impostor_rooms r
        where r.id = impostor_votes.room_id
          and (not r.secret_vote or r.status in ('result', 'done') or impostor_votes.stage < r.vote_stage)
      )
    )
  );

grant select on
  public.impostor_rooms, public.impostor_room_players, public.impostor_secrets,
  public.impostor_clues, public.impostor_votes
to authenticated;

-- ---------------------------------------------------------------------
-- 4) Funzioni di gioco
-- ---------------------------------------------------------------------

-- Svela parola e impostori e passa al risultato (uso interno).
create or replace function public.impostor_reveal(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.impostor_rooms r
  set status = 'result',
      final_word = (select w.word from public.impostor_words w where w.id = r.word_id),
      final_impostors = (
        select coalesce(array_agg(s.player_id), '{}')
        from public.impostor_secrets s where s.room_id = r.id and s.role = 'impostor'
      )
  where r.id = p_room;
end;
$$;
revoke all on function public.impostor_reveal(uuid) from public, anon, authenticated;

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

  -- parola: una che non è uscita nelle ultime 30 partite
  select * into v_word from public.impostor_words w
  where w.id not in (
    select r.word_id from public.impostor_rooms r
    where r.word_id is not null order by r.created_at desc limit 30
  )
  order by random() limit 1;
  if not found then
    select * into v_word from public.impostor_words order by random() limit 1;
  end if;
  if not found then
    raise exception 'Nessuna parola disponibile';
  end if;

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
        when v_players[i] = any (v_impostors) then (case when p_use_hint then v_word.hint else null end)
        else v_word.word
      end
    );
  end loop;

  return v_room;
end;
$$;

-- Il giocatore di turno dice (e, se attivo l'annotaggio, scrive) la sua parola.
-- Può farlo anche l'host al suo posto.
create or replace function public.impostor_submit_clue(p_room uuid, p_text text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.impostor_rooms;
  v_n int;
  v_cur uuid;
  v_text text := nullif(trim(p_text), '');
  v_role text;
  v_word text;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select * into v_room from public.impostor_rooms where id = p_room for update;
  if not found or not public.impostor_is_member(p_room) then
    raise exception 'Partita non trovata';
  end if;
  if v_room.status <> 'playing' then
    raise exception 'Non è il momento delle parole';
  end if;

  select count(*) into v_n from public.impostor_room_players where room_id = p_room;
  select player_id into v_cur from public.impostor_room_players
  where room_id = p_room and seat = v_room.turn % v_n;

  if v_uid <> v_cur and v_uid <> v_room.host_id then
    raise exception 'Non è il tuo turno';
  end if;

  if v_room.track_words then
    if v_text is null or char_length(v_text) > 40 then
      raise exception 'Scrivi una parola (massimo 40 caratteri)';
    end if;

    -- chi conosce la parola non può scriverla; agli impostori non si dice nulla
    select s.role into v_role from public.impostor_secrets s
    where s.room_id = p_room and s.player_id = v_cur;
    select w.word into v_word from public.impostor_words w where w.id = v_room.word_id;
    if v_role = 'innocent' and lower(v_text) = lower(v_word) then
      raise exception 'Non puoi scrivere la parola segreta';
    end if;

    insert into public.impostor_clues (room_id, turn, player_id, text)
    values (p_room, v_room.turn, v_cur, v_text);
  end if;

  update public.impostor_rooms
  set turn = turn + 1,
      status = case when turn + 1 >= v_n * rounds then 'voting' else 'playing' end
  where id = p_room;
end;
$$;

-- Voto (cambiabile finché non votano tutti). Un voto per impostore.
create or replace function public.impostor_vote(p_room uuid, p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.impostor_rooms;
  v_n int;
  v_needed int;
  v_votes int;
  v_top uuid;
  v_top_count int;
  v_second_count int;
begin
  if v_uid is null then
    raise exception 'Devi essere loggato';
  end if;

  select * into v_room from public.impostor_rooms where id = p_room for update;
  if not found or not public.impostor_is_member(p_room) then
    raise exception 'Partita non trovata';
  end if;
  if v_room.status <> 'voting' then
    raise exception 'Non è il momento del voto';
  end if;
  if v_uid = any (v_room.ejected) then
    raise exception 'Sei stato eliminato';
  end if;
  if p_target = v_uid then
    raise exception 'Non puoi votare te stesso';
  end if;
  if p_target = any (v_room.ejected)
     or not exists (select 1 from public.impostor_room_players where room_id = p_room and player_id = p_target) then
    raise exception 'Giocatore non valido';
  end if;

  insert into public.impostor_votes (room_id, stage, voter_id, target_id)
  values (p_room, v_room.vote_stage, v_uid, p_target)
  on conflict (room_id, stage, voter_id) do update set target_id = excluded.target_id;

  select count(*) into v_n from public.impostor_room_players where room_id = p_room;
  v_needed := v_n - coalesce(cardinality(v_room.ejected), 0);
  select count(*) into v_votes from public.impostor_votes
  where room_id = p_room and stage = v_room.vote_stage;

  if v_votes < v_needed then
    return;
  end if;

  -- votazione chiusa: viene eliminato il più votato, se è uno solo
  select target_id, count(*) into v_top, v_top_count
  from public.impostor_votes
  where room_id = p_room and stage = v_room.vote_stage
  group by target_id order by count(*) desc, target_id limit 1;

  select coalesce(max(c), 0) into v_second_count from (
    select count(*) as c from public.impostor_votes
    where room_id = p_room and stage = v_room.vote_stage and target_id <> v_top
    group by target_id
  ) t;

  update public.impostor_rooms
  set vote_stage = vote_stage + 1,
      ejected = case when v_top_count > v_second_count then array_append(ejected, v_top) else ejected end
  where id = p_room;

  if v_room.vote_stage + 1 >= v_room.impostor_count then
    perform public.impostor_reveal(p_room);
  end if;
end;
$$;

-- L'host chiude prima del tempo (passa al risultato).
create or replace function public.impostor_end(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.impostor_rooms;
begin
  select * into v_room from public.impostor_rooms where id = p_room for update;
  if not found or v_room.host_id is distinct from auth.uid() then
    raise exception 'Solo chi ha creato la partita può farlo';
  end if;
  if v_room.status not in ('playing', 'voting') then
    raise exception 'Partita già terminata';
  end if;
  perform public.impostor_reveal(p_room);
end;
$$;

-- L'host decide chi ha vinto: la partita entra in classifica (monete ed Elo).
create or replace function public.impostor_finish(p_room uuid, p_impostors_won boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.impostor_rooms;
  v_players uuid[];
  v_winners uuid[];
  v_game uuid;
  v_match uuid;
begin
  select * into v_room from public.impostor_rooms where id = p_room for update;
  if not found or v_room.host_id is distinct from auth.uid() then
    raise exception 'Solo chi ha creato la partita può farlo';
  end if;
  if v_room.status <> 'result' then
    raise exception 'La partita non è ancora al risultato';
  end if;

  select array_agg(player_id) into v_players from public.impostor_room_players where room_id = p_room;
  if p_impostors_won then
    v_winners := v_room.final_impostors;
  else
    select array_agg(x) into v_winners from unnest(v_players) as x where x <> all (v_room.final_impostors);
  end if;

  select id into v_game from public.games
  where slug = 'impostore' or lower(name) in ('l''impostore', 'impostore')
  order by (slug = 'impostore') desc
  limit 1;

  v_match := public.record_match_core(v_room.host_id, v_game, current_date, v_players, v_winners, null);

  update public.impostor_rooms set status = 'done', match_id = v_match where id = p_room;
  return v_match;
end;
$$;

-- L'host annulla una partita non ancora chiusa: non viene registrato nulla.
create or replace function public.impostor_cancel(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.impostor_rooms
  where id = p_room and host_id = auth.uid() and status <> 'done';
  if not found then
    raise exception 'Non puoi annullare questa partita';
  end if;
end;
$$;

revoke all on function
  public.impostor_create_room(uuid[], int, boolean, boolean, boolean),
  public.impostor_submit_clue(uuid, text),
  public.impostor_vote(uuid, uuid),
  public.impostor_end(uuid),
  public.impostor_finish(uuid, boolean),
  public.impostor_cancel(uuid)
from public, anon;
grant execute on function
  public.impostor_create_room(uuid[], int, boolean, boolean, boolean),
  public.impostor_submit_clue(uuid, text),
  public.impostor_vote(uuid, uuid),
  public.impostor_end(uuid),
  public.impostor_finish(uuid, boolean),
  public.impostor_cancel(uuid)
to authenticated;

-- ---------------------------------------------------------------------
-- 5) Tempo reale
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.impostor_rooms, public.impostor_room_players, public.impostor_clues, public.impostor_votes;

-- ---------------------------------------------------------------------
-- 6) Parole e indizi
-- ---------------------------------------------------------------------
insert into public.impostor_words (word, hint) values
  ('Calza', 'abbigliamento'), ('Cappotto', 'abbigliamento'), ('Cravatta', 'abbigliamento'),
  ('Sciarpa', 'abbigliamento'), ('Stivali', 'abbigliamento'), ('Occhiali', 'accessorio'),
  ('Ombrello', 'accessorio'), ('Orologio', 'accessorio'), ('Zaino', 'accessorio'),
  ('Pizza', 'cibo'), ('Lasagna', 'cibo'), ('Gelato', 'cibo'), ('Tiramisù', 'dolce'),
  ('Cornetto', 'colazione'), ('Pane', 'cibo'), ('Formaggio', 'cibo'), ('Sushi', 'cucina straniera'),
  ('Kebab', 'cucina straniera'), ('Pop corn', 'snack'), ('Cioccolato', 'dolce'),
  ('Caffè', 'bevanda'), ('Birra', 'bevanda'), ('Vino', 'bevanda'), ('Limonata', 'bevanda'),
  ('Banana', 'frutta'), ('Anguria', 'frutta'), ('Fragola', 'frutta'), ('Carota', 'verdura'),
  ('Patata', 'verdura'), ('Pomodoro', 'verdura'),
  ('Cane', 'animale'), ('Gatto', 'animale'), ('Leone', 'animale'), ('Pinguino', 'animale'),
  ('Delfino', 'animale'), ('Giraffa', 'animale'), ('Gallina', 'animale'), ('Ape', 'insetto'),
  ('Ragno', 'insetto'), ('Squalo', 'animale marino'), ('Tartaruga', 'animale'),
  ('Aereo', 'trasporto'), ('Treno', 'trasporto'), ('Bicicletta', 'trasporto'), ('Autobus', 'trasporto'),
  ('Barca', 'trasporto'), ('Monopattino', 'trasporto'), ('Motorino', 'trasporto'),
  ('Divano', 'casa'), ('Frigorifero', 'casa'), ('Letto', 'casa'), ('Lampadario', 'casa'),
  ('Specchio', 'casa'), ('Tappeto', 'casa'), ('Finestra', 'casa'), ('Forno', 'cucina'),
  ('Forchetta', 'cucina'), ('Padella', 'cucina'), ('Coltello', 'cucina'), ('Bicchiere', 'cucina'),
  ('Spazzolino', 'bagno'), ('Doccia', 'bagno'), ('Sapone', 'bagno'), ('Asciugamano', 'bagno'),
  ('Chitarra', 'musica'), ('Pianoforte', 'musica'), ('Batteria', 'musica'), ('Microfono', 'musica'),
  ('Cuffie', 'musica'), ('Concerto', 'evento'), ('Karaoke', 'intrattenimento'),
  ('Calcio', 'sport'), ('Tennis', 'sport'), ('Nuoto', 'sport'), ('Pallavolo', 'sport'),
  ('Palestra', 'sport'), ('Maratona', 'sport'), ('Scacchi', 'gioco'), ('Dadi', 'gioco'),
  ('Carte', 'gioco'), ('Monopoly', 'gioco da tavolo'), ('Tombola', 'gioco'),
  ('Spiaggia', 'luogo'), ('Montagna', 'luogo'), ('Ospedale', 'luogo'), ('Biblioteca', 'luogo'),
  ('Cinema', 'luogo'), ('Aeroporto', 'luogo'), ('Supermercato', 'luogo'), ('Luna Park', 'luogo'),
  ('Museo', 'luogo'), ('Chiesa', 'luogo'), ('Stadio', 'luogo'), ('Campeggio', 'vacanza'),
  ('Vulcano', 'natura'), ('Arcobaleno', 'natura'), ('Temporale', 'meteo'), ('Neve', 'meteo'),
  ('Deserto', 'natura'), ('Foresta', 'natura'), ('Isola', 'natura'), ('Cascata', 'natura'),
  ('Pirata', 'personaggio'), ('Cavaliere', 'personaggio'), ('Mago', 'personaggio'),
  ('Astronauta', 'professione'), ('Dentista', 'professione'), ('Pompiere', 'professione'),
  ('Cuoco', 'professione'), ('Pilota', 'professione'), ('Detective', 'professione'),
  ('Drago', 'fantasia'), ('Fantasma', 'fantasia'), ('Vampiro', 'fantasia'), ('Sirena', 'fantasia'),
  ('Computer', 'tecnologia'), ('Telefono', 'tecnologia'), ('Robot', 'tecnologia'),
  ('Videogioco', 'tecnologia'), ('Telecomando', 'tecnologia'), ('Stampante', 'tecnologia'),
  ('Compleanno', 'festa'), ('Natale', 'festa'), ('Matrimonio', 'festa'), ('Carnevale', 'festa'),
  ('Halloween', 'festa'), ('Capodanno', 'festa'),
  ('Matita', 'scuola'), ('Zaino scolastico', 'scuola'), ('Lavagna', 'scuola'), ('Esame', 'scuola'),
  ('Candela', 'oggetto'), ('Chiave', 'oggetto'), ('Martello', 'attrezzo'), ('Scala', 'attrezzo'),
  ('Lanterna', 'oggetto'), ('Valigia', 'viaggio'), ('Passaporto', 'viaggio'), ('Tenda', 'viaggio')
on conflict (word) do nothing;
