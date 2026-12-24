import {
  GuideDiagram,
  GuideList,
  GuideSection,
  GuideSubsection,
  GuideTable,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.candidatura;

const stages = `stateDiagram-v2
    state "Triage" as triage
    state "In fase" as inPhases
    state "Assunzione" as hired
    state "Ingaggio" as engaged
    state "Non prosegue" as rejected
    [*] --> triage: Candidatura ricevuta
    triage --> inPhases: In selezione
    triage --> rejected: Scarta, con motivo
    inPhases --> rejected: Stop, con motivo
    inPhases --> hired: Decisione finale (interno)
    inPhases --> engaged: Decisione finale (esterno)
    inPhases --> rejected: Decisione finale: scartato
    rejected --> [*]
    hired --> [*]
    engaged --> [*]
    class triage,inPhases step
    class hired,engaged outcome
    class rejected danger`;

const phaseStates = `stateDiagram-v2
    state "Da pianificare" as pending
    state "Sessione pianificata" as planned
    state "In attesa" as waiting
    state "Avanti" as advanced
    state "Stop" as stopped
    [*] --> pending: Fase raggiunta
    pending --> planned: Pianifica sessione
    planned --> pending: Sessione annullata o candidato non presentato
    planned --> waiting: Tutti i riscontri inviati
    waiting --> advanced: Avanti
    pending --> stopped: Stop, con motivo
    planned --> stopped: Stop, con motivo
    waiting --> stopped: Stop, con motivo
    advanced --> [*]
    stopped --> [*]
    class pending,planned,waiting step
    class advanced outcome
    class stopped danger`;

export function CandidaturaSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        <strong>Dove:</strong> Posizioni → la posizione → tab Candidati → clic
        sulla persona (oppure da Candidati, o da Le mie azioni). La pagina ha
        sempre la stessa struttura:
      </GuideText>

      <GuideList>
        <li>
          <strong>Intestazione:</strong> nome del candidato, una riga di
          contesto (posizione, data di candidatura, stato, responsabile della
          posizione) e le azioni <strong>Profilo candidato</strong> e, su una
          candidatura scartata,{" "}
          <strong>Aggiungi a un&apos;altra posizione</strong>.
        </li>
        <li>
          <strong>Storia verticale:</strong> una fermata Triage, una per ogni
          fase del percorso e una Decisione.
        </li>
        <li>
          <strong>Colonna laterale:</strong> Contatti (email, CV, &quot;Non
          ricontattare&quot;) e <strong>Informazioni pratiche</strong>.
        </li>
      </GuideList>

      <GuideSubsection id="fasi" title="Lo stato e le fasi">
        <GuideDiagram chart={stages} title="Lo stato della candidatura" />
        <GuideDiagram chart={phaseStates} title="Lo stato di una fase" />
        <GuideText>
          Ogni fase del percorso ha un suo stato: <strong>Da pianificare</strong>,{" "}
          <strong>Sessione pianificata</strong> (<strong>In attesa dei riscontri</strong>{" "}
          quando a una sessione conclusa della fase manca almeno un riscontro),{" "}
          <strong>In attesa</strong> (tutti i riscontri delle sessioni concluse
          sono arrivati),{" "}
          <strong>Avanti</strong> o <strong>Stop</strong>. Sulla board della
          posizione le candidature sono in colonne: Triage, una per fase,
          Chiuse; le card che aspettano un&apos;azione tua hanno il badge{" "}
          <strong>Tocca a te</strong> con l&apos;azione attesa, le altre dicono
          a chi tocca e cosa (per esempio{" "}
          <strong>Tocca a Marco Rossi · riscontro</strong>). La stessa riga è
          nell&apos;intestazione della candidatura. L&apos;intervistatore apre
          una candidatura solo se è nel panel di almeno una sua sessione, e vede
          solo nome, CV e le proprie sessioni: niente email, triage, esiti delle
          fasi, informazioni pratiche o decisione. Gli altri responsabili
          leggono tutta la candidatura, tranne le informazioni pratiche
          ufficiali e i dettagli della decisione finale.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection
        id="prossima-azione"
        title="La fermata corrente dice cosa fare"
      >
        <GuideTable
          head={["Situazione", "Prossima azione"]}
          rows={[
            [
              "Triage",
              <span key="a">
                <strong>Apri il CV</strong>, poi <strong>In selezione</strong> o{" "}
                <strong>Scarta</strong>
              </span>,
            ],
            [
              "Fase da pianificare",
              <span key="b">
                <strong>Pianifica sessione</strong> (responsabile o
                Amministratore)
              </span>,
            ],
            [
              "Candidato non presentato",
              <span key="g">
                <strong>Pianifica sessione</strong>, per rifarla, o{" "}
                <strong>Stop</strong>
              </span>,
            ],
            [
              "Sessione pianificata",
              <strong key="c">Apri la sessione</strong>,
            ],
            [
              "In attesa (tutti i riscontri inviati)",
              <strong key="d">Avanti</strong>,
            ],
            [
              "Ultima fase avanzata",
              <strong key="e">Registra la decisione</strong>,
            ],
            [
              "Candidatura chiusa, candidato da avvisare",
              <span key="h">
                <strong>Scrivi l&apos;email</strong>, poi{" "}
                <strong>Segna come avvisato</strong>
              </span>,
            ],
            [
              "Candidatura scartata",
              <span key="f">
                <strong>Aggiungi a un&apos;altra posizione</strong>
              </span>,
            ],
          ]}
        />
      </GuideSubsection>

      <GuideSubsection id="panoramica" title="La storia della candidatura">
        <GuideText>Ogni fermata mostra lo stato della sua prova:</GuideText>
        <GuideList>
          <li>
            <strong>Conclusa:</strong> una riga con il titolo, l&apos;esito e il
            pulsante <strong>Apri</strong>, che mostra il contenuto (triage,
            sessioni e riscontri della fase, decisione).
          </li>
          <li>
            <strong>Corrente:</strong> aperta, con i dettagli e l&apos;unico
            pulsante blu della pagina: la prossima azione.
          </li>
          <li>
            <strong>Futura:</strong> tratteggiata, con la condizione che la
            sblocca (per esempio &quot;Si sblocca con Avanti sulla fase
            precedente&quot;).
          </li>
        </GuideList>
      </GuideSubsection>

      <GuideSubsection id="triage" title="La fermata Triage">
        <GuideText>
          Mostra il CV (<strong>Apri il CV</strong>) e la{" "}
          <strong>Sintesi AI del CV</strong> generata dall&apos;AI: punteggio di
          idoneità 0–10, punti di forza e aspetti da verificare. È un aiuto, non
          una decisione. Il responsabile sceglie <strong>In selezione</strong>{" "}
          oppure <strong>Scarta</strong>, che chiede un motivo da un elenco più
          una nota facoltativa. Se il candidato ha il flag{" "}
          <strong>Non ricontattare</strong>, il triage lo segnala con un avviso.
          Chi non è il responsabile non vede i pulsanti ma la riga{" "}
          <strong>Il triage lo decide …, responsabile della posizione</strong>.
          Se la posizione non ha fasi, In selezione non c&apos;è: un avviso
          porta a <strong>Aggiungi le fasi nel Percorso</strong> (Scarta resta
          disponibile) e la candidatura dice{" "}
          <strong>Tocca a … · aggiungere le fasi</strong>.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection id="fase-candidatura" title="La fermata di una fase">
        <GuideText>
          La prima riga dice a chi tocca e contiene i pulsanti. Sotto, la
          fermata mostra se la preparazione della fase è pronta (con il link{" "}
          <strong>Prepara la fase</strong> se non lo è), le sessioni con stato,
          data, link della riunione e intervistatori, l&apos;
          <strong>esito dell&apos;esercizio</strong> e i riscontri già inviati, una
          colonna per intervistatore: le voci non verificate restano visibili e{" "}
          <strong>Da chiarire</strong> segnala quelle che nessuno ha coperto.
          Il responsabile decide così:
        </GuideText>
        <GuideList>
          <li>
            <strong>Avanti:</strong> solo quando tutti i riscontri delle
            sessioni concluse della fase sono inviati (stato In attesa); si
            conferma con <strong>Conferma Avanti</strong>.
          </li>
          <li>
            <strong>Stop:</strong> si può dare in qualsiasi momento di una fase,
            fino a quando non si avanza l&apos;ultima fase; chiede un motivo e
            una nota facoltativa. Dopo l&apos;ultima fase lo scarto passa dalla
            decisione finale e il pulsante Stop non c&apos;è.
          </li>
        </GuideList>
        <GuideText>
          Una fase decisa mostra l&apos;esito con chi l&apos;ha deciso e quando
          (per esempio <strong>Avanti · Anna Conti · 8 dic 2026</strong>). Una
          sessione conclusa mostra quanti riscontri sono arrivati e chi manca
          (<strong>Riscontri: 1 di 2 inviati · mancano: Marco Rossi</strong>):
          Avanti si sblocca quando arrivano tutti. Chi
          non è il responsabile non vede Avanti e Stop ma la riga{" "}
          <strong>Avanti o stop li decide …, responsabile della posizione</strong>.
          Tra gli intervistatori, chi guarda la pagina compare come
          &quot;tu&quot;.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection id="informazioni-pratiche" title="Informazioni pratiche">
        <GuideText>
          RAL attesa (tariffa giornaliera per le risorse esterne), preavviso,
          disponibile dal, modalità di lavoro (Sede · Ibrido · Remoto) e luogo.
          Si raccolgono presto, di solito nella fase conoscitiva. I valori
          ufficiali li vedono e li modificano solo il responsabile e un
          amministratore, che vedono anche quanto gli intervistatori hanno
          riportato nei loro riscontri (<strong>Dai riscontri inviati</strong>,
          divisi per intervistatore). Un valore riportato non sostituisce mai
          da solo quello ufficiale: <strong>Importa</strong>, accanto al
          valore, lo copia nel campo ufficiale dopo una conferma.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection id="kanban" title="La board della posizione">
        <GuideText>
          <strong>Posizioni → tab Candidati</strong> è la board: una colonna per
          Triage, una per ogni fase e una per le Chiuse (scartate, assunte,
          ingaggiate), una card per candidatura. Sopra la board:{" "}
          <strong>Aggiungi candidato</strong>, <strong>Associa candidati</strong>{" "}
          e <strong>Modulo pubblico</strong>.
        </GuideText>
      </GuideSubsection>
    </GuideSection>
  );
}
