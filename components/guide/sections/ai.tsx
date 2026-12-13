import {
  GuideCallout,
  GuideSection,
  GuideTable,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.ai;

export function AiSection() {
  return (
    <GuideSection meta={meta}>
      <GuideTable
        head={["Momento", "Cosa propone l'AI", "Cosa fa la persona"]}
        rows={[
          ["Descrizione posizione", "Testo della job description", "Modifica e salva"],
          [
            "Preparazione della fase",
            "Checklist e domande dal testo della posizione",
            "Controlla, modifica, salva la preparazione",
          ],
          [
            "Esercizio",
            "Le domande dell'esercizio, con i preset (escluso il tipo manuale Codebase)",
            "Rivede, modifica, salva",
          ],
          [
            "Triage",
            "Sintesi AI del CV: punteggio di idoneità, punti di forza e aspetti da verificare",
            "Legge e sceglie In selezione o Scarta",
          ],
          [
            "Sessione",
            "Domande personalizzate, solo dal CV e dalle sue lacune",
            "Le rivede e le modifica prima della call",
          ],
          [
            "Svolgimento dell'esercizio",
            "Valutazione delle risposte aperte e di codice (la fase Codebase è sempre manuale)",
            "La corregge a mano e scrive l'esito nei riscontri",
          ],
          [
            "Note e riscontri",
            "Trascrizione vocale della dettatura",
            "Corregge il testo prima di salvarlo",
          ],
          [
            "Assistente DevRecruit (⌘J, in dashboard)",
            "Precompilazione di form, filtri, navigazione e dettatura vocale dei comandi",
            "Mantiene o ripristina l'anteprima, annulla passo passo e conferma le azioni critiche",
          ],
        ]}
      />

      <GuideCallout title="Regola costante">
        L&apos;AI <strong>non decide mai</strong>: triage, avanti o stop e
        decisione finale sono sempre del responsabile. Nell&apos;app ogni
        proposta passa da una conferma umana e le proposte non confermate non
        compaiono nelle altre pagine.
      </GuideCallout>
    </GuideSection>
  );
}
