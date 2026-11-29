"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { baseSchemas } from "@/lib/schemas/base";
import {
  pathTemplateFormSchema,
  type PathTemplateFormData,
} from "@/lib/schemas/path-template";
import { savePathTemplate } from "@/lib/services/path-templates";
import type { ActionResult } from "@/lib/utils/action-result";
import { invalidatePathTemplateCache } from "@/lib/utils/cache-utils";
import { runAction, UserError } from "../run-action";

// Path template actions: administrators only (requireAdmin right after the
// session check, before parsing input). A template is copied into a position;
// editing or deleting it never touches a position's phases.

export async function createPathTemplateAction(
  values: PathTemplateFormData,
): Promise<ActionResult<{ templateId: string }>> {
  return runAction("createPathTemplateAction", async () => {
    await requireAdmin();
    const payload = pathTemplateFormSchema.parse(values);

    const { templateId } = await prisma.$transaction((tx) =>
      savePathTemplate(tx, null, payload),
    );

    invalidatePathTemplateCache(templateId);
    return { templateId };
  });
}

export async function updatePathTemplateAction(
  id: string,
  values: PathTemplateFormData,
): Promise<ActionResult> {
  return runAction("updatePathTemplateAction", async () => {
    await requireAdmin();
    const templateId = baseSchemas.id.parse(id);
    const payload = pathTemplateFormSchema.parse(values);

    await prisma.$transaction((tx) =>
      savePathTemplate(tx, templateId, payload),
    );

    invalidatePathTemplateCache(templateId);
  });
}

export async function deletePathTemplateAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("deletePathTemplateAction", async () => {
    await requireAdmin();
    const templateId = baseSchemas.id.parse(id);

    const existing = await prisma.pathTemplate.findUnique({
      where: { id: templateId },
      select: { id: true },
    });
    if (!existing) {
      throw new UserError("Modello non trovato");
    }

    // The phases go with it: the relation cascades
    await prisma.pathTemplate.delete({ where: { id: templateId } });

    invalidatePathTemplateCache(templateId, { deleted: true });

    redirect("/admin/path-templates" as never);
  });
}
