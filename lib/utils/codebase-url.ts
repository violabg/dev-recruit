/**
 * Pure validation and formatting helpers for Codebase questions (Git URLs & ZIP archives).
 */

const GIT_SSH_URL_PATTERN =
  /^git@[a-zA-Z0-9._-]+:[a-zA-Z0-9._/-]+(?:\.git)?$/;

/** True when `value` is a safe `http://` or `https://` URL with a hostname. */
export function isSafeHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * True when `value` is an allowed Git repository URL:
 * - `https://...` or `http://...`
 * - standard SSH form `git@host:org/repo(.git)`
 * Rejects dangerous schemes (`javascript:`, `data:`, `file:`, etc.).
 */
export function isValidRepositoryUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return isSafeHttpUrl(trimmed) || GIT_SSH_URL_PATTERN.test(trimmed);
}

/** Human-readable size for an uploaded ZIP archive (e.g. "2.4 MB", "420 KB"). */
export function formatArchiveSize(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
