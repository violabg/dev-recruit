import {
  GuideCallout,
  GuideDiagram,
  GuideList,
  GuideSection,
  GuideSteps,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.posizione;

const flow = `flowchart LR
    A["<b>1. Dati</b><br/>titolo, descrizione, tipo di ingaggio"]:::step --> B["<b>2. Percorso</b><br/>fasi dal modello, riordinabili"]:::entity
    B --> C["<b>3. Preparazione</b><br/>checklist, intervistatori, traccia"]:::step
    B --> D["<b>Esercizio pratico</b><br/>facoltativo, uno per fase"]:::step
    C --> E["<b>Fase pronta</b><br/>checklist + intervistatore"]:::outcome
    D --> E
    E --> F["<b>Pubblica</b><br/>la posizione è Aperta"]:::outcome`;

export function PosizioneSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        <strong>Dove:</strong> Posizioni → <strong>Nuova posizione</strong>{" "}
        (oppure apri una esistente). In alto, nella fascia dell&apos;intestazione,
        c&apos;è il <strong>percorso</strong> della posizione, con un segno per
        ogni fase e il numero di candidature che ci sono; sotto, tre tab:{" "}
        <strong>Candidati</strong>, <strong>Percorso</strong> e{" "}
        <strong>Dettagli</strong>. Una posizione nuova si apre sul tab Percorso;
        l&apos;intervistatore vede solo <strong>Percorso</strong> e{" "}
        <strong>Dettagli</strong>, senza la board dei candidati né i conteggi,
        per restare indipendente dagli esiti delle altre fasi.
        L&apos;intestazione mostra anche il <strong>Responsabile</strong>
        (&quot;tu&quot; se sei tu); nell&apos;elenco delle posizioni il
        responsabile ha la colonna Responsabile e il filtro{" "}
        <strong>Le mie</strong>.
      </GuideText>

      <GuideDiagram chart={flow} title="Come si prepara una posizione" />

      <GuideSteps
        steps={[
          {
            title: "Dati della posizione",
            body: (
              <>
                Titolo, descrizione (la <strong>Job Description</strong> può
                essere generata con AI e si modifica a mano) e, già in creazione
                nel blocco espandibile <strong>Dettagli aggiuntivi (facoltativi)</strong>{" "}
                o successivamente in modifica, livello di esperienza, tipo di
                contratto, tech stack e soft skills. Il{" "}
                <strong>tipo di ingaggio</strong> è{" "}
                <strong>Assunzione interna</strong> o{" "}
                <strong>Risorsa esterna</strong> e cambia il percorso proposto e
                l&apos;esito finale. Il <strong>responsabile</strong> è chi crea
                la posizione, modificabile; si sceglie tra Responsabili e
                Amministratori, mai tra gli intervistatori, perché è lui a fare
                il triage e a decidere. Tutti i Responsabili vedono le
                posizioni, ma solo il responsabile o un Amministratore le
                modifica, le chiude o le passa a un altro responsabile; il
                trasferimento chiede conferma e resta registrato nello{" "}
                <strong>Storico trasferimenti</strong> del tab Dettagli. Gli
                elenchi del form si gestiscono dal link{" "}
                <strong>Gestisci dati di riferimento</strong>.
              </>
            ),
          },
          {
            title: "Percorso",
            body: (
              <>
                Alla creazione si può scegliere un{" "}
                <strong>modello di percorso</strong> (oppure partire senza
                modello e definire le fasi da zero): una sequenza di fasi di tipo{" "}
                <strong>Conoscitivo</strong>, <strong>Tecnico</strong> o{" "}
                <strong>Finale</strong>. Il tab Percorso mostra le fasi in
                ordine, ognuna con il suo stato di preparazione e i pulsanti{" "}
                <strong>Prepara la fase</strong> o{" "}
                <strong>Modifica la preparazione</strong>; solo il responsabile
                o un Amministratore può aggiungere, modificare, riordinare ed
                eliminare fasi.
                <GuideList>
                  <li>
                    Una fase già raggiunta da almeno una candidatura{" "}
                    <strong>non si sposta</strong>, non si può mettere
                    un&apos;altra fase prima di essa e non si elimina.
                  </li>
                  <li>
                    Le fasi che nessuno ha raggiunto si riordinano tra loro,
                    dopo quelle già raggiunte.
                  </li>
                  <li>
                    Una fase <strong>non si aggiunge</strong> mentre una
                    candidatura aspetta la decisione finale: prima si registra
                    la decisione.
                  </li>
                </GuideList>
              </>
            ),
          },
          {
            title: "Preparazione della fase",
            body: (
              <>
                Un&apos;unica preparazione del colloquio, uguale per tutti i
                candidati della fase. La pagina si apre in lettura:{" "}
                <strong>Da verificare</strong> (cosa l&apos;intervistatore deve
                controllare: finisce nel suo resoconto),{" "}
                <strong>Da chiedere</strong> (facoltativo, aiuta a condurre il
                colloquio) e <strong>Intervistatori predefiniti</strong>. La riga
                in alto dice se la fase è <strong>Pronta</strong> o cosa manca.{" "}
                <strong>Modifica</strong> apre tutti i campi insieme;{" "}
                <strong>Salva la preparazione</strong> li salva insieme e{" "}
                <strong>Annulla</strong> scarta le modifiche. Se la fase è vuota
                si parte da <strong>Scrivi a mano</strong> o da{" "}
                <strong>Proponi checklist e domande con AI</strong>, che aggiunge
                voci e domande a partire dal testo della posizione, da
                controllare prima di salvare. Tra gli intervistatori può esserci
                chiunque, anche il responsabile: puoi cercare anche tra i
                dipendenti Spindox nella directory aziendale, che vengono
                aggiunti automaticamente al salvataggio. L&apos;
                <strong>Esercizio pratico (facoltativo)</strong> si salva
                separatamente; quando c&apos;è, si cambia o si rimuove dopo{" "}
                <strong>Modifica</strong>. La preparano il
                responsabile, gli intervistatori predefiniti della fase o un
                Amministratore; gli intervistatori predefiniti li sceglie solo il
                responsabile o un Amministratore. Gli altri la leggono soltanto. Le domande che riguardano un
                solo candidato non vanno qui: stanno nella sua sessione.
              </>
            ),
          },
          {
            title: "Fase pronta o da preparare",
            body: (
              <>
                Una fase è <strong>pronta</strong> con almeno una voce di
                checklist e almeno un intervistatore predefinito; domande ed
                esercizio sono facoltativi. Una fase non pronta mostra{" "}
                <strong>da preparare</strong> nel percorso e nella board, e
                compare in Le mie azioni. Pianificare una sessione in una fase
                non preparata dà un avviso con il link{" "}
                <strong>Prepara la fase</strong>, ma non blocca.
              </>
            ),
          },
          {
            title: "Esercizio della fase",
            body: (
              <>
                Una fase ha <strong>al massimo un esercizio</strong>, che
                appartiene a quella fase. Puoi aggiungerlo dalla preparazione
                della fase oppure partendo da <strong>Libreria → Esercizi → Crea esercizio per una fase</strong>.{" "}
                <strong>Crea un esercizio</strong> lo
                crea da zero. Per riusarne uno già fatto in un&apos;altra fase,
                finché la fase non ne ha uno,{" "}
                <strong>Copia un esercizio esistente</strong> apre una finestra
                con ricerca e filtri (posizione, livello, tipi di domanda): si
                sceglie <strong>un solo</strong> esercizio e{" "}
                <strong>Aggiungi</strong> ne crea una copia indipendente. Una
                fase non può avere un secondo esercizio (&quot;Questa fase ha
                già un esercizio&quot;). <strong>Rimuovi dalla fase</strong>{" "}
                toglie l&apos;esercizio dalla fase senza eliminarlo: la fase
                resta senza e può riceverne un altro, mentre l&apos;esercizio
                resta nella libreria con le sue prove già svolte. Le domande
                standard (scelta multipla, aperta, snippet di codice, scenario
                comportamentale) si aggiungono a mano con i pulsanti del tipo
                oppure con <strong>Genera domanda con AI</strong>, che chiede
                il tipo e apre le opzioni di generazione; la domanda generata
                compare in cima all&apos;elenco e si conferma con{" "}
                <strong>Salva</strong>. Oltre a queste, un esercizio può
                includere al massimo
                una domanda manuale di tipo <strong>Codebase</strong> con URL
                Git o archivio ZIP (fino a 25 MB), istruzioni, tag tecnologici
                per il riuso dalle <strong>Domande Preferite</strong> e un
                tempo limite indipendente.
              </>
            ),
          },
        ]}
      />

      <GuideCallout title="Stato della posizione">
        Una posizione è <strong>Bozza</strong>, <strong>Aperta</strong> o{" "}
        <strong>Chiusa</strong>. Gli unici passaggi sono Bozza → Aperta (
        <strong>Pubblica</strong>), Aperta → Chiusa (<strong>Chiudi posizione</strong>) e
        Chiusa → Aperta (<strong>Riapri</strong>): una posizione chiusa non
        torna mai in bozza. Per aprire o riaprire serve almeno una fase nel
        percorso: senza, al posto di Pubblica c&apos;è{" "}
        <strong>Aggiungi le fasi per pubblicare</strong>, e l&apos;intestazione
        segnala <strong>Percorso vuoto</strong>. Solo le posizioni aperte compaiono nel modulo
        pubblico e accettano candidature. Mentre è aperta,{" "}
        <strong>Copia link candidatura</strong> copia il link pubblico di quella
        sola posizione, da condividere in un annuncio. L&apos;eliminazione è
        permessa solo se non ci sono candidature: altrimenti si chiude.
      </GuideCallout>
    </GuideSection>
  );
}
