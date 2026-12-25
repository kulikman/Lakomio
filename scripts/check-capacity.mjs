import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec = promisify(execFile);

// The CI database is discarded at the end of the job. Two sessions must see committed fixtures.
assert.equal(process.env.PGDATABASE, "lakomio_test");
assert.equal(process.env.PGHOST, "127.0.0.1");
const sql = async (statement) =>
  (
    await exec("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", statement], { timeout: 15000 })
  ).stdout.trim();
const actor = "10000000-0000-4000-8000-000000000001";
const client = "10000000-0000-4000-8000-000000000002";
const seller = "10000000-0000-4000-8000-000000000003";
await sql(`
 insert into auth.users(id) values ('${actor}'),('${client}');
 insert into public.user_roles(user_id,role) values('${actor}','seller');
 insert into public.user_consents(user_id,consent_type,document_version) values
 ('${actor}','terms','2026-12-13'),('${actor}','personal_data','2026-12-13'),
 ('${client}','terms','2026-12-13'),('${client}','personal_data','2026-12-13');
 insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
 select '${seller}','${actor}','capacity-test',id,'Тест','verified',now() from public.cities where name='Волгоград';
 insert into public.day_limits values('${seller}',current_date+3,1);
 insert into public.inquiries(seller_id,customer_id,submission_id,phone,event_date,portions,brief,stage,price_kopecks,terms)
 select '${seller}','${client}',gen_random_uuid(),'+70000000000',current_date+3,n,'Торт','quoted',100000,'Условия' from generate_series(1,2) n;
`);
const confirm = (n) =>
  sql(`
 begin;
 set local role authenticated;
 set local "request.jwt.claim.sub"='${actor}';
 select public.move_order((select id from public.inquiries where portions=${n}),'quoted','confirmed',null,'Согласовано');
 select pg_sleep(0.35);
 commit;
`);
const result = await Promise.all([confirm(1), confirm(2)]);
assert.deepEqual(result.sort(), ["full", "ok"]);
assert.equal(await sql("select count(*) from public.order_events where stage='confirmed'"), "1");
await assert.rejects(
  sql(
    `select public.submit_inquiry('capacity-test','${client}',gen_random_uuid(),'+70000000000',current_date+3,5,null,'Новый запрос');`
  ),
  /day_full/
);
console.log("Concurrent confirmations and fully booked intake OK");
