import { UserError } from "./user-error";

/**
 * The row a lookup returns, or a `UserError` with the message the user reads
 * ("Posizione non trovata"). Every "load it or refuse" goes through here.
 *
 * ```ts
 * const preset = await findOrThrow(
 *   prisma.preset.findUnique({ where: { id }, select: { id: true } }),
 *   "Preset non trovato",
 * );
 * ```
 */
export async function findOrThrow<T>(
  lookup: Promise<T | null | undefined>,
  message: string,
): Promise<T> {
  const row = await lookup;
  if (row == null) throw new UserError(message);
  return row;
}
