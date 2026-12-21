DELETE FROM "sessions"
WHERE "userId" NOT IN (
  SELECT "userId" FROM "accounts" WHERE "providerId" = 'microsoft'
);
