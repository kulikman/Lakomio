export interface ProfileFormState {
  error: string | null;
  saved: boolean;
}

export const INITIAL_PROFILE_STATE: ProfileFormState = {
  error: null,
  saved: false,
};
