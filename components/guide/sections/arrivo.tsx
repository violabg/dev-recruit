import {
  GuideDiagram,
  GuideFigure,
  GuideList,
  GuideSection,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.arrivo;

const flow = `flowchart LR
    subgraph Esterno["Lato candidato"]
        F["<b>Form pubblico</b><br/>/recruiting"]:::step --> CV["<b>Carica il CV</b>"]:::step
        L["<b>Link di una posizione</b><br/>/recruiting/positions/…"]:::step --> CV
    end
    subgraph Interno["Lato responsabile"]
        N["<b>Nuovo candidato</b><br/>/dashboard/candidates/new"]:::step
        P["<b>Dalla posizione</b><br/>tab Candidati"]:::step
        A2["<b>Da un'altra posizione</b><br/>candidatura scartata"]:::step
        AP["<b>Candidatura creata</b><br/>stato: Triage"]:::entity
    end
    CV --> AP
    N --> AP
    P --> AP
    A2 --> AP
    AP --> LIST["<b>Visibile</b><br/>board della posizione e Le mie azioni del responsabile"]:::outcome`;

export function ArrivoSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        <strong>Cinque modi per creare una candidatura:</strong>
      </GuideText>

      <GuideDiagram chart={flow} title="Come arriva una candidatura" />

      <GuideList>
        <li>
          <strong>Form pubblico</strong> (/recruiting): il candidato apre le
          posizioni aperte per leggerne i dettagli, aggiunge con{" "}
          <strong>Candidati per questa posizione</strong> una o più posizioni,
          poi con <strong>Continua</strong> inserisce i dati e carica il CV.
          <strong> Aggiungi altre posizioni</strong> conserva i dati e il file nella pagina.
          La sintesi AI richiede un PDF con testo selezionabile. I documenti Word
          si leggono manualmente. Si
          crea una candidatura per ogni posizione. Se l&apos;email esiste già,
          l&apos;applicazione <strong>aggancia le candidature al candidato
          esistente</strong> e conserva il CV già presente. Il file appena inviato
          resta una proposta: compare in <strong>Le mie azioni</strong> (Nuovi CV
          ricevuti), sulla candidatura e sul profilo, e il responsabile sceglie{" "}
          <strong>Usa questo</strong> o <strong>Scarta</strong>. Se cambia il CV, in triage si può generare una nuova sintesi. Se è già candidato a una
          posizione, non crea duplicati. La risposta mostrata è identica in
          tutti i casi.
        </li>
        <li>
          <strong>Link di una posizione</strong> (/recruiting/positions/…): dalla
          pagina di una posizione aperta, <strong>Copia link candidatura</strong>{" "}
          copia un link da condividere, per esempio in un annuncio. La pagina
          mostra i dettagli di quella sola posizione e il form, senza poterne
          scegliere altre. Se la posizione è chiusa, la pagina dice che non
          accetta più candidature; se è in bozza o non esiste, risponde{" "}
          <strong>Posizione non trovata</strong>.
        </li>
        <li>
          <strong>Da dashboard</strong> (Candidati → Nuovo candidato): il
          responsabile inserisce i dati, carica il CV e sceglie una o più
          posizioni. Nella lista ogni posizione mostra la propria fase. Si crea una candidatura per ogni posizione. Dal profilo di
          un candidato già presente si può anche usare{" "}
          <strong>Associa a una posizione</strong>.
        </li>
        <li>
          <strong>Dalla posizione</strong> (Posizioni → la posizione → tab
          Candidati, solo se la posizione è aperta):{" "}
          <strong>Aggiungi candidato</strong> apre il form del nuovo candidato
          con la posizione già scelta; <strong>Associa candidati</strong> apre
          un dropdown dei candidati già presenti, con ricerca e filtri (altra
          posizione, fase, nascondi non contattabili) per trovare i più adatti.
          chi è già candidato per quella posizione non si può aggiungere di
          nuovo. Il flag <strong>Non ricontattare</strong> del candidato resta
          visibile come avviso.
        </li>
        <li>
          <strong>Da un&apos;altra posizione</strong>: da una candidatura
          scartata, <strong>Aggiungi a un&apos;altra posizione</strong> crea una
          nuova candidatura per la stessa persona su una posizione aperta; parte
          dal triage e la vecchia resta, con il suo motivo.
        </li>
      </GuideList>

      <GuideText>
        La candidatura nasce in <strong>Triage</strong>: il responsabile legge
        CV e modulo e sceglie <strong>In selezione</strong> o{" "}
        <strong>Scarta</strong> (con un motivo). Da lì in poi segue le fasi del
        percorso della posizione (vedi il percorso C).
      </GuideText>

      <GuideText>
        Il triage compare in <strong>Le mie azioni</strong> (CV da valutare)
        solo del responsabile della posizione. Chi aggiunge un candidato a una
        posizione di un altro responsabile vede nel messaggio di conferma a chi
        spetta il triage: nelle sue azioni la candidatura non compare.
      </GuideText>

      <GuideFigure
        src="/guida/13-form-pubblico.png"
        alt="Primo passo del form pubblico di candidatura: le posizioni aperte da scegliere"
        caption="Il form che vede il candidato"
        width={1440}
        height={1000}
      />
    </GuideSection>
  );
}
