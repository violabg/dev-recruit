"use server";

import { routes } from "@/lib/routes";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-server";
import { baseSchemas } from "@/lib/schemas/base";
import { reasonFormSchema, type ReasonFormData } from "@/lib/schemas/reason";
import {
  createReason,
  deleteReason,
  updateReason,
} from "@/lib/services/reasons";
import type { ActionResult } from "@/lib/utils/action-result";
import { invalidateReasonCache } from "@/lib/utils/cache-utils";
import { runAction } from "../run-action";

// Reason actions: administrators only (requireAdmin right after the session
// check, before parsing input). The reasons are an admin list that stops and
// rejections cite; the flow never changes them.

export async function createReasonAction(
  values: ReasonFormData,
): Promise<ActionResult<{ reasonId: string }>> {
  return runAction("createReasonAction", async () => {
    await requireAdmin();
    const payload = reasonFormSchema.parse(values);

    const { reasonId } = await createReason(payload);

    invalidateReasonCache(reasonId);
    return { reasonId };
  });
}

export async function updateReasonAction(
  id: string,
  values: ReasonFormData,
): Promise<ActionResult> {
  return runAction("updateReasonAction", async () => {
    await requireAdmin();
    const reasonId = baseSchemas.id.parse(id);
    const payload = reasonFormSchema.parse(values);

    await updateReason(reasonId, payload);

    invalidateReasonCache(reasonId);
  });
}

export async function deleteReasonAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("deleteReasonAction", async () => {
    await requireAdmin();
    const reasonId = baseSchemas.id.parse(id);

    await deleteReason(reasonId);

    invalidateReasonCache(reasonId, { deleted: true });

    redirect(routes.admin.reasons());
  });
}
