-- Only for disposable Postgres in CI. Minimal substitutes for Supabase schemas.
do $$ begin
  if current_database() <> 'lakomio_test' then raise exception 'test DB only'; end if;
end $$;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key, phone text, created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
$$;
grant usage on schema auth to authenticated, anon;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(bucket_id text);
create publication supabase_realtime;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
