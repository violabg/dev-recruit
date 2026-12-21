import { GUID_REGEX } from "@/lib/utils/entra";
import { z } from "zod";

export const ACTOR_TYPE_VALUES = ["owner", "interviewer", "admin"] as const;

export const actorTypeSchema = z.enum(ACTOR_TYPE_VALUES, {
  error: "Attore non valido",
});

export type ActorTypeValue = z.infer<typeof actorTypeSchema>;

export const userIdSchema = z.string().trim().min(1, {
  error: "Utente non valido",
});

export const authSessionIdSchema = z.string().trim().min(1, {
  error: "Sessione non valida",
});

export const provisionDirectoryUserSchema = z.object({
  oid: z
    .string()
    .trim()
    .regex(GUID_REGEX, { error: "Dipendente Spindox non valido" }),
  actor: actorTypeSchema,
});

export const banUserSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, { error: "Indica il motivo del blocco (almeno 3 caratteri)" })
    .max(500, { error: "Il motivo può avere al massimo 500 caratteri" }),
});

export const deleteUserSchema = z.object({
  reassignToUserId: userIdSchema.optional(),
});

export type ProvisionDirectoryUserFormData = z.infer<
  typeof provisionDirectoryUserSchema
>;
export type BanUserFormData = z.infer<typeof banUserSchema>;
export type DeleteUserFormData = z.infer<typeof deleteUserSchema>;

/** Full name shown for a user, built from first and last name. */
export function buildDisplayName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.trim();
}
