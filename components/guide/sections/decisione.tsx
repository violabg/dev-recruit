import {
  GuideDiagram,
  GuideList,
  GuideSection,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.decisione;

const flow = `flowchart TD
    R["<b>Riscontri della fase</b><br/>di ogni intervistatore"]:::step --> O["<b>Il responsabile li legge</b>"]:::entity
    O --> A["<b>Avanti</b><br/>solo con tutti i riscontri inviati"]:::outcome
    O --> S["<b>Stop</b><br/>motivo e nota, in qualsiasi momento"]:::danger
    A --> L{"Ultima fase?"}:::step
    L -->|No| N["<b>Fase successiva</b>"]:::step
    L -->|Sì| F["<b>Decisione finale</b><br/>esiti di tutte le fasi"]:::entity
    F --> E["<b>Assunzione · Ingaggio</b>"]:::outcome
    F --> X["<b>Non prosegue</b><br/>motivo e nota"]:::danger
    S --> C["<b>Candidatura scartata</b>"]:::danger`;

export function DecisioneSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        Le decisioni sono sempre del <strong>responsabile della posizione</strong>:
        gli intervistatori scrivono i riscontri e non decidono. Ci sono due
        momenti: <strong>avanti o stop</strong> a ogni fase e la{" "}
        <strong>decisione finale</strong>.
      </GuideText>

      <GuideDiagram chart={flow} title="Dai riscontri all'esito" />

      <GuideText>
        <strong>Avanti o stop</strong> (candidatura → fermata della fase):
      </GuideText>

      <GuideList>
        <li>
          <strong>Avanti</strong> compare quando sono inviati tutti i riscontri
          delle sessioni concluse della fase, anche di una sessione rifatta;
          senza sessione o con riscontri mancanti non si può avanzare. Prima di
          avanzare si conferma: solo un amministratore può tornare indietro.
        </li>
        <li>
          <strong>Stop</strong> si dà in qualsiasi momento della fase, con un{" "}
          <strong>motivo</strong> dall&apos;elenco e una nota facoltativa, fino a
          quando non si avanza l&apos;ultima fase. Dopo l&apos;ultima fase il
          pulsante Stop non c&apos;è: lo scarto passa dalla decisione finale.
        </li>
      </GuideList>

      <GuideText>
        <strong>Decisione finale:</strong> candidatura → fermata Decisione (
        <strong>Decisione finale</strong> nella prossima azione). Dopo
        l&apos;ultima fase avanzata la pagina mostra <strong>Esito delle fasi</strong>{" "}
        e il form per il responsabile della posizione. Il responsabile può aprire
        i riscontri inviati di ogni fase, con i punti dell&apos;esercizio dati
        da ciascun intervistatore e la loro media (solo informativa), e
        confrontare le informazioni pratiche della candidatura con le
        condizioni proposte. Chi non è il responsabile
        vede <strong>La decisione finale la registra …, responsabile della posizione</strong>;
        gli altri responsabili vedono della decisione solo esito, data e
        autore (motivo, note e condizioni economiche restano al responsabile e
        agli amministratori), mentre l&apos;intervistatore non vede esiti né
        decisione e non apre la pagina:
      </GuideText>

      <GuideList>
        <li>
          <strong>Esito:</strong> per un&apos;assunzione interna{" "}
          <strong>Assunzione</strong> o <strong>Non prosegue</strong>; per una risorsa
          esterna <strong>Ingaggio</strong> o <strong>Non prosegue</strong>.
        </li>
        <li>
          <strong>Assunzione:</strong> RAL (€) e tipo di contratto.{" "}
          <strong>Ingaggio:</strong> tariffa giornaliera (€) e durata (mesi).{" "}
          <strong>Non prosegue:</strong> motivo. Per ogni esito puoi aggiungere una nota facoltativa.
        </li>
        <li>
          <strong>Registra la decisione</strong> apre il riepilogo. Verifica
          candidato, posizione, esito e condizioni. <strong>Conferma decisione</strong>
          {" "}salva l&apos;esito, che compare
          come <strong>Decisione registrata</strong> e porta la candidatura tra
          le chiuse.
        </li>
      </GuideList>

      <GuideText>
        L&apos;app non invia email. Quando una candidatura si chiude, il
        responsabile la trova in <strong>Le mie azioni</strong> (Candidati da
        avvisare): <strong>Scrivi l&apos;email</strong> apre una bozza nel suo
        programma di posta, <strong>Segna come avvisato</strong> chiude il
        promemoria. Chi è segnato come <strong>Non ricontattare</strong> non
        compare.
      </GuideText>

      <GuideText>
        Una candidatura scartata non si riapre: per riconsiderare la
        persona si usa <strong>Aggiungi a un&apos;altra posizione</strong>.
      </GuideText>
    </GuideSection>
  );
}
