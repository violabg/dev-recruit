import { PHASE_PREPARATION_LINK } from "@/lib/presentation/phase";
import type { McpWorkflow } from "./types";

export const scheduleSessionWorkflow: McpWorkflow = {
  name: "schedule-session",
  title: "Pianificare una sessione",
  description: "Pianifica la sessione di una fase di una candidatura di dev-recruit (data, link della riunione, intervistatori), da confermare nel riquadro",
  whenToUse: "L'utente vuole fissare o organizzare una sessione con un candidato per una fase.",
  steps: [
    "1. Individua la candidatura (`get_application`, oppure una voce \"Senza sessione\" di `action_center`) e la fase da pianificare (`applicationPhaseId`). Conferma con l'utente candidato e fase.",
    "2. Chiama `get_scheduling_options` con `applicationPhaseId`: restituisce gli intervistatori predefiniti della fase, quelli disponibili, se la fase è preparata e se ha già una sessione attiva. Con una sessione attiva fermati e indica il suo link: una fase ha al massimo una sessione attiva.",
    `3. Se la fase non è preparata, dillo con il link "${PHASE_PREPARATION_LINK.prepare}": è un avviso, non blocca la pianificazione.`,
    "4. Concorda con l'utente data e ora, durata in minuti, link della riunione (Teams o simili, facoltativo) e intervistatori (di solito quelli predefiniti; in un panel sono tutti pari). Ripeti data e ora in italiano prima di procedere.",
    "5. Dove ci sono i riquadri, chiama `open_schedule_form` con `applicationPhaseId` e quello che sai: la persona controlla i campi e preme \"Pianifica\" nel riquadro. Senza riquadri, indica il link della dashboard restituito dallo strumento: la sessione si pianifica da lì.",
    "",
    "Non dire che la sessione è pianificata finché il riquadro non lo conferma. Non promettere inviti o email: dev-recruit non ne invia, il riepilogo e il file .ics si condividono a mano.",
  ].join("\n"),
};
