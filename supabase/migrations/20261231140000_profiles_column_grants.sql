-- In produzione authenticated aveva l'UPDATE sull'intera tabella (permessi predefiniti
-- di Supabase): chiunque poteva cambiare is_admin, monete e banned del proprio profilo.
-- Si tolgono tutti i permessi di scrittura e si rimettono solo le colonne modificabili.
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, onboarded, preferences) on public.profiles to authenticated;
