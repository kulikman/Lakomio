#!/usr/bin/env node
/**
 * The one command that answers "is this change safe to ship?".
 *
 * It exists because "I ran the checks" was not verifiable: when `node_modules`
 * is missing, `pnpm verify` used to die inside ESLint with a confusing
 * "command not found", and the failure looked like a lint error instead of a
 * broken environment. This script checks the environment first, then runs every
 * gate in order and prints a pass/fail summary.
 *
 * Usage:
 *   pnpm verify               # lint + types + format + dead code + tests + audit
 *   pnpm verify:offline       # same, without the network-dependent audit
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIN_NODE_MAJOR = 20;
const skipAudit = process.argv.includes("--skip-audit");

/** Required local binaries — a missing one means dependencies were never installed. */
const REQUIRED_BINARIES = ["eslint", "prettier", "knip", "tsc", "vitest"];

function fail(title, hint) {
  console.error(`\n✗ ${title}`);
  if (hint) console.error(`  ${hint}`);
  console.error("\nПроверка не выполнена: окружение репозитория не готово.\n");
  process.exit(1);
}

function assertEnvironment() {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (!Number.isInteger(nodeMajor) || nodeMajor < MIN_NODE_MAJOR) {
    fail(
      `Node.js ${process.versions.node} слишком старый (требуется >= ${MIN_NODE_MAJOR}).`,
      "Проверь `.nvmrc` и выполни `nvm use`.",
    );
  }

  if (!existsSync(path.join(ROOT, "node_modules"))) {
    fail("node_modules отсутствует — зависимости не установлены.", "Выполни `pnpm install`.");
  }

  const missing = REQUIRED_BINARIES.filter(
    (binary) => !existsSync(path.join(ROOT, "node_modules", ".bin", binary)),
  );
  if (missing.length > 0) {
    fail(
      `Не найдены локальные бинарники: ${missing.join(", ")}.`,
      "Выполни `pnpm install` (или `pnpm install --force`, если установка была прервана).",
    );
  }
}

function runStep(script) {
  const startedAt = process.hrtime.bigint();
  const result = spawnSync("pnpm", ["run", script], {
    cwd: ROOT,
    stdio: "inherit",
    env: process.env,
  });
  const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;

  if (result.error) {
    fail(`Шаг \`${script}\` не запустился: ${result.error.message}`);
  }
  if (result.signal) {
    fail(`Шаг \`${script}\` прерван сигналом ${result.signal}.`);
  }
  return { script, seconds, code: result.status ?? 1 };
}

const steps = [
  "lint",
  "typecheck",
  "format:check",
  "knip",
  "test",
  ...(skipAudit ? [] : ["audit:prod"]),
];

assertEnvironment();

console.log(`\nПроверка Lakomio — шаги: ${steps.join(" → ")}${skipAudit ? " (аудит пропущен)" : ""}\n`);

const results = [];
for (const script of steps) {
  const result = runStep(script);
  results.push(result);
  if (result.code !== 0) {
    console.error(`\n✗ \`pnpm run ${script}\` завершился с кодом ${result.code} (${result.seconds.toFixed(1)}s).`);
    if (script === "audit:prod") {
      console.error("  Если нет сети, используй `pnpm verify:offline`.");
    }
    console.error(`  Остановлено на шаге «${script}» — следующие шаги не запускались.\n`);
    process.exit(result.code);
  }
}

console.log("\nИтог:");
for (const { script, seconds } of results) {
  console.log(`  ✓ ${script.padEnd(13)} ${seconds.toFixed(1)}s`);
}
console.log("\nВсё зелёное.\n");
