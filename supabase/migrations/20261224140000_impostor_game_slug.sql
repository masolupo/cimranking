-- Il gioco "L’impostore" già presente (con 1 partita) diventa il gioco dell'impostore
-- virtuale: stesso id, quindi partite e statistiche restano intatte. Nome e slug
-- coincidono con quelli che cercano le funzioni impostor_*.
update public.games
set name = 'L''impostore', slug = 'impostore'
where slug = 'l-impostore'
  and not exists (select 1 from public.games where slug = 'impostore');
