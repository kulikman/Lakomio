-- 0009_seller_application_policies.sql
-- A confectioner applies and edits their own application; only a moderator can
-- change the decision.
--
-- The `with check (status = 'pending')` clause is the real barrier against
-- self-approval: any attempt to write `status = 'verified'` produces a row that
-- fails the check, so RLS rejects the whole update. There is still no write
-- policy on public.user_roles — the `seller` role is granted by the server.

create policy "Owners read own seller"
  on public.sellers for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy "Owners apply as seller"
  on public.sellers for insert
  to authenticated
  with check ((select auth.uid()) = profile_id and status = 'pending');

create policy "Owners edit own seller while pending"
  on public.sellers for update
  to authenticated
  using ((select auth.uid()) = profile_id and status in ('pending', 'rejected'))
  with check ((select auth.uid()) = profile_id and status = 'pending');
