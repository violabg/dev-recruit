import { GuideSection, GuideTable } from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.faq;

export function FaqSection() {
  return (
    <GuideSection meta={meta}>
      <GuideTable
        head={["Mi serve…", "Vai a"]}
        rows={[
          [
            "Registrare la decisione finale",
            "Candidatura → fermata Decisione → Registra la decisione",
          ],
          [
            "Cambiare checklist, domande o intervistatori di una fase",
            "Posizione → Percorso → Prepara la fase",
          ],
          [
            "Creare o modificare l'esercizio di una fase",
            "Posizione → Percorso → fase → Esercizio pratico, oppure Libreria → Esercizi → Crea esercizio per una fase",
          ],
          [
            "Riusare un esercizio di un'altra fase",
            "Posizione → Percorso → fase → Esercizio pratico → Copia un esercizio esistente (solo se la fase non ne ha uno)",
          ],
          [
            "Togliere l'esercizio da una fase o sostituirlo",
            "Posizione → Percorso → fase → Esercizio pratico → Rimuovi dalla fase, poi creane o copiane un altro (l'esercizio rimosso resta nella libreria)",
          ],
          [
            "Riordinare le fasi",
            "Posizione → Percorso (le fasi già raggiunte da una candidatura non si spostano)",
          ],
          [
            "Pianificare una sessione",
            "Candidatura → fermata della fase → Pianifica sessione",
          ],
          [
            "Aprire l'esercizio durante la call",
            "Sessione → Inizia la sessione → Apri esercizio",
          ],
          [
            "Scrivere i miei riscontri",
            "Sessione conclusa → Scrivi i riscontri",
          ],
          [
            "Fermare una candidatura",
            "Candidatura → fermata della fase → Stop (non c'è dopo l'ultima fase: si usa la decisione finale)",
          ],
          [
            "Dire a un candidato com'è andata",
            "Candidatura chiusa → Scrivi l'email → Segna come avvisato",
          ],
          [
            "Usare il nuovo CV di chi si è ricandidato",
            "Candidatura o profilo → Nuovo CV → Usa questo",
          ],
          ["Vedere tutte le sessioni di domani", "Agenda"],
          [
            "Riproporre un candidato scartato per un'altra posizione",
            "Candidatura → Aggiungi a un'altra posizione",
          ],
          [
            "Trovare il form che vede il candidato",
            "/recruiting (posizioni aperte), /recruiting/positions/… (una posizione, dal pulsante Copia link candidatura) e il link dell'esercizio aperto in sessione",
          ],
          ["Capire cosa è successo a una candidatura", "Candidatura → storia della candidatura"],
        ]}
      />
    </GuideSection>
  );
}
