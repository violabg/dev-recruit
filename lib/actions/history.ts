"use server";

import { requireUser } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { routes } from "@/lib/routes";
import { baseSchemas } from "@/lib/schemas/base";
import { toActor } from "@/lib/services/actor";
import { markCorrectionSeen } from "@/lib/services/history";
import type { ActionResult } from "@/lib/utils/action-result";
import { revalidatePath } from "next/cache";
import { runAction } from "./run-action";

/** "Visto": the position's responsible dismisses the notice of an admin correction */
export async function markCorrectionSeenAction(
  correctionId: string,
): Promise<ActionResult> {
  return runAction("markCorrectionSeenAction", async () => {
    const user = await requireUser();
    const id = baseSchemas.id.parse(correctionId);
    await markCorrectionSeen(prisma, toActor(user), id);
    revalidatePath(routes.home());
  });
}
