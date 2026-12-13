/**
 * Public API of the auth feature.
 *
 * Server actions are re-exported so pages import them from `@/features/auth`
 * instead of reaching into `lib/`.
 */
export { loginAction, requestOtp, verifyOtp } from "./actions";
export { INITIAL_LOGIN_STATE } from "./lib/login-state";
export type { LoginState } from "./lib/login-state";
export { checkOtpRequest, checkOtpVerify } from "./lib/otp-policy";
export type { Limiter, OtpAttempt, OtpDecision } from "./lib/otp-policy";
