-- =====================================================================
-- Stile della targhetta: asset_key dei titoli dice come disegnarla.
-- 'title' = targhetta dorata (normale), 'rainbow' = scritta arcobaleno animata.
-- Il Direttore del CIM diventa arcobaleno. La vista player_cards espone lo
-- stile del titolo equipaggiato (colonna aggiunta in fondo).
-- =====================================================================

update public.shop_items set asset_key = 'rainbow' where slug = 'titolo-leggenda';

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
    where ui.user_id = p.id and ui.equipped and ui.item_type = 'title') as title_style
from public.profiles p
where p.onboarded;
