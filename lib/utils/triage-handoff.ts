/**
 * Toast description for a triage application added to a position the user
 * is not responsible for: the triage shows in the responsible's "Le mie
 * azioni", not in the user's.
 */
export function triageHandoffMessage(
  responsibles: string[] | undefined,
): string | undefined {
  if (!responsibles || responsibles.length === 0) return undefined;

  if (responsibles.length === 1) {
    return `Il triage spetta a ${responsibles[0]}, responsabile della posizione: lo trova in Le mie azioni.`;
  }

  return `Il triage spetta ai responsabili delle posizioni (${responsibles.join(", ")}): lo trovano in Le mie azioni.`;
}
