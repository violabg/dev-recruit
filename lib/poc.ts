/**
 * POC mode
 *
 * With the flag on, the header selector chooses who the app acts as. The
 * login is still required in both modes: the flag adds the selector, it never
 * bypasses the session.
 */

/** Cookie that stores the user chosen in the header under the POC flag. */
export const POC_USER_COOKIE = "dr-poc-user";

export function isPocMode(): boolean {
  return process.env.POC_MODE === "true";
}
