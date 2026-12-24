import { createHash } from "node:crypto";
import { or, type CodecField } from "@prisma/orm-postgres/orm-client";
import type { Contract } from "@/lib/prisma/contract";

// R2 assigns a new object key to each upload. Keep the key out of metadata.
export function resumePromptVersion(key: string) {
  return "cv-v1:" + createHash("sha256").update(key).digest("hex");
}

/** The evaluations of the current CV: made from it, or with no CV recorded */
export function currentResumeFilter(key: string | null) {
  return (evaluation: {
    promptVersion: CodecField<Contract, "pg/text@1", true>;
  }) =>
    or(
      evaluation.promptVersion.isNull(),
      ...(key ? [evaluation.promptVersion.eq(resumePromptVersion(key))] : []),
    );
}
