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
          [
            "Descrizione posizione",
            "Testo della job description, partendo dalla bozza già scritta o dettata e mantenendone i fatti",
            "Modifica e salva",
          ],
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
            "Punti da 0 a 10, commento, punti di forza e punti deboli per le risposte aperte, di codice e di scenario (la fase Codebase è sempre manuale)",
            "Legge il commento, corregge i punti e scrive l'esito nei riscontri; chi decide vede punti e proposta affiancati",
          ],
          [
            "Note, motivi, domande e descrizione",
            "Trascrizione della dettatura (icona del microfono, con anteprima mentre parli nei browser che la supportano) e riscrittura in un italiano migliore (icona Riscrivi con AI) senza aggiungere, togliere o cambiare il contenuto",
            "Controlla il testo, usa Annulla nell'avviso per tornare all'originale e salva",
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
        compaiono nelle altre pagine. Fanno eccezione le proposte sui punti
        dell&apos;esercizio: restano nel riscontro, firmate come AI, accanto ai
        punti dati dall&apos;intervistatore.
      </GuideCallout>
    </GuideSection>
  );
}
