import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

assert.equal(process.env.PGDATABASE, "lakomio_test");
assert.equal(process.env.PGHOST, "127.0.0.1");
const exec = promisify(execFile);
const args = ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=sqlstate"];
const sql = async (statement) =>
  (await exec("psql", [...args, "-c", statement], { timeout: 15000 })).stdout.trim();
const firstAdmin = "90000000-0000-4000-8000-000000000001";
const secondAdmin = "90000000-0000-4000-8000-000000000002";
const application = "lakomio-admin-role-regression";
assert.equal(await sql("select count(*) from public.user_roles where role='admin'"), "0");
await sql(`
  insert into auth.users(id) values ('${firstAdmin}'),('${secondAdmin}');
  insert into public.user_roles(user_id,role) values ('${firstAdmin}','admin'),('${secondAdmin}','admin');
`);

const connection = spawn("psql", args, { stdio: ["pipe", "pipe", "pipe"] });
const lines = createInterface({ input: connection.stdout });
let pending;
let sequence = 0;
let errors = "";
connection.stderr.on("data", (data) => {
  errors += data;
});
lines.on("line", (line) => {
  if (!pending) return;
  if (line === pending.marker) {
    pending.resolve(pending.output.join("\n"));
    pending = undefined;
  } else pending.output.push(line);
});
connection.on("exit", () => pending?.reject(new Error(errors || "SQL connection closed")));
function query(statement) {
  return new Promise((resolve, reject) => {
    const marker = "completed_" + ++sequence;
    pending = { marker, output: [], resolve, reject };
    connection.stdin.write(statement + "\n\\echo " + marker + "\n");
  });
}

let competing;
try {
  assert.equal(
    await query(`
    begin;
    set local role authenticated;
    set local "request.jwt.claim.sub"='${firstAdmin}';
    select public.admin_set_role('${secondAdmin}','admin','revoke','Concurrent role maintenance');
  `),
    "ok"
  );
  await query("reset role;");
  let settled = false;
  competing = sql(`
    set application_name='${application}';
    begin;
    set local role authenticated;
    set local "request.jwt.claim.sub"='${secondAdmin}';
    select public.admin_set_role('${firstAdmin}','admin','revoke','Concurrent role maintenance');
    commit;
  `)
    .then(
      (result) => ({ result }),
      (error) => ({ error })
    )
    .then((outcome) => {
      settled = true;
      return outcome;
    });
  // Keep the first transaction open until the competing command finishes or waits on its lock.
  let waiting = false;
  for (let attempt = 0; attempt < 100 && !settled; attempt++) {
    const event = await query(`
      select pg_stat_clear_snapshot();
      select coalesce(wait_event_type,'') from pg_stat_activity where application_name='${application}';
    `);
    if (event.trim() === "Lock") {
      waiting = true;
      break;
    }
    await delay(20);
  }
  assert.ok(waiting || settled, "Second connection did not reach the role command");
  await query("commit;");
  const outcome = await competing;
  assert.equal(
    await sql("select count(*) from public.user_roles where role='admin'"),
    "1",
    "Last administrator was removed"
  );
  assert.match(
    outcome.error?.stderr ?? "",
    /42501/,
    "Revoked administrator retained permission to change roles"
  );
  assert.equal(
    await sql(
      `select count(*) from public.audit_logs where action='role.revoked' and resource in ('user:${firstAdmin}','user:${secondAdmin}')`
    ),
    "1"
  );
  console.log(
    "Concurrent role removals preserve the last administrator and recheck actor permissions OK"
  );
} finally {
  connection.stdin.end("rollback;\n");
  await competing;
  await sql(`delete from auth.users where id in ('${firstAdmin}','${secondAdmin}')`);
}
