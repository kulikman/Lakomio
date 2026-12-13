/** State of the seller application form, shared by the action and the form. */
export interface SellerApplicationState {
  error: string | null;
  submitted: boolean;
}

export const INITIAL_APPLICATION_STATE: SellerApplicationState = {
  error: null,
  submitted: false,
};
