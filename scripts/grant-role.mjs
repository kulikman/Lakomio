#!/usr/bin/env node
/**
 * Bootstrap helper: grants a role to a user who already exists in Supabase Auth.
 *
 * Roles are written only by the server (`AGENTS.md`), so the very first
 * administrator cannot come from the UI — there is nobody to approve them yet.
 * This script is that one-time path; afterwards use the admin surfaces.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/grant-role.mjs +79990000000 admin
 *
 * Reads `.env.local` when present so a local run needs no extra exports.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";

import { approvedOrigin } from "../src/lib/ru-origin.ts";
import { parseRoleArgs } from "./lib/role-args.mjs";

function loadEnvFile() {
  const file = path.resolve(process.cwd(), ".env.local");
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (!key || process.env[key] !== undefined) continue;
      process.env[key] = (rawValue ?? "").replace(/^["']|["']$/g, "");
    }
  } catch {
    // No .env.local — rely on the real environment.
  }
}

function env() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Нужны SUPABASE_URL (или NEXT_PUBLIC_SUPABASE_URL) и SUPABASE_SERVICE_ROLE_KEY"
    );
  }
  return { url: approvedOrigin(url, process.env.LAKOMIO_RU_SUPABASE_ORIGIN), key };
}

async function findUserIdByPhone(supabase, phone) {
  const digits = phone.replace(/\D/g, "");

  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;

    const match = data.users.find((user) => (user.phone ?? "").replace(/\D/g, "") === digits);
    if (match) return match.id;
    if (data.users.length < 200) break;
  }

  return null;
}

async function main() {
  loadEnvFile();

  const { userId, phone, role } = parseRoleArgs(process.argv.slice(2));
  const { url, key } = env();

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const resolvedUserId = userId ?? (await findUserIdByPhone(supabase, phone ?? ""));
  if (!resolvedUserId) {
    console.error(`Пользователь с телефоном ${phone} не найден. Сначала войдите по телефону.`);
    process.exit(1);
  }

  const { error } = await supabase
    .from("user_roles")
    .upsert(
      { user_id: resolvedUserId, role },
      { onConflict: "user_id,role", ignoreDuplicates: true }
    );

  if (error) {
    console.error(`Не удалось выдать роль: ${error.message}`);
    process.exit(1);
  }

  console.log(`Роль ${role} выдана пользователю ${resolvedUserId}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
