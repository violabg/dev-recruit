import {
  GuideCallout,
  GuideSection,
  GuideSubsection,
  GuideTable,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.assistente;

export function AssistenteSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        In alto a destra nella barra della dashboard trovi il pulsante{" "}
        <strong>Assistente</strong> (scorciatoia <strong>⌘J</strong> /{" "}
        <strong>Ctrl+J</strong>). Apre un pannello laterale che non blocca la
        pagina: puoi continuare a scorrere, cliccare e modificare a mano mentre
        l&apos;assistente legge i controlli visibili, consulta in sola lettura i
        dati della selezione (attività in sospeso, posizioni, candidature e
        sessioni) e opera direttamente sull&apos;interfaccia al posto tuo.
      </GuideText>

      <GuideSubsection
        id="assistente-come-si-usa"
        title="Prompt rapidi, testo o dettatura a voce"
      >
        <GuideText>
          Quando la conversazione è vuota il pannello propone{" "}
          <strong>suggerimenti rapidi contestuali</strong> calibrati sulla
          pagina aperta: basta un clic per avviare la richiesta. In alternativa
          puoi scrivere nel riquadro in basso oppure premere{" "}
          <strong>Dettatura</strong> per parlare al microfono: la voce viene
          trascritta in testo, così puoi controllarla prima di spedirla con{" "}
          <strong>Invio</strong> o <strong>Invia</strong>. Durante
          l&apos;esecuzione i <strong>badge</strong> mostrano ogni passaggio
          (lettura pagina, consultazione dati, anteprima suggerimenti, azione UI
          o navigazione) e <strong>Stop</strong> interrompe la richiesta in
          qualsiasi momento.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection
        id="assistente-pagine"
        title="Cosa puoi chiedere, pagina per pagina"
      >
        <GuideTable
          head={["Pagina", "Esempio di richiesta", "Cosa fa sull'interfaccia"]}
          rows={[
            [
              <strong key="ovunque">Da qualsiasi pagina (dati e navigazione)</strong>,
              '"Cosa devo fare oggi?" oppure "Apri la posizione Backend" o "Quali colloqui ho in programma?"',
              "Interroga in sola lettura le tue code, posizioni, candidature e sessioni (rispettando la regola di indipendenza) e naviga direttamente alla scheda richiesta",
            ],
            [
              <strong key="pos-new">Nuova posizione / Modifica posizione</strong>,
              '"Compila in anteprima: Senior Frontend React/Next.js, assunzione interna, con una breve Job Description"',
              "Compila in anteprima titolo, tipo di ingaggio, modello di percorso, descrizione (o avvia 'Genera con AI') e, se richiesto, salva e pubblica la posizione",
            ],
            [
              <strong key="percorso">Percorso della posizione</strong>,
              '"Aggiungi una fase tecnica chiamata Colloquio architettura"',
              "Compila il nome e il tipo di fase nei controlli in fondo al tab Percorso",
            ],
            [
              <strong key="esercizi">Esercizi e domande</strong>,
              '"Apri Genera con AI per creare un esercizio TypeScript" oppure "Apri Genera domanda con AI per uno snippet di codice"',
              "Filtra gli esercizi, modifica i campi e usa i dialog integrati di generazione AI per creare esercizi o domande con codice",
            ],
            [
              <strong key="feedback">Riscontro sessione</strong>,
              '"Compila il riscontro: solido su React, da verificare SQL, valutazione positiva"',
              "Popola i campi di valutazione e le note del riscontro (anche partendo da dettatura vocale) o riassume prima la preparazione della sessione",
            ],
            [
              <strong key="decisione">Decisione finale</strong>,
              '"Riassumi i riscontri della candidatura" oppure "Precompila la motivazione in anteprima"',
              "Riepiloga la candidatura e imposta i campi del modulo; la conferma definitiva richiede comunque la tua approvazione esplicita",
            ],
            [
              <strong key="dettaglio">Pagine di dettaglio e liste</strong>,
              '"Apri il modulo di riscontro per questa sessione" oppure "Filtra gli elementi visibili"',
              "Imposta filtri, apre dropdown/tab, copia riepiloghi o naviga verso la vista operativa",
            ],
          ]}
        />
      </GuideSubsection>

      <GuideSubsection
        id="assistente-anteprima-annulla"
        title="Anteprima, Annulla passo passo e conferme"
      >
        <GuideText>
          Quando l&apos;assistente propone valori su uno o più campi, li applica
          in modalità <strong>Anteprima AI</strong> evidenziando i controlli
          toccati con un bordo blu. Dalla fascia in alto del pannello puoi
          scegliere <strong>Mantieni</strong> per confermare,{" "}
          <strong>Ripristina</strong> / <strong>Ripristina ultima</strong> per
          annullare solo l&apos;ultima richiesta, oppure{" "}
          <strong>Ripristina tutte</strong> se hai accumulato più proposte.
        </GuideText>
        <GuideText>
          Nell&apos;intestazione del pannello il pulsante{" "}
          <strong>Annulla (N)</strong> torna indietro di una richiesta alla
          volta, mentre il pulsante <strong>Ripeti</strong> riapplica il passo
          appena annullato. Le modifiche che fai tu a mano restano tue.
        </GuideText>

        <GuideCallout title="Azioni protette da conferma">
          Eliminazioni, stop di una candidatura e registrazione della decisione
          finale aprono sempre una finestra di conferma dedicata (
          <strong>Rifiuta</strong> / <strong>Conferma</strong>) prima che
          l&apos;assistente possa premere il pulsante.
        </GuideCallout>
      </GuideSubsection>

      <GuideSubsection
        id="assistente-tre-canali"
        title="Assistente UI, WebMCP e assistente esterno: che differenza c'è"
      >
        <GuideTable
          head={["Canale", "Dove vive", "A cosa serve"]}
          rows={[
            [
              <strong key="ui">Assistente UI (⌘J)</strong>,
              "Dentro la dashboard",
              "Consulta in sola lettura attività, posizioni, candidature e sessioni, compila form in anteprima, guida filtri, naviga per nome e trascrive la tua voce",
            ],
            [
              <strong key="webmcp">WebMCP (browser)</strong>,
              "Esposto automaticamente al browser",
              "Permette ad agenti integrati in browser compatibili con WebMCP di leggere e azionare gli stessi controlli della pagina con le stesse conferme di sicurezza",
            ],
            [
              <strong key="mcp">Assistente esterno (MCP)</strong>,
              "Fuori dall'app (es. Claude)",
              "Interroga i dati della selezione e prepara bozze di posizioni, esercizi o sessioni senza dover aprire la pagina",
            ],
          ]}
        />
      </GuideSubsection>
    </GuideSection>
  );
}
