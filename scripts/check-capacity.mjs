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

// Transfers compete under the same workshop lock as confirmation and calendar changes.
const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const call = (expression) =>
  sql(`begin; set local role authenticated;
 set local "request.jwt.claim.sub"='${actor}'; select ${expression}; commit;`);
const dateAt = (offset) => sql(`select date_trunc('week',current_date+35)::date+${offset}`);
const manual = async (date, label) => {
  const id = await call(
    `public.create_manual_order(gen_random_uuid(),null,${quote(label)},null,null,'','phone',${quote(date)},'15:30',8,'Перенос тест',100000)`
  );
  assert.ok(id);
  assert.equal(
    await call(`public.move_order(${quote(id)},'quoted','confirmed',null,'Согласовано')`),
    "ok"
  );
  return id;
};
const transfer = (id, version, date, token) =>
  call(
    `public.reschedule_order(${quote(id)},${token ? quote(token) : "gen_random_uuid()"},${version},${quote(date)},'Перенос по просьбе клиента',true)`
  );
assert.equal(await call("public.save_workshop_calendar(array[1,2,3,4,5,6,7],null,1,0,0)"), "ok");
const sourceA = await manual(await dateAt(0), "Источник А");
const sourceB = await manual(await dateAt(7), "Источник Б");
const targetWeek = await dateAt(14);
assert.deepEqual(
  (
    await Promise.all([transfer(sourceA, 2, targetWeek), transfer(sourceB, 2, await dateAt(15))])
  ).sort(),
  ["ok", "week_full"]
);
assert.equal(await sql(`select private.week_used('${seller}',${quote(targetWeek)})`), "1");

const sourceC = await manual(await dateAt(28), "Источник В");
const dayTarget = await dateAt(35);
assert.equal(await call(`public.set_day_limit(${quote(dayTarget)},1)`), "ok");
assert.equal(
  await sql(
    `select public.submit_inquiry('capacity-test','${client}',gen_random_uuid(),'+70000000000',${quote(dayTarget)},8,null,'Соперник переноса')`
  ),
  "t"
);
const competitor = await sql(
  `select id from public.inquiries where seller_id='${seller}' and brief='Соперник переноса'`
);
assert.equal(
  await call(
    `public.move_order(${quote(competitor)},'request_submitted','quoted',100000,'Самовывоз')`
  ),
  "ok"
);
assert.deepEqual(
  (
    await Promise.all([
      transfer(sourceC, 2, dayTarget),
      call(`public.move_order(${quote(competitor)},'quoted','confirmed',null,'Согласовано')`),
    ])
  ).sort(),
  ["full", "ok"]
);
assert.equal(
  await sql(
    `select count(*) from public.inquiries where seller_id='${seller}' and event_date=${quote(dayTarget)} and stage in ('confirmed','in_production','ready','completed')`
  ),
  "1"
);

const sourceD = await manual(await dateAt(49), "Источник Г");
const vacationTarget = await dateAt(56);
const vacation = await Promise.all([
  transfer(sourceD, 2, vacationTarget),
  call(
    `public.add_workshop_vacation(gen_random_uuid(),${quote(vacationTarget)},${quote(vacationTarget)})`
  ),
]);
assert.equal(vacation.filter((value) => value === "ok").length, 1);
assert.ok(vacation.includes("closed") || vacation.includes("busy"));

const sourceE = await manual(await dateAt(70), "Источник Д");
assert.deepEqual(
  (
    await Promise.all([
      transfer(sourceE, 2, await dateAt(77)),
      transfer(sourceE, 2, await dateAt(78)),
    ])
  ).sort(),
  ["ok", "stale"]
);
const token = await sql("select gen_random_uuid()");
const repeatDate = await dateAt(79);
assert.deepEqual(
  await Promise.all([
    transfer(sourceE, 3, repeatDate, token),
    transfer(sourceE, 3, repeatDate, token),
  ]),
  ["ok", "ok"]
);
assert.equal(
  await sql(
    `select count(*) from public.order_events where inquiry_id=${quote(sourceE)} and kind='reschedule'`
  ),
  "2"
);
console.log(
  "Concurrent transfer: weekly slot, confirmation/day slot, vacation, stale version and retry OK"
);
