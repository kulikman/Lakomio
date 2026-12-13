"use server";

import { redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { writeAuditLog } from "@/lib/audit";
import { limit } from "@/lib/rate-limit";
import { getRequestIp } from "@/lib/request-ip";
import { missingConsents } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";
import { createClient } from "@/lib/supabase/server";
import { otpSchema, phoneSchema } from "@/lib/validations";

import type { LoginState } from "./lib/login-state";
import { checkOtpRequest, checkOtpVerify } from "./lib/otp-policy";

const INVALID_PHONE = "Введите номер в международном формате.";
const INVALID_CODE = "Введите шестизначный код.";
const TOO_MANY_ATTEMPTS = "Слишком много попыток, попробуйте позже.";
const SEND_FAILED = "Не удалось отправить код. Проверьте номер и попробуйте снова.";
const CODE_REJECTED = "Код не подошёл или истёк.";

function readPhone(formData: FormData): string | null {
  const raw = formData.get("phone");
  if (typeof raw !== "string") return null;
  const parsed = phoneSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Sends a one-time code. Normalisation and validation happen here, not in the
 * browser, so a crafted request cannot bypass the format or the rate limits.
 */
export async function requestOtp(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const phone = readPhone(formData);
  if (!phone) return { step: "phone", error: INVALID_PHONE };

  const ip = await getRequestIp();
  const decision = await checkOtpRequest({ phone, ip }, limit);
  if (!decision.allowed) return { step: "phone", error: TOO_MANY_ATTEMPTS };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) return { step: "phone", error: SEND_FAILED };

  await writeAuditLog({ userId: null, action: "auth.otp_requested", metadata: { ip } });

  return { step: "code", error: null };
}

/** Verifies the code and, on success, redirects into the catalog. */
export async function verifyOtp(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const phone = readPhone(formData);
  if (!phone) return { step: "code", error: INVALID_PHONE };

  const rawCode = formData.get("code");
  const parsedCode = otpSchema.safeParse(typeof rawCode === "string" ? rawCode : "");
  if (!parsedCode.success) return { step: "code", error: INVALID_CODE };

  const ip = await getRequestIp();
  const decision = await checkOtpVerify({ phone, ip }, limit);
  if (!decision.allowed) return { step: "code", error: TOO_MANY_ATTEMPTS };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ phone, token: parsedCode.data, type: "sms" });
  if (error) return { step: "code", error: CODE_REJECTED };

  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;

  await writeAuditLog({ userId, action: "auth.login" });

  if (!userId) return { step: "code", error: CODE_REJECTED };

  // Consent is captured before the buyer reaches the catalog: the phone number
  // is already personal data, so it must be accepted consciously, once.
  if (missingConsents(await getAcceptedConsents(userId)).length > 0) redirect("/consent");

  redirect(routes.catalog.href);
}

/**
 * Single entry point for the login form.
 *
 * The step lives in server state only: two parallel `useActionState` hooks
 * cannot reliably return the form to the phone step, and keeping the machine in
 * one action makes "change number" a plain form submission.
 */
export async function loginAction(prev: LoginState, formData: FormData): Promise<LoginState> {
  const intent = formData.get("intent");

  if (intent === "verify") return verifyOtp(prev, formData);
  if (intent === "restart") return { step: "phone", error: null };
  return requestOtp(prev, formData);
}
