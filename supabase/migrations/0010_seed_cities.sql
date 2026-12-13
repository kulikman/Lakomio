-- 0010_seed_cities.sql
-- Reference data: the cities a confectioner can pick from.
--
-- Idempotent on purpose (`on conflict do nothing`), so re-running the migration
-- or seeding a project twice never duplicates rows. Cities are geography, not
-- product content: adding a city is a data change, not an invented listing.

insert into public.cities (name, region, country_code, timezone, active)
values
  ('Волгоград', 'Волгоградская область', 'RU', 'Europe/Volgograd', true),
  ('Волжский', 'Волгоградская область', 'RU', 'Europe/Volgograd', true),
  ('Москва', 'город Москва', 'RU', 'Europe/Moscow', true),
  ('Санкт-Петербург', 'город Санкт-Петербург', 'RU', 'Europe/Moscow', true),
  ('Новосибирск', 'Новосибирская область', 'RU', 'Asia/Novosibirsk', true),
  ('Екатеринбург', 'Свердловская область', 'RU', 'Asia/Yekaterinburg', true),
  ('Казань', 'Республика Татарстан', 'RU', 'Europe/Moscow', true),
  ('Нижний Новгород', 'Нижегородская область', 'RU', 'Europe/Moscow', true),
  ('Челябинск', 'Челябинская область', 'RU', 'Asia/Yekaterinburg', true),
  ('Красноярск', 'Красноярский край', 'RU', 'Asia/Krasnoyarsk', true),
  ('Самара', 'Самарская область', 'RU', 'Europe/Samara', true),
  ('Уфа', 'Республика Башкортостан', 'RU', 'Asia/Yekaterinburg', true),
  ('Ростов-на-Дону', 'Ростовская область', 'RU', 'Europe/Moscow', true),
  ('Пермь', 'Пермский край', 'RU', 'Asia/Yekaterinburg', true)
on conflict (name, region, country_code) do nothing;
