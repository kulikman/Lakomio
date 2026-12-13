import { describe, expect, it } from "vitest";

import { decideVerification, shouldRepairRole } from "./transitions";

describe("decideVerification", () => {
  it("подтверждает заявку в статусе pending", () => {
    expect(decideVerification("pending", "verify")).toBe("verified");
  });

  it("отклоняет заявку в статусе pending", () => {
    expect(decideVerification("pending", "reject")).toBe("rejected");
  });

  it("не подтверждает уже подтверждённого", () => {
    expect(decideVerification("verified", "verify")).toBeNull();
  });

  it("не отклоняет уже отклонённого", () => {
    expect(decideVerification("rejected", "reject")).toBeNull();
  });

  it("не подтверждает приостановленного", () => {
    expect(decideVerification("suspended", "verify")).toBeNull();
  });
});

describe("shouldRepairRole", () => {
  it("разрешает довидать роль подтверждённому кондитеру", () => {
    expect(shouldRepairRole("verified", "verify")).toBe(true);
  });

  it("не применяется к другим статусам и решениям", () => {
    expect(shouldRepairRole("pending", "verify")).toBe(false);
    expect(shouldRepairRole("verified", "reject")).toBe(false);
    expect(shouldRepairRole("rejected", "verify")).toBe(false);
  });
});
