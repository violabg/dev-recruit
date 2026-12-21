import {
  BANNED_USER_MESSAGE,
  oauthErrorMessage,
  SSO_ACCESS_DENIED_MESSAGE,
  SSO_ACCOUNT_NOT_LINKED_MESSAGE,
  SSO_DIRECTORY_UNAVAILABLE_MESSAGE,
  SSO_EMAIL_NOT_FOUND_MESSAGE,
  SSO_GENERIC_ERROR_MESSAGE,
  SSO_GUEST_NOT_ALLOWED_MESSAGE,
  SSO_SESSION_EXPIRED_MESSAGE,
  SSO_SIGNUP_DISABLED_MESSAGE,
} from "@/lib/utils/auth-errors";
import { describe, expect, it } from "vitest";

describe("oauthErrorMessage", () => {
  it("maps every known SSO error code case-insensitively", () => {
    expect(oauthErrorMessage("BANNED_USER")).toBe(BANNED_USER_MESSAGE);
    expect(oauthErrorMessage(" banned_user ")).toBe(BANNED_USER_MESSAGE);
    expect(oauthErrorMessage("access_denied")).toBe(SSO_ACCESS_DENIED_MESSAGE);
    expect(oauthErrorMessage("signup_disabled")).toBe(
      SSO_SIGNUP_DISABLED_MESSAGE,
    );
    expect(oauthErrorMessage("account_not_linked")).toBe(
      SSO_ACCOUNT_NOT_LINKED_MESSAGE,
    );
    expect(oauthErrorMessage("guest_not_allowed")).toBe(
      SSO_GUEST_NOT_ALLOWED_MESSAGE,
    );
    expect(oauthErrorMessage("unauthorized_tenant_user")).toBe(
      SSO_GUEST_NOT_ALLOWED_MESSAGE,
    );
    expect(oauthErrorMessage("email_not_found")).toBe(
      SSO_EMAIL_NOT_FOUND_MESSAGE,
    );
    expect(oauthErrorMessage("state_mismatch")).toBe(SSO_SESSION_EXPIRED_MESSAGE);
    expect(oauthErrorMessage("state_not_found")).toBe(
      SSO_SESSION_EXPIRED_MESSAGE,
    );
    expect(oauthErrorMessage("invalid_code")).toBe(SSO_SESSION_EXPIRED_MESSAGE);
    expect(oauthErrorMessage("directory_unavailable")).toBe(
      SSO_DIRECTORY_UNAVAILABLE_MESSAGE,
    );
    expect(oauthErrorMessage("validation_failed")).toBe(
      SSO_DIRECTORY_UNAVAILABLE_MESSAGE,
    );
  });

  it("falls back to the generic message for unknown or missing codes", () => {
    expect(oauthErrorMessage("something_else")).toBe(SSO_GENERIC_ERROR_MESSAGE);
    expect(oauthErrorMessage(null)).toBe(SSO_GENERIC_ERROR_MESSAGE);
    expect(oauthErrorMessage(undefined)).toBe(SSO_GENERIC_ERROR_MESSAGE);
    expect(oauthErrorMessage("")).toBe(SSO_GENERIC_ERROR_MESSAGE);
  });
});
