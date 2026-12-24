/**
 * Path templates
 *
 * A path template is a template only: it is copied into a position when the
 * position is created, and editing or deleting it never touches a position's
 * phases. Domain only: no Next.js import.
 */

import { db, type DbTransaction } from "@/lib/db";
import type { PathTemplateFormData } from "@/lib/schemas/path-template";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

/**
 * Creates or updates a path template and replaces its phases with the given
 * ones, in the order they arrive. The name is unique across templates.
 */
export async function savePathTemplate(
  tx: DbTransaction,
  id: string | null,
  data: PathTemplateFormData
): Promise<{ templateId: string }> {
  const duplicate = await tx.orm.public.PathTemplate.where({ name: data.name })
    .with((q) => id && q.where((p) => p.id.neq(id)))
    .select("id")
    .first();

  if (duplicate) {
    throw new UserError("Esiste già un modello con questo nome");
  }

  let templateId: string;

  if (id) {
    const updated = await findOrThrow(
      tx.orm.public.PathTemplate.where({ id })
        .select("id")
        .updateFirst({
          name: data.name,
          description: data.description ?? null,
        }),
      "Modello non trovato",
    );
    templateId = updated.id;
  } else {
    const created = await tx.orm.public.PathTemplate.create({
      name: data.name,
      description: data.description ?? null,
    });
    templateId = created.id;
  }

  await tx.orm.public.PathTemplatePhase.where({ templateId }).deleteAndCount();
  await tx.orm.public.PathTemplatePhase.createAndCount(
    data.phases.map((phase, order) => ({
      templateId,
      name: phase.name,
      type: phase.type,
      order,
    })),
  );

  return { templateId };
}

/** Deletes a template with its phases (the relation cascades). */
export async function deletePathTemplate(id: string) {
  await findOrThrow(
    db.orm.public.PathTemplate.where({ id }).select("id").first(),
    "Modello non trovato",
  );
  await db.orm.public.PathTemplate.where({ id }).deleteFirst();
}
