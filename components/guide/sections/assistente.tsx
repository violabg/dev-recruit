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
        l&apos;assistente legge i controlli visibili e opera direttamente
        sull&apos;interfaccia al posto tuo.
      </GuideText>

      <GuideSubsection
        id="assistente-come-si-usa"
        title="Scrivere o dettare a voce"
      >
        <GuideText>
          Nel riquadro in basso puoi scrivere una richiesta oppure premere{" "}
          <strong>Dettatura</strong> per parlare al microfono: la voce viene
          trascritta in testo nel campo di input, così puoi controllarla o
          rifinirla prima di inviarla con <strong>Invio</strong> o{" "}
          <strong>Invia</strong>. Durante l&apos;esecuzione i{" "}
          <strong>badge</strong> mostrano ogni operazione (lettura pagina,
          ricerca opzioni, anteprima suggerimenti, azione UI o navigazione) e il
          pulsante <strong>Stop</strong> interrompe la richiesta in qualsiasi
          momento.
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
              <strong key="pos-new">Nuova posizione / Modifica posizione</strong>,
              '"Compila per Senior Frontend React/Next.js, contratto indeterminato, e genera la descrizione con AI"',
              "Compila in anteprima titolo, select di modello/contratto/livello, competenze e avvia la generazione della descrizione",
            ],
            [
              <strong key="percorso">Percorso della posizione</strong>,
              '"Aggiungi una fase tecnica chiamata Colloquio architettura"',
              "Compila il nome e il tipo di fase nei controlli in fondo al tab Percorso",
            ],
            [
              <strong key="feedback">Riscontro sessione</strong>,
              '"Compila il riscontro: solido su React, da verificare SQL, valutazione positiva"',
              "Popola i campi di valutazione e le note del riscontro (anche partendo da dettatura vocale)",
            ],
            [
              <strong key="decisione">Decisione finale</strong>,
              '"Precompila l\'esito Assunto con RAL 55000 e contratto indeterminato"',
              "Imposta i campi del modulo; la conferma definitiva richiede comunque la tua approvazione esplicita",
            ],
            [
              <strong key="liste">
                Elenchi e dialog (Posizioni, Candidati, Esercizi, Preset)
              </strong>,
              '"Filtra solo gli esercizi codebase" oppure "Crea un nuovo preset per Senior Backend"',
              "Imposta i filtri, apre i dropdown/tab o naviga direttamente al form richiesto e lo precompila",
            ],
            [
              <strong key="dettaglio">Pagine di dettaglio (es. Sessione)</strong>,
              '"Apri il modulo di riscontro per questa sessione" oppure "Copia il riepilogo"',
              "Naviga verso la vista operativa o attiva i pulsanti presenti sulla pagina",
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
              "Compila form, guida filtri, naviga tra pagine della dashboard e trascrive la tua voce in comandi sull'interfaccia",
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
