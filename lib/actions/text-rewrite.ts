"use server";

import { requireUser } from "../auth-server";
import { rewriteTextSchema, type RewriteTextInput } from "../schemas";
import { rewriteText } from "../services/ai/rewrite";
import type { ActionResult } from "../utils/action-result";
import { runAction } from "./run-action";

/**
 * Rewrites a note, question or description in better Italian without changing
 * its content. Dashboard only; nothing is stored: the form saves the result.
 */
export async function rewriteTextAction(
  input: RewriteTextInput,
): Promise<ActionResult<{ text: string }>> {
  return runAction("rewriteTextAction", async () => {
    await requireUser();
    const { text } = rewriteTextSchema.parse(input);

    return { text: await rewriteText(text) };
  });
}
