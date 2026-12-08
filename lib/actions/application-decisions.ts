"use server";

import { requireUser } from "@/lib/auth-server";
import {
  recordApplicationDecisionSchema,
  type ApplicationStage,
  type RecordApplicationDecisionInput,
} from "@/lib/schemas";
import { toActor } from "@/lib/services/actor";
import { recordFinalDecision } from "@/lib/services/application-decisions";
import type { ActionResult } from "@/lib/utils/action-result";
import {
  invalidateApplicationProgress,
} from "@/lib/utils/cache-utils";
import { runAction } from "./run-action";

/**
 * Records the final decision: outcome, reason and economic terms of the
 * engagement type. No redirect: the client refreshes.
 */
export async function recordApplicationDecisionAction(
  input: RecordApplicationDecisionInput,
): Promise<ActionResult<{ stage: ApplicationStage }>> {
  return runAction("recordApplicationDecisionAction", async () => {
    const user = await requireUser();
    const payload = recordApplicationDecisionSchema.parse(input);

    const result = await recordFinalDecision(toActor(user), payload);

    invalidateApplicationProgress(result);

    return { stage: result.stage };
  });
}
