/** State of the two-step phone login form, shared by the actions and the page. */
export interface LoginState {
  step: "phone" | "code";
  error: string | null;
}

export const INITIAL_LOGIN_STATE: LoginState = { step: "phone", error: null };
