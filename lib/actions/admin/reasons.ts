"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { baseSchemas } from "@/lib/schemas/base";
import { reasonFormSchema, type ReasonFormData } from "@/lib/schemas/reason";
import type { ActionResult } from "@/lib/utils/action-result";
import { invalidateReasonCache } from "@/lib/utils/cache-utils";
import { runAction, UserError } from "../run-action";

// Reason actions: administrators only (requireAdmin right after the session
// check, before parsing input). The reasons are an admin list that stops and
// rejections cite; the flow never changes them.

const DUPLICATE_LABEL_MESSAGE = "Esiste già un motivo con questo nome";

async function loadReason(id: string) {
  const reason = await prisma.reason.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!reason) {
    throw new UserError("Motivo non trovato");
  }
}

export async function createReasonAction(
  values: ReasonFormData,
): Promise<ActionResult<{ reasonId: string }>> {
  return runAction("createReasonAction", async () => {
    await requireAdmin();
    const payload = reasonFormSchema.parse(values);

    const duplicate = await prisma.reason.findFirst({
      where: { label: payload.label },
      select: { id: true },
    });
    if (duplicate) {
      throw new UserError(DUPLICATE_LABEL_MESSAGE);
    }

    const reason = await prisma.reason.create({ data: payload });

    invalidateReasonCache(reason.id);
    return { reasonId: reason.id };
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
    await loadReason(reasonId);

    const duplicate = await prisma.reason.findFirst({
      where: { label: payload.label, id: { not: reasonId } },
      select: { id: true },
    });
    if (duplicate) {
      throw new UserError(DUPLICATE_LABEL_MESSAGE);
    }

    await prisma.reason.update({
      where: { id: reasonId },
      data: payload,
    });

    invalidateReasonCache(reasonId);
  });
}

export async function deleteReasonAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("deleteReasonAction", async () => {
    await requireAdmin();
    const reasonId = baseSchemas.id.parse(id);
    await loadReason(reasonId);

    await prisma.reason.delete({ where: { id: reasonId } });

    invalidateReasonCache(reasonId, { deleted: true });

    redirect("/admin/reasons" as never);
  });
}
