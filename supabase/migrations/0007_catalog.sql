-- 0007_catalog.sql
-- Sellers and their desserts for the public catalog.
--
-- Read model only: buyers can select published products of verified sellers.
-- Everything else (creating a seller, publishing a product, uploading photos)
-- is done server-side with the service role until the seller workspace lands.
-- Design: docs/superpowers/specs/2026-12-13-catalog-design.md

create type public.seller_status as enum ('pending', 'verified', 'suspended');
create type public.product_status as enum ('draft', 'published', 'archived');
create type public.diet_tag as enum ('sugar_free', 'vegan', 'pp', 'lenten', 'gluten_free', 'diabetic');

-- ── Sellers ───────────────────────────────────────────────────────────────────

create table public.sellers (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null unique references public.profiles(id) on delete cascade,
  city_id      uuid not null references public.cities(id),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  display_name text not null check (char_length(display_name) between 2 and 80),
  about        text check (about is null or char_length(about) <= 2000),
  status       public.seller_status not null default 'pending',
  verified_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint sellers_verified_at_required check (status <> 'verified' or verified_at is not null)
);

create index sellers_city_verified_idx on public.sellers (city_id) where status = 'verified';

-- ── Products ──────────────────────────────────────────────────────────────────

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  seller_id       uuid not null references public.sellers(id) on delete cascade,
  slug            text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title           text not null check (char_length(title) between 2 and 120),
  description     text not null check (char_length(description) between 20 and 2000),
  -- Money is stored in minor units (kopecks) as an integer: payment providers
  -- work in minor units and floats are never acceptable for prices.
  price_kopecks   bigint not null check (price_kopecks > 0),
  currency        text not null default 'RUB' check (currency ~ '^[A-Z]{3}$'),
  weight_grams    integer check (weight_grams is null or weight_grams > 0),
  portions        integer check (portions is null or portions > 0),
  lead_time_hours smallint not null default 24 check (lead_time_hours between 0 and 720),
  diet_tags       public.diet_tag[] not null default '{}',
  status          public.product_status not null default 'draft',
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (seller_id, slug),
  constraint products_published_at_required check (status <> 'published' or published_at is not null)
);

create index products_catalog_idx on public.products (published_at desc) where status = 'published';
create index products_seller_idx on public.products (seller_id) where status = 'published';
create index products_diet_tags_idx on public.products using gin (diet_tags) where status = 'published';

-- ── Product photos ────────────────────────────────────────────────────────────

create table public.product_photos (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  -- products/{product_id}/{file_uuid}.{ext}; extensions are limited to raster
  -- formats on purpose (SVG is never accepted for user-uploaded content).
  storage_path text not null unique check (storage_path ~ '^products/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpe?g|png|webp)$'),
  alt          text not null check (char_length(alt) between 1 and 200),
  position     smallint not null default 0 check (position between 0 and 9),
  created_at   timestamptz not null default now(),
  -- Deferred so a whole gallery can be reordered in one transaction.
  constraint product_photos_position_unique unique (product_id, position) deferrable initially deferred
);

create index product_photos_product_idx on public.product_photos (product_id, position);

create trigger sellers_set_updated_at before update on public.sellers
for each row execute function public.set_updated_at();

create trigger products_set_updated_at before update on public.products
for each row execute function public.set_updated_at();

-- ── Row-Level Security ────────────────────────────────────────────────────────
-- Clients read, the server writes. There are no INSERT/UPDATE/DELETE policies
-- for anon or authenticated on purpose: a buyer must never be able to publish
-- a product or verify a seller.

alter table public.sellers enable row level security;
alter table public.products enable row level security;
alter table public.product_photos enable row level security;

grant select on public.sellers to anon, authenticated;
grant select on public.products to anon, authenticated;
grant select on public.product_photos to anon, authenticated;

create policy "Verified sellers are public"
  on public.sellers for select
  to anon, authenticated
  using (status = 'verified');

create policy "Published products of verified sellers are public"
  on public.products for select
  to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.sellers s
      where s.id = seller_id and s.status = 'verified'
    )
  );

create policy "Photos of published products are public"
  on public.product_photos for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      join public.sellers s on s.id = p.seller_id
      where p.id = product_id
        and p.status = 'published'
        and s.status = 'verified'
    )
  );

-- ── Storage ───────────────────────────────────────────────────────────────────
-- Public read of dessert photos; uploads go through the service role, which
-- bypasses RLS. Raster formats only, 5 MB per file.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-photos',
  'product-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "Product photos are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-photos');
