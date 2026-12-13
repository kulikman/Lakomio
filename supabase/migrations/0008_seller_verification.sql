-- 0008_seller_verification.sql
-- Seller applications get a review trail: the `rejected` status and the fields
-- a moderator fills in.
--
-- Why this is a separate migration from the policies in 0009: PostgreSQL does
-- not allow a new enum value to be used in the same transaction that adds it,
-- and the owner policies reference 'rejected'.

alter type public.seller_status add value if not exists 'rejected';

alter table public.sellers
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists moderator_comment text
    check (moderator_comment is null or char_length(moderator_comment) <= 1000),
  add column if not exists applied_at timestamptz not null default now();
