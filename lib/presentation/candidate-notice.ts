import type { ApplicationStage } from "@/lib/schemas/application";

/** What the email says of each outcome; the reason of a rejection stays inside. */
const OUTCOME_TEXT: Partial<Record<ApplicationStage, string>> = {
  hired:
    "siamo felici di dirti che la selezione si è conclusa con esito positivo. Ti contatteremo a breve per i prossimi passi.",
  engaged:
    "siamo felici di dirti che la selezione si è conclusa con esito positivo. Ti contatteremo a breve per i prossimi passi.",
  rejected:
    "grazie per il tempo che ci hai dedicato. Per questa posizione abbiamo deciso di proseguire con altri profili.",
};

/** The `mailto:` link of the outcome email, ready to be read again and sent. */
export function outcomeMailHref({
  email,
  firstName,
  positionTitle,
  stage,
}: {
  email: string;
  firstName: string;
  positionTitle: string;
  stage: ApplicationStage;
}): string {
  const subject = `La tua candidatura per ${positionTitle}`;
  const body = `Ciao ${firstName},\n\n${OUTCOME_TEXT[stage] ?? ""}\n\nUn saluto`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
