/**
 * Path templates
 *
 * A path template is a template only: it is copied into a position when the
 * position is created, and editing or deleting it never touches a position's
 * phases. Domain only: no Next.js import.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type { PathTemplateFormData } from "@/lib/schemas/path-template";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

/**
 * Creates or updates a path template and replaces its phases with the given
 * ones, in the order they arrive. The name is unique across templates.
 */
export async function savePathTemplate(
  tx: Prisma.TransactionClient,
  id: string | null,
  data: PathTemplateFormData
): Promise<{ templateId: string }> {
  const duplicate = await tx.pathTemplate.findFirst({
    where: { name: data.name, ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });

  if (duplicate) {
    throw new UserError("Esiste già un modello con questo nome");
  }

  let templateId: string;

  if (id) {
    const existing = await findOrThrow(
      tx.pathTemplate.findUnique({
        where: { id },
        select: { id: true },
      }),
      "Modello non trovato",
    );

    const updated = await tx.pathTemplate.update({
      where: { id },
      data: { name: data.name, description: data.description ?? null },
    });
    templateId = updated.id;
  } else {
    const created = await tx.pathTemplate.create({
      data: { name: data.name, description: data.description ?? null },
    });
    templateId = created.id;
  }

  await tx.pathTemplatePhase.deleteMany({ where: { templateId } });
  await tx.pathTemplatePhase.createMany({
    data: data.phases.map((phase, order) => ({
      templateId,
      name: phase.name,
      type: phase.type,
      order,
    })),
  });

  return { templateId };
}

/** Deletes a template with its phases (the relation cascades). */
export async function deletePathTemplate(id: string) {
  await findOrThrow(
    prisma.pathTemplate.findUnique({ where: { id }, select: { id: true } }),
    "Modello non trovato",
  );
  await prisma.pathTemplate.delete({ where: { id } });
}
