/**
 * Codebase ZIP archive cleanup helper.
 *
 * Multiple questions can point to the same R2 object (for example after copying
 * an exercise), so an archive is removed from R2 only once no Question row
 * references it anymore. Storage failures are logged and never block a write.
 */

import { db } from "@/lib/db";
import { countRows } from "@/lib/db-query";
import { storageLogger } from "./logger";
import { deleteCodebaseArchiveFromR2 } from "./r2-storage";

export async function deleteUnreferencedCodebaseArchives(
  archiveUrls: readonly (string | null | undefined)[],
): Promise<void> {
  const uniqueUrls = [
    ...new Set(archiveUrls.filter((url): url is string => Boolean(url))),
  ];
  if (uniqueUrls.length === 0) return;

  for (const archiveUrl of uniqueUrls) {
    try {
      const refCount = await countRows(
        db.orm.public.Question.where({ archiveUrl }),
      );
      if (refCount === 0) {
        await deleteCodebaseArchiveFromR2(archiveUrl);
      }
    } catch (error) {
      storageLogger.error("Failed to delete unreferenced codebase archive", {
        error,
        archiveUrl,
      });
    }
  }
}
