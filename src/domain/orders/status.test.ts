import { describe, expect, it } from "vitest";

import type { WorkStatus } from "@/types/database";

import { nextSteps, stageLabels } from "./status";

const allStages: WorkStatus[] = [
  "request_submitted",
  "clarification",
  "quoted",
  "confirmed",
  "in_production",
  "ready",
  "completed",
  "declined",
  "cancelled",
];

describe("order status domain dictionary", () => {
  it("даёт подпись каждой стадии", () => {
    expect(Object.keys(stageLabels).sort()).toEqual([...allStages].sort());
    for (const stage of allStages) expect(stageLabels[stage]).toBeTruthy();
  });

  it("содержит только допустимые переходы и закрывает конечные стадии", () => {
    for (const stage of allStages) {
      for (const target of nextSteps[stage]) expect(allStages).toContain(target);
    }
    expect(nextSteps.completed).toEqual([]);
    expect(nextSteps.declined).toEqual([]);
    expect(nextSteps.cancelled).toEqual([]);
    expect(nextSteps.quoted).toContain("clarification");
  });
});
