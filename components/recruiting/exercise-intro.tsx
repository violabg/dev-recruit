import type { ReactNode } from "react";

/**
 * The fixed text of the exercise intro, shared by the page and its skeleton:
 * the instructions and the warning about leaving the page.
 */

/** The instructions; `timeLimit` is the line about the time (text or skeleton) */
export function ExerciseInstructions({ timeLimit }: { timeLimit?: ReactNode }) {
  return (
    <div className="p-4 border rounded-lg">
      <h3 className="font-medium">Istruzioni</h3>
      <ul className="flex flex-col gap-2 mt-2 text-sm">
        <li>• Leggi attentamente ogni domanda prima di rispondere</li>
        <li>
          • Puoi navigare tra le domande utilizzando i pulsanti avanti/indietro
        </li>
        <li>• Le tue risposte vengono salvate automaticamente</li>
        {timeLimit && <li>{timeLimit}</li>}
        <li>
          • Clicca su &quot;Completa&quot; quando hai finito di rispondere a
          tutte le domande
        </li>
      </ul>
    </div>
  );
}

export function ExerciseLeaveWarning() {
  return (
    <div className="bg-warning/10 p-4 border border-warning/30 rounded-lg">
      <h3 className="font-medium text-warning">Importante</h3>
      <p className="mt-1 text-warning text-sm">
        Non chiudere o aggiornare questa pagina durante l&apos;esercizio. Farlo
        potrebbe causare la perdita delle tue risposte.
      </p>
    </div>
  );
}
