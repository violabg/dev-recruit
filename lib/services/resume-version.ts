import { createHash } from "node:crypto";

// R2 assigns a new object key to each upload. Keep the key out of metadata.
export function resumePromptVersion(key: string) {
  return "cv-v1:" + createHash("sha256").update(key).digest("hex");
}

export function currentResumeFilter(key: string | null) {
  return {
    OR: [
      { promptVersion: null },
      ...(key ? [{ promptVersion: resumePromptVersion(key) }] : []),
    ],
  };
}
