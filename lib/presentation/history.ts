/** Labels of the history of admin corrections */

import { formatDateTime } from "@/lib/utils/dates";

export const CORRECTION_ACTION_LABEL: Record<string, string> = {
  update: "Modifica",
  delete: "Eliminazione",
  decision: "Decisione finale",
  "undo-stop": "Annulla lo stop",
  "undo-decision": "Annulla la decisione finale",
  "reopen-feedback": "Riapri i riscontri",
  "back-to-phase": "Torna alla fase",
  undo: "Annullamento",
};

export const CORRECTION_ENTITY_LABEL: Record<string, string> = {
  position: "Posizione",
  positionPhase: "Fase del percorso",
  candidate: "Candidato",
  exercise: "Esercizio",
  question: "Domanda",
  application: "Candidatura",
  applicationPhase: "Fase della candidatura",
  phaseSession: "Sessione",
  sessionInterviewer: "Intervistatore della sessione",
  sessionPreparationItem: "Domanda della sessione",
  sessionFeedback: "Riscontri",
  sessionFeedbackItem: "Voce dei riscontri",
  exerciseAttempt: "Svolgimento dell'esercizio",
  evaluation: "Valutazione",
};

/** A deletion outside an application removes rows the history does not keep */
export const isUndoable = (entry: {
  action: string;
  applicationId: string | null;
}) => !(entry.action === "delete" && entry.applicationId === null);

type Side = Record<string, Record<string, Record<string, unknown> | null>>;

export type ChangeLine = {
  table: string;
  id: string;
  kind: "created" | "deleted" | "changed";
  columns: Array<{ column: string; before: string; after: string }>;
};

const shown = (value: unknown): string => {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object" && "$date" in (value as object)) {
    return formatDateTime((value as { $date: string }).$date);
  }
  return typeof value === "string" ? value : JSON.stringify(value);
};

/** The rows an entry lists, each with what changed */
export function changeLines(before: unknown, after: unknown): ChangeLine[] {
  const was = (before ?? {}) as Side;
  const now = (after ?? {}) as Side;
  const tables = [...new Set([...Object.keys(was), ...Object.keys(now)])];
  return tables.flatMap((table) => {
    const ids = [...new Set([...Object.keys(was[table] ?? {}), ...Object.keys(now[table] ?? {})])];
    return ids.map((id): ChangeLine => {
      const left = was[table]?.[id] ?? null;
      const right = now[table]?.[id] ?? null;
      const kind = !left ? "created" : !right ? "deleted" : "changed";
      const columns = kind === "changed"
        ? Object.keys(left ?? {}).map((column) => ({
            column,
            before: shown(left?.[column]),
            after: shown(right?.[column]),
          }))
        : [];
      return { table, id, kind, columns };
    });
  });
}
