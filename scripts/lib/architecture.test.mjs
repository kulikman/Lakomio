import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();
const probePath = "src/domain/catalog/audit-probe.ts";
// Load the real project config and plugins during suite collection, before Vitest times each case.
await eslint.calculateConfigForFile(probePath);

async function lint(code, filePath = probePath) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId);
}

describe("domain dependency boundaries", () => {
  it.each([
    'export { ProductCard } from "@/features/catalog";',
    'export { logger } from "../../lib/logger";',
    'export { useState } from "react";',
    'export { readFile } from "node:fs";',
  ])("rejects %s", async (code) => {
    expect(await lint(code)).toContain("boundaries/dependencies");
  });

  it.each([
    'export type { WorkStatus } from "@/types/database";',
    'export type { Money } from "./money";',
  ])("allows %s", async (code) => {
    expect(await lint(code)).toEqual([]);
  });

  it("allows Vitest in domain tests", async () => {
    expect(
      await lint('export { describe } from "vitest";', "src/domain/audit-probe.test.ts")
    ).toEqual([]);
  });
});
