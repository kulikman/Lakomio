import { describe, expect, it } from "vitest";

import { checkOtpRequest, checkOtpVerify, type Limiter } from "./otp-policy";

interface Call {
  key: string;
  limit: number;
  windowMs: number;
}

function fakeLimiter(answers: Record<string, { success: boolean; reset: number }> = {}): {
  limiter: Limiter;
  calls: Call[];
} {
  const calls: Call[] = [];
  const limiter: Limiter = async (key, options) => {
    calls.push({ key, limit: options.limit, windowMs: options.windowMs });
    return answers[key] ?? { success: true, reset: 0 };
  };
  return { limiter, calls };
}

describe("checkOtpRequest", () => {
  it("проверяет IP и телефон с нужными лимитами", async () => {
    const { limiter, calls } = fakeLimiter();

    const decision = await checkOtpRequest({ phone: "+79990000000", ip: "10.0.0.1" }, limiter, 0);

    expect(decision).toEqual({ allowed: true });
    expect(calls).toEqual([
      { key: "otp:request:ip:10.0.0.1", limit: 3, windowMs: 600_000 },
      { key: "otp:request:phone:+79990000000", limit: 3, windowMs: 3_600_000 },
    ]);
  });

  it("отказывает по IP и не тратит квоту телефона", async () => {
    const { limiter, calls } = fakeLimiter({
      "otp:request:ip:10.0.0.1": { success: false, reset: 30_000 },
    });

    const decision = await checkOtpRequest(
      { phone: "+79990000000", ip: "10.0.0.1" },
      limiter,
      10_000
    );

    expect(decision).toEqual({ allowed: false, reason: "ip", retryAfterSeconds: 20 });
    expect(calls.map((call) => call.key)).toEqual(["otp:request:ip:10.0.0.1"]);
  });

  it("отказывает по телефону, даже если IP чистый", async () => {
    const { limiter } = fakeLimiter({
      "otp:request:phone:+79990000000": { success: false, reset: 3_600_000 },
    });

    const decision = await checkOtpRequest({ phone: "+79990000000", ip: "10.0.0.1" }, limiter, 0);

    expect(decision).toEqual({ allowed: false, reason: "phone", retryAfterSeconds: 3_600 });
  });

  it("не отдаёт отрицательное ожидание", async () => {
    const { limiter } = fakeLimiter({
      "otp:request:ip:10.0.0.1": { success: false, reset: 5_000 },
    });

    const decision = await checkOtpRequest(
      { phone: "+79990000000", ip: "10.0.0.1" },
      limiter,
      9_000
    );

    expect(decision).toMatchObject({ allowed: false, retryAfterSeconds: 0 });
  });
});

describe("checkOtpVerify", () => {
  it("проверяет только телефон с лимитом на 5 попыток", async () => {
    const { limiter, calls } = fakeLimiter();

    const decision = await checkOtpVerify({ phone: "+79990000000", ip: "10.0.0.1" }, limiter, 0);

    expect(decision).toEqual({ allowed: true });
    expect(calls).toEqual([{ key: "otp:verify:phone:+79990000000", limit: 5, windowMs: 600_000 }]);
  });

  it("отказывает после исчерпания попыток", async () => {
    const { limiter } = fakeLimiter({
      "otp:verify:phone:+79990000000": { success: false, reset: 600_000 },
    });

    const decision = await checkOtpVerify({ phone: "+79990000000", ip: "10.0.0.1" }, limiter, 0);

    expect(decision).toEqual({ allowed: false, reason: "verify", retryAfterSeconds: 600 });
  });
});
