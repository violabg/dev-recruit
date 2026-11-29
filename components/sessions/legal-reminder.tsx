import { ShieldAlert } from "lucide-react";

/** Fixed reminder of the forbidden questions: never generated, never stored. */
export const LEGAL_REMINDER_TEXT =
  "Non fare domande su età, stato civile, famiglia, figli o intenzione di averne, religione, opinioni politiche o sindacali, salute: sono vietate dall'art. 8 dello Statuto dei Lavoratori e dal D.Lgs. 198/2006 (Codice delle pari opportunità).";

export function LegalReminder() {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-lg bg-warning/10 px-4 py-3 text-sm text-warning"
    >
      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="flex flex-col gap-1">
        <span className="font-semibold">Domande vietate</span>
        <p>{LEGAL_REMINDER_TEXT}</p>
      </div>
    </div>
  );
}
