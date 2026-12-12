import {
  GuideDiagram,
  GuideSection,
  GuideSteps,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.colloquio;

const flow = `sequenceDiagram
    autonumber
    participant R as Responsabile
    participant S as Sessione
    participant I as Intervistatori
    participant C as Candidato
    participant D as Avanti o stop
    R->>S: Pianifica sessione
    I->>S: Prima della call: materiale della fase
    I->>S: Inizia la sessione
    I->>C: Apri esercizio, link nella chat
    C->>S: Risponde online
    I->>S: Termina la sessione
    I->>S: Scrivi i riscontri e Invia
    S->>D: Tutti i riscontri inviati
    R->>D: Avanti o stop`;

export function ColloquioSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        <strong>Dove:</strong> candidatura → fermata della fase →{" "}
        <strong>Pianifica sessione</strong>. Ogni fase ha una{" "}
        <strong>sessione</strong> dal vivo (su Teams o simili) con uno o più
        intervistatori, tutti alla pari. La pagina della sessione ha in alto i
        passi <strong>Prima della call → Durante la call → Riscontri</strong>:
        ogni passo è un link.
      </GuideText>

      <GuideDiagram chart={flow} title="Il ciclo della sessione" />

      <GuideSteps
        steps={[
          {
            title: "Pianificazione",
            body: (
              <>
                <strong>Data e ora</strong>, <strong>Durata (minuti)</strong>,{" "}
                <strong>Link della riunione</strong> e{" "}
                <strong>Intervistatori</strong> (quelli predefiniti della fase,
                modificabili). Una fase ha al massimo una sessione attiva. Se la
                fase non è preparata compare l&apos;avviso con il link{" "}
                <strong>Prepara la fase</strong>, senza bloccare. La sessione si
                può riprogrammare con <strong>Riprogramma la sessione</strong>.
                L&apos;app <strong>non invia email</strong>: mostra un riepilogo
                copiabile e un file .ics da condividere. Le sessioni compaiono
                in Agenda e in Le mie azioni degli intervistatori. La pagina
                della sessione e l&apos;Agenda mostrano gli intervistatori e il
                responsabile della posizione, con &quot;tu&quot; dove sei tu.
              </>
            ),
          },
          {
            title: "Prima della call",
            body: (
              <>
                La pagina della sessione mostra <strong>Quando e con chi</strong>,
                il <strong>Candidato</strong> (CV e modulo di candidatura) e il{" "}
                <strong>Materiale della fase</strong> (checklist ed esercizio,
                uguali per tutti i candidati della fase), con{" "}
                <strong>Modifica la preparazione</strong> per chi prepara la
                fase; se la fase non ha ancora materiale compare il link{" "}
                <strong>Prepara la fase</strong>. Le domande sono divise in due sezioni:{" "}
                <strong>Per tutti i candidati di &lt;fase&gt;</strong>, le domande
                della fase, che si cambiano con{" "}
                <strong>Modifica nella fase</strong>, e{" "}
                <strong>Solo per &lt;candidato&gt;</strong>, che partono solo dal
                suo CV e dalle sue lacune (<strong>Genera dal CV</strong>) e si
                modificano finché la sessione è pianificata. Usa <strong>Salva domande</strong> nella barra in basso prima di iniziare. Nelle breadcrumbs il
                nome della fase apre la sua preparazione. Non mostra i riscontri delle fasi
                precedenti, le decisioni, i motivi, la nota del triage né le
                informazioni pratiche già registrate. C&apos;è il promemoria
                legale fisso sulle domande vietate.
              </>
            ),
          },
          {
            title: "Durante la call",
            body: (
              <>
                <strong>Inizia la sessione</strong> apre la modalità live:{" "}
                <strong>Checklist e note</strong> e <strong>Domande</strong>{" "}
                (<strong>Per tutti i candidati di &lt;fase&gt;</strong> e{" "}
                <strong>Solo per &lt;candidato&gt;</strong>), ogni voce con spunta
                e nota, fissate all&apos;inizio della sessione, e{" "}
                <strong>Note libere</strong>, scritte o dettate a voce. Salvano
                da sole. Prima di aprire i riscontri o terminare la sessione,
                la pagina aspetta il salvataggio. In caso di errore usa{" "}
                <strong>Riprova</strong> senza uscire. Se la fase ha un esercizio,{" "}
                <strong>Apri esercizio</strong> crea il link da incollare nella
                chat della riunione con{" "}
                <strong>Copia il link da incollare nella chat</strong>: il
                candidato risponde online durante la call, anche a voce con la
                trascrizione, e il link vale solo per quella sessione. Le
                risposte a scelta multipla si correggono da sole; per le risposte
                aperte e di codice, dopo la consegna, scegli un punteggio da 0 a 10
                oppure usa <strong>Valuta con AI</strong> e controlla la proposta.
                Anche le risposte a scelta multipla mostrano la stessa scala,
                in sola lettura. In <strong>Punteggio esercizio</strong>, durante
                la call o nei riscontri, usa <strong>Completa la valutazione</strong>
                prima di lasciare la pagina. Si attiva quando tutte le risposte
                hanno un voto. Il totale in centesimi esclude le domande senza risposta. Se l&apos;esercizio
                include una domanda <strong>Codebase</strong> (repository Git o
                archivio ZIP), viene sempre presentata al termine delle altre
                domande come seconda fase pratica con un proprio timer
                indipendente, così il candidato clona o scarica il progetto sul
                proprio computer; questa fase è esclusa dalla valutazione AI e
                si valuta a mano nei riscontri.{" "}
                <strong>Termina la sessione</strong> si trova sia in Durante la
                call (porta direttamente ai Riscontri) sia nella pagina della
                sessione e nei Riscontri finché la sessione è in corso. Se il
                candidato non si presenta o la sessione salta,{" "}
                <strong>Non presentato</strong> e <strong>Annulla sessione</strong>{" "}
                riportano la fase a Da pianificare: la sessione resta nello
                storico e si può pianificarne un&apos;altra.
              </>
            ),
          },
          {
            title: "Riscontri",
            body: (
              <>
                Dopo la sessione ogni intervistatore usa{" "}
                <strong>Scrivi i riscontri</strong> (che diventa{" "}
                <strong>Vedi i riscontri</strong> dopo l&apos;invio):{" "}
                <strong>Il tuo riscontro</strong> raccoglie il giudizio personale,
                distinto dal punteggio dell’esercizio. <strong>Salva bozza</strong>
                e <strong>Invia</strong> restano visibili in basso e riguardano
                solo i riscontri. Se hai assegnato punti senza completare la
                valutazione, l’app chiede conferma prima di inviare senza salvarli.
                Puoi rivedere <strong>Checklist e note</strong>,
                <strong> Domande</strong>{" "}
                (raggruppate per fase e per candidato), <strong>Note</strong>,{" "}
                <strong>Esito dell&apos;esercizio</strong> (Positivo · Parziale
                · Negativo · Non svolto) e, se sono emerse, le{" "}
                <strong>Informazioni pratiche</strong>. I riscontri non
                contengono nessuna decisione e diventano inviabili dopo{" "}
                <strong>Termina la sessione</strong>. Dopo <strong>Invia</strong>{" "}
                si vede <strong>Il tuo riscontro</strong>, chi manca ancora tra
                gli intervistatori e i{" "}
                <strong>Riscontri degli altri intervistatori</strong>; prima
                dell&apos;invio quelli degli altri non sono visibili. Quando
                tutti hanno inviato, la fase è <strong>In attesa</strong> e il
                responsabile può dare Avanti o Stop.
              </>
            ),
          },
        ]}
      />
    </GuideSection>
  );
}
