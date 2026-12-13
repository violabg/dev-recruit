BEGIN;

DROP TABLE "oauth_access_tokens", "oauth_refresh_tokens", "oauth_consents",
           "oauth_client_resources", "oauth_resources", "oauth_clients",
           "oauth_client_assertions", "jwks";

DROP TABLE "mcp_audit_logs", "rate_limit_buckets", "app_settings";
ALTER TABLE "users" DROP COLUMN "mcpDisabled";

COMMIT;
