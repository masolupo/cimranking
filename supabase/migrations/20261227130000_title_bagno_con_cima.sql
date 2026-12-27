-- Nuova targhetta in negozio.
insert into public.shop_items (slug, name, description, type, price, asset_key, sort)
values ('titolo-bagno-con-cima', 'Bagno con Cima', 'Titolo mostrato sotto il nome.', 'title', 100, 'title', 95)
on conflict (slug) do nothing;
