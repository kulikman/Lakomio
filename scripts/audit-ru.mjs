import { spawnSync } from "node:child_process";
import { approvedOrigin } from "../src/lib/ru-origin.ts";

const origin = process.env.LAKOMIO_RU_NPM_ORIGIN;
let registry;
try {
  registry = approvedOrigin(origin, origin);
} catch {
  console.error("Укажите подтверждённый адрес реестра в РФ через LAKOMIO_RU_NPM_ORIGIN");
  process.exit(2);
}
const result = spawnSync(
  "pnpm",
  ["audit", "--prod", "--audit-level=high", "--registry", registry],
  {
    env: { ...process.env, npm_config_registry: registry },
    stdio: "inherit",
  }
);
process.exitCode = result.status ?? 1;
