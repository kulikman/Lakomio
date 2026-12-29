import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

// Only shell orchestration. Both pnpm and node are replaced with recording stubs.
function build(failAt = "") {
  const dir = mkdtempSync(join(tmpdir(), "lakomio-build-"));
  try {
    mkdirSync(join(dir, "scripts"));
    copyFileSync(new URL("../ci-ru.sh", import.meta.url), join(dir, "scripts/ci-ru.sh"));
    for (const cmd of ["pnpm", "node"])
      writeFileSync(
        join(dir, cmd),
        '#!/bin/sh\necho "$*"\nif [ "$1" = "$FAIL_AT" ]; then exit 13; fi\n',
        { mode: 0o700 }
      );
    return spawnSync("/bin/bash", ["scripts/ci-ru.sh", "build"], {
      cwd: dir,
      encoding: "utf8",
      env: { PATH: dir + ":/usr/bin:/bin", LAKOMIO_CI_LOCATION: "beget-ru", FAIL_AT: failAt },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const suites = ["site", "buyer", "workshop", "admin"].map(
  (name) => "scripts/smoke-" + name + ".mjs"
);
it("запускает все четыре браузерных набора последовательно", () => {
  const result = build();
  expect(result.status).toBe(0);
  expect(result.stdout.trim().split("\n")).toEqual([
    "install --offline --frozen-lockfile",
    "build",
    "test:smoke",
    ...suites,
  ]);
});
it.each(suites)("останавливается при сбое %s", (name) => {
  const result = build(name);
  expect(result.status).toBe(13);
  expect(result.stdout.trim().split("\n").at(-1)).toBe(name);
});
