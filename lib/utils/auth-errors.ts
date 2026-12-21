// Microsoft SSO error messages, safe for client and server (no server imports).

export const BANNED_USER_MESSAGE =
  "Il tuo account è bloccato. Rivolgiti a un amministratore.";

export const SSO_ACCESS_DENIED_MESSAGE =
  "Accesso annullato. Riprova ad accedere con il tuo account Spindox.";

export const SSO_SIGNUP_DISABLED_MESSAGE =
  "Il tuo account non è abilitato all'accesso. Rivolgiti a un amministratore.";

export const SSO_ACCOUNT_NOT_LINKED_MESSAGE =
  "Esiste già un account con questa email non collegato a Microsoft. Rivolgiti a un amministratore.";

export const SSO_GUEST_NOT_ALLOWED_MESSAGE =
  "L'accesso è riservato ai dipendenti Spindox abilitati.";

export const SSO_EMAIL_NOT_FOUND_MESSAGE =
  "Impossibile leggere l'email dal tuo account Microsoft. Rivolgiti a un amministratore.";

export const SSO_SESSION_EXPIRED_MESSAGE =
  "Sessione di accesso scaduta. Riprova.";

export const SSO_DIRECTORY_UNAVAILABLE_MESSAGE =
  "Impossibile verificare l'account aziendale in questo momento. Riprova tra poco.";

export const SSO_GENERIC_ERROR_MESSAGE =
  "Impossibile completare l'accesso con Microsoft. Riprova.";

/** Maps an OAuth / better-auth error code to the Italian message shown to the user. */
export function oauthErrorMessage(
  errorCode: string | null | undefined,
): string {
  switch (errorCode?.trim().toLowerCase()) {
    case "banned_user":
      return BANNED_USER_MESSAGE;
    case "access_denied":
      return SSO_ACCESS_DENIED_MESSAGE;
    case "signup_disabled":
      return SSO_SIGNUP_DISABLED_MESSAGE;
    case "account_not_linked":
      return SSO_ACCOUNT_NOT_LINKED_MESSAGE;
    case "guest_not_allowed":
    case "unauthorized_tenant_user":
      return SSO_GUEST_NOT_ALLOWED_MESSAGE;
    case "email_not_found":
      return SSO_EMAIL_NOT_FOUND_MESSAGE;
    case "state_mismatch":
    case "state_not_found":
    case "invalid_code":
      return SSO_SESSION_EXPIRED_MESSAGE;
    case "directory_unavailable":
    case "validation_failed":
      return SSO_DIRECTORY_UNAVAILABLE_MESSAGE;
    default:
      return SSO_GENERIC_ERROR_MESSAGE;
  }
}
