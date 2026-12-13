/**
 * Rate-limit policy for phone authentication.
 *
 * Pure logic: no Next.js, no Supabase, no Redis. The caller (a server action)
 * passes the real limiter in, so this module is fully testable and the budget
 * rules live in exactly one place.
 */

export type Limiter = (
  key: string,
  options: { limit: number; windowMs: number }
) => Promise<{ success: boolean; reset: number }>;

export interface OtpAttempt {
  /** Normalised E.164 phone number. */
  phone: string;
  ip: string;
}

export type OtpDecision =
  | { allowed: true }
  | { allowed: false; reason: "ip" | "phone" | "verify"; retryAfterSeconds: number };

const MINUTE = 60_000;

/** A script must not be able to burn the SMS budget from one address. */
const IP_REQUEST_LIMIT = { limit: 3, windowMs: 10 * MINUTE };
/** And not from one phone number either. */
const PHONE_REQUEST_LIMIT = { limit: 3, windowMs: 60 * MINUTE };
/** Verification is cheaper but still guessable, so it is capped per phone. */
const PHONE_VERIFY_LIMIT = { limit: 5, windowMs: 10 * MINUTE };

function retryAfterSeconds(reset: number, now: number): number {
  return Math.max(0, Math.ceil((reset - now) / 1000));
}

/**
 * Checks the budget for sending a code. IP is checked first: it is the cheaper
 * check and does not depend on the phone number's shape, so an IP that is over
 * budget never consumes the phone's allowance.
 */
export async function checkOtpRequest(
  attempt: OtpAttempt,
  limiter: Limiter,
  now: number = Date.now()
): Promise<OtpDecision> {
  const byIp = await limiter(`otp:request:ip:${attempt.ip}`, IP_REQUEST_LIMIT);
  if (!byIp.success) {
    return { allowed: false, reason: "ip", retryAfterSeconds: retryAfterSeconds(byIp.reset, now) };
  }

  const byPhone = await limiter(`otp:request:phone:${attempt.phone}`, PHONE_REQUEST_LIMIT);
  if (!byPhone.success) {
    return {
      allowed: false,
      reason: "phone",
      retryAfterSeconds: retryAfterSeconds(byPhone.reset, now),
    };
  }

  return { allowed: true };
}

/** Cheks the budget for submitting a code. */
export async function checkOtpVerify(
  attempt: OtpAttempt,
  limiter: Limiter,
  now: number = Date.now()
): Promise<OtpDecision> {
  const byPhone = await limiter(`otp:verify:phone:${attempt.phone}`, PHONE_VERIFY_LIMIT);
  if (!byPhone.success) {
    return {
      allowed: false,
      reason: "verify",
      retryAfterSeconds: retryAfterSeconds(byPhone.reset, now),
    };
  }

  return { allowed: true };
}
