-- "Stratega" diventa "Furgone Scopato".
update public.shop_items set name = 'Furgone Scopato' where slug = 'titolo-stratega';

-- "Fortunello" eliminato per sempre: chi l'aveva riceve indietro il prezzo pieno
-- (movimento 'refund', così saldo e storico continuano a coincidere).
with item as (
  select id, price from public.shop_items where slug = 'titolo-fortunello'
),
owners as (
  delete from public.user_items ui
  using item
  where ui.item_id = item.id
  returning ui.user_id, item.price
),
refunds as (
  insert into public.coin_transactions (user_id, amount, reason)
  select user_id, price, 'refund' from owners where price > 0
  returning user_id, amount
)
update public.profiles p
set coins = p.coins + r.amount
from refunds r
where p.id = r.user_id;

-- lo storico degli acquisti resta, senza più il collegamento all'oggetto
update public.coin_transactions set item_id = null
where item_id = (select id from public.shop_items where slug = 'titolo-fortunello');

delete from public.shop_items where slug = 'titolo-fortunello';
