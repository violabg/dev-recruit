import type { McpWorkflow } from "./types";

export const quizForCandidateWorkflow: McpWorkflow = {
  name: "quiz-for-candidate",
  title: "Test di una fase",
  description: "Prepara il test di una fase di una posizione di dev-recruit e lo mostra in anteprima prima del salvataggio",
  whenToUse: "L'utente vuole creare un test tecnico per una posizione o per una sua fase.",
  steps: [
    "1. Individua la posizione con `list_positions` o `get_position`, poi la fase che riceve il test tra le fasi del percorso (`positionPhaseId`), di solito una fase Tecnico. Conferma con l'utente quale fase usare. Il test è facoltativo e ogni fase ne ha al massimo uno.",
    "2. Leggi la checklist della fase con `get_phase_preparation`: le domande del test la seguono.",
    "3. Dove ci sono i riquadri, chiama `open_quiz_form` con `positionPhaseId` e i parametri che sai già: la persona li controlla e preme \"Genera con l'assistente\". Ti arriva la richiesta con i parametri scelti: prosegui dal punto 4. Senza riquadri, chiedi all'utente quante domande, di che tipo e con che tempo limite (minuti).",
    "4. Scrivi le domande con i campi richiesti per ogni tipo (descritti nello strumento `save_quiz_draft`).",
    "5. Chiama `save_quiz_draft` con `positionPhaseId`, `title`, `timeLimit` e `questions`. Lo strumento non salva: mostra l'anteprima.",
    "6. Spiega che il test si salva con il pulsante \"Salva il test\" nel riquadro, e che non si invia a nessun candidato: l'intervistatore lo apre durante la sessione e incolla il link nella chat della riunione.",
    "7. Se l'utente chiede modifiche, richiama `save_quiz_draft` con il test aggiornato.",
    "",
    "Non dire che il test è salvato finché il riquadro non lo conferma.",
  ].join("\n"),
};
