import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Structural guardrails for `supabase/migrations`.
 *
 * These tests do not touch a database: they parse the SQL and enforce the rules
 * from `AGENTS.md` and `docs/ARCHITECTURE.md` that are easy to forget in a late
 * Friday patch — RLS in the same migration, an explicit policy per table,
 * no blanket `using (true)`, roles not writable from the client, and
 * `security definer` functions with a pinned `search_path`.
 */

const MIGRATIONS_DIR = fileURLToPath(new URL("../../../supabase/migrations", import.meta.url));

type Migration = { file: string; sql: string };
type Policy = { file: string; table: string; command: string; roles: string; body: string };

const migrationFiles = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();

const migrations: Migration[] = migrationFiles.map((file) => ({
  file,
  sql: readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").toLowerCase(),
}));

function collect(pattern: RegExp, sql: string): RegExpMatchArray[] {
  return [...sql.matchAll(pattern)];
}

const tables = migrations.flatMap(({ file, sql }) =>
  collect(/create table(?: if not exists)? public\.([a-z0-9_]+)/g, sql).flatMap((match) =>
    match[1] ? [{ file, table: match[1] }] : []
  )
);

const rlsEnabled = new Set(
  migrations.flatMap(({ sql }) =>
    collect(/alter table public\.([a-z0-9_]+)\s+enable row level security/g, sql).flatMap(
      (match) => (match[1] ? [match[1]] : [])
    )
  )
);

const policies: Policy[] = migrations.flatMap(({ file, sql }) =>
  collect(
    /create policy\s+"[^"]*"\s+on public\.([a-z0-9_]+)\s+for\s+([a-z]+)([\s\S]*?);/g,
    sql
  ).flatMap((match) => {
    const [, table, command, body] = match;
    if (!table || !command || !body) return [];
    const roles = /to\s+([a-z_,\s]+)/.exec(body)?.[1]?.replace(/\s+/g, " ").trim() ?? "public";
    return [{ file, table, command, roles, body }];
  })
);

function isClientRole(policy: Policy): boolean {
  return ["anon", "authenticated", "public"].some((role) => policy.roles.includes(role));
}

describe("supabase migrations", () => {
  it("находит миграции и таблицы", () => {
    expect(migrations.length).toBeGreaterThan(0);
    expect(tables.length).toBeGreaterThan(0);
    expect(policies.length).toBeGreaterThan(0);
  });

  it("именует миграции как NNNN_snake_case.sql", () => {
    for (const file of migrationFiles) {
      expect(file, `Файл ${file} не соответствует шаблону 0001_init.sql`).toMatch(
        /^\d{4}_[a-z0-9_]+\.sql$/
      );
    }
  });

  it("включает RLS в той же миграции, где создаёт таблицу", () => {
    const withoutRls = tables.filter(({ table }) => !rlsEnabled.has(table));
    expect(
      withoutRls.map(({ file, table }) => `${file}: public.${table}`),
      "Таблица создана без `alter table ... enable row level security;`"
    ).toEqual([]);
  });

  it("даёт каждой таблице под RLS хотя бы одну политику", () => {
    const covered = new Set(policies.map((policy) => policy.table));
    const uncovered = [...rlsEnabled].filter((table) => !covered.has(table)).sort();
    expect(uncovered, "RLS включён, но политик нет — таблица недоступна или доступ забыт").toEqual(
      []
    );
  });

  it("не открывает таблицы клиентским ролям целиком", () => {
    const blanket = policies.filter(
      (policy) =>
        isClientRole(policy) &&
        (policy.command === "all" ||
          /\busing\s*\(\s*true\s*\)/.test(policy.body) ||
          /\bwith check\s*\(\s*true\s*\)/.test(policy.body))
    );
    expect(
      blanket.map(
        (policy) => `${policy.file}: ${policy.table} for ${policy.command} to ${policy.roles}`
      ),
      "Политика `for all` или `using (true)` открывает всю таблицу клиенту"
    ).toEqual([]);
  });

  it("не позволяет клиенту выдавать себе роли", () => {
    const writable = policies.filter(
      (policy) =>
        policy.table === "user_roles" &&
        isClientRole(policy) &&
        ["insert", "update", "delete", "all"].includes(policy.command)
    );
    expect(
      writable.map((policy) => `${policy.file}: user_roles for ${policy.command}`),
      "Роли выдаются только сервером: у user_roles не должно быть пишущих политик для клиента"
    ).toEqual([]);
  });

  it("изолирует пользовательские таблицы по auth.uid()", () => {
    const ownershipPredicate = /auth\.uid\(\)\s*=|\(\s*select auth\.uid\(\)\s*\)\s*=/;
    const userOwned = policies.filter(
      (policy) =>
        isClientRole(policy) &&
        ["profiles", "devices", "user_consents", "notifications", "audit_logs"].includes(
          policy.table
        )
    );
    const unscoped = userOwned.filter((policy) => !ownershipPredicate.test(policy.body));
    expect(
      unscoped.map((policy) => `${policy.file}: ${policy.table} for ${policy.command}`),
      "Политика не ограничивает строки владельцем (auth.uid())"
    ).toEqual([]);
  });

  it("фиксирует search_path в security definer функциях", () => {
    const offenders = migrations.flatMap(({ file, sql }) =>
      collect(/create (?:or replace )?function\s+([\w.]+)\s*\([\s\S]*?\$\$/g, sql).flatMap(
        (match) => {
          const [header, name] = match;
          if (!header || !name || !header.includes("security definer")) return [];
          return header.includes("set search_path") ? [] : [`${file}: ${name}`];
        }
      )
    );
    expect(offenders, "`security definer` без `set search_path` уязвим к подмене схемы").toEqual(
      []
    );
  });

  it("сеет справочник городов идемпотентно", () => {
    const seed = migrations.find(({ sql }) => sql.includes("insert into public.cities"));
    expect(seed, "нет миграции со справочником городов").toBeDefined();
    expect(seed?.sql).toContain("on conflict");

    const seeded = [...(seed?.sql.matchAll(/\(\s*'([^']+)'\s*,\s*'[^']+'\s*,\s*'ru'/g) ?? [])].map(
      (match) => match[1]
    );
    expect(seeded.length).toBeGreaterThanOrEqual(12);
    expect(new Set(seeded).size).toBe(seeded.length);
    expect(seeded).toEqual(expect.arrayContaining(["волгоград", "волжский", "москва"]));
  });

  it("даёт кондитеру подать заявку и не даёт подтвердить себя", () => {
    expect(migrations.some(({ sql }) => sql.includes("add value if not exists 'rejected'"))).toBe(
      true
    );

    const sellerPolicies = policies.filter(
      (policy) => policy.table === "sellers" && isClientRole(policy)
    );
    expect(sellerPolicies.map((policy) => policy.command).sort()).toEqual([
      "insert",
      "select",
      "select",
      "update",
    ]);

    for (const policy of sellerPolicies.filter((entry) => entry.command !== "select")) {
      expect(policy.body).toContain("auth.uid()");
      expect(policy.body).toContain("status = 'pending'");
    }
  });

  // `sellers` is not listed here: since the Phase 1 closure it carries owner
  // write policies for applications. Its guard is the dedicated test below,
  // which also requires `with check (status = 'pending')`.
  it("держит email-очередь и вебхук-события только для сервера", () => {
    for (const table of ["email_outbox", "email_suppressions", "email_webhook_events"]) {
      const clientPolicies = policies.filter(
        (policy) => policy.table === table && isClientRole(policy)
      );
      expect(clientPolicies, `${table} не должен быть доступен клиентским ролям`).toEqual([]);
    }
    for (const fn of ["claim_email_outbox", "apply_email_webhook_event"]) {
      expect(
        migrations.some(({ sql }) => sql.includes(`create function public.${fn}`)),
        `${fn} должен существовать`
      ).toBe(true);
    }
  });

  it("даёт клиенту только чтение каталога", () => {
    for (const table of ["products", "product_photos"]) {
      expect(tables.map((entry) => entry.table)).toContain(table);
      const clientCommands = policies
        .filter((policy) => policy.table === table && isClientRole(policy))
        .map((policy) => policy.command);
      expect(clientCommands, `${table} должен быть доступен клиенту только на select`).toEqual([
        "select",
      ]);
    }
  });
});
