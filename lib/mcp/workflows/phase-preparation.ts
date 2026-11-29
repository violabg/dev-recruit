import type { McpWorkflow } from "./types";

export const phasePreparationWorkflow: McpWorkflow = {
  name: "phase-preparation",
  title: "Preparazione della fase",
  description: "Prepara o migliora la checklist e le domande di una fase di una posizione di dev-recruit",
  whenToUse: "L'utente vuole preparare una fase del percorso di una posizione (checklist, domande, intervistatori predefiniti), o una fase risulta da preparare.",
  steps: [
    "1. Individua la fase: chiama `get_position` e scegli tra le fasi del percorso (`positionPhaseId`), oppure parti da una voce \"Fasi da preparare\" di `action_center`. Conferma con l'utente quale fase.",
    "2. Chiama `get_phase_preparation` con `positionPhaseId`: leggi checklist, domande, intervistatori predefiniti ed esercizio già salvato. Una fase è pronta con almeno una voce di checklist e almeno un intervistatore predefinito.",
    "3. Scrivi la preparazione dalla descrizione della posizione (`get_position`) e dal tipo della fase (Conoscitivo, Tecnico, Finale):",
    "   - checklist: cosa verificare nella sessione, una voce per punto;",
    "   - domande: le domande da fare a ogni candidato della fase;",
    "   - tieni le voci salvate che restano valide: l'elenco che proponi sostituisce quello salvato.",
    "   La preparazione vale per tutti i candidati della fase: non usare mai il CV o i dati di un candidato.",
    "4. Se mancano gli intervistatori predefiniti, chiedi all'utente chi conduce la fase (gli intervistatori disponibili sono in `get_scheduling_options` di una candidatura, o nella dashboard) e passali in `interviewerIds`.",
    "5. Chiama `propose_phase_preparation` con `positionPhaseId`, `items` ed eventualmente `interviewerIds`. Lo strumento non salva: mostra l'anteprima.",
    "6. Spiega che la preparazione si salva con \"Salva la preparazione\" nel riquadro, oppure dalla pagina della fase nella dashboard. L'esercizio della fase è facoltativo: se l'utente lo vuole, segui la procedura `exercise-for-candidate`.",
    "",
    "Non dire che la preparazione è salvata finché il riquadro non lo conferma. Se il salvataggio dice che la preparazione è stata modificata da un altro utente, rileggila con `get_phase_preparation` e proponila di nuovo.",
  ].join("\n"),
};
