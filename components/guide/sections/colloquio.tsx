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
                modificabili cercando anche tra i dipendenti Spindox nella
                directory aziendale, aggiunti automaticamente al salvataggio).
                Pianificano, riprogrammano e annullano la
                sessione solo il responsabile della posizione o un
                Amministratore. Una fase ha al massimo una sessione attiva. La
                data non può essere già passata e i colloqui di una candidatura
                vengono uno dopo l&apos;altro: una sessione inizia dopo la fine
                (inizio più durata) delle altre sessioni della candidatura,
                anche di una fase precedente; le sessioni annullate non
                contano. Vale anche quando si riprogramma. Se un intervistatore
                ha già un&apos;altra sessione a quell&apos;ora, il form lo dice
                ma lascia pianificare. Se la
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
                <strong>Contatti e CV</strong> (CV e modulo di candidatura) e il{" "}
                <strong>Materiale della fase</strong> (checklist ed esercizio,
                uguali per tutti i candidati della fase), con{" "}
                <strong>Modifica la preparazione</strong> per chi prepara la
                fase; se la fase non ha ancora materiale compare il link{" "}
                <strong>Prepara la fase</strong>. Le domande sono divise in due sezioni:{" "}
                <strong>Per tutti i candidati di &lt;fase&gt;</strong>, le domande
                della fase, e{" "}
                <strong>Solo per &lt;candidato&gt;</strong>, che partono solo dal
                suo CV e dalle sue lacune (<strong>Genera dal CV</strong>) e si
                modificano finché la sessione è pianificata: le preparano il
                responsabile, gli intervistatori della sessione o un
                Amministratore. <strong>Genera dal CV</strong> legge CV in PDF
                o Word (.docx); se il CV manca, ha un altro formato o non
                contiene testo leggibile (una scansione) il pulsante è
                disattivato e dice perché, e le domande si scrivono a mano con{" "}
                <strong>Nuova domanda</strong>. La proposta dell&apos;AI si apre
                in anteprima (<strong>Proposta dal CV</strong>): le domande già
                presenti restano, scegli quali aggiungere e modificale prima di
                confermare; quelle uguali a una esistente sono segnate{" "}
                <strong>Già presente</strong>. <strong>Sostituisci tutte</strong>{" "}
                cancella le domande personalizzate esistenti e chiede conferma.
                Usa <strong>Salva domande</strong> nella barra in basso prima di
                iniziare: se ci sono modifiche non salvate,{" "}
                <strong>Inizia la sessione</strong> chiede se{" "}
                <strong>Salva e inizia</strong>, <strong>Scarta e inizia</strong>{" "}
                o <strong>Resta sulla pagina</strong>. Nelle breadcrumbs il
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
                <strong>Inizia la sessione</strong>,{" "}
                <strong>Apri esercizio</strong> e{" "}
                <strong>Termina la sessione</strong> sono degli intervistatori
                della sessione (il responsabile solo se è tra loro) o di un
                Amministratore. <strong>Inizia la sessione</strong> apre la
                modalità live:{" "}
                <strong>Da verificare</strong> e <strong>Da chiedere</strong>{" "}
                (<strong>Per tutti i candidati di &lt;fase&gt;</strong> e{" "}
                <strong>Solo per &lt;candidato&gt;</strong>), ogni voce con spunta
                e nota, fissate all&apos;inizio della sessione, e{" "}
                <strong>Note libere</strong>, scritte o dettate a voce con
                l&apos;icona del microfono e migliorabili con{" "}
                <strong>Riscrivi con AI</strong>, che corregge la forma senza
                cambiare il contenuto (<strong>Annulla</strong> nell&apos;avviso
                riporta il testo originale). Salvano
                da sole. Con <strong>Domanda in più</strong> gli intervistatori
                della sessione aggiungono a mano una domanda fatta in call:
                compare a tutto il panel, mentre le domande preparate non
                cambiano; durante la sessione l&apos;AI non genera domande. Prima di aprire i riscontri o terminare la sessione,
                la pagina aspetta il salvataggio. In caso di errore usa{" "}
                <strong>Riprova</strong> senza uscire. Se la fase ha un esercizio,{" "}
                <strong>Apri esercizio</strong> crea il link da incollare nella
                chat della riunione con{" "}
                <strong>Copia il link da incollare nella chat</strong>: il
                candidato risponde online durante la call, anche a voce con la
                trascrizione, e il link vale solo per quella sessione. Le
                risposte a scelta multipla si correggono da sole; per le risposte
                aperte e di codice, dopo la consegna, scegli un punteggio da 0 a 10
                oppure usa <strong>Valuta tutte con AI</strong>: una barra
                mostra a che risposta è arrivata e i risultati compaiono uno alla volta, ognuno con punti, commento, punti di
                forza e punti deboli. La proposta riempie i punti solo dove
                mancano; se li correggi resta scritto quanto proponeva
                l&apos;AI. Con il pulsante della singola risposta la valuti da
                sola o ripeti la valutazione, senza cambiare i punti già dati.
                Anche le risposte a scelta multipla mostrano la stessa scala,
                in sola lettura. In <strong>Punteggio esercizio</strong>, durante
                la call o nei riscontri, ogni intervistatore della sessione dà i
                propri punti, che si salvano da soli e
                restano modificabili fino all&apos;invio del suo riscontro. Le
                proposte dell&apos;AI si salvano nel riscontro di chi le ha
                chieste, solo dopo la consegna dell&apos;esercizio e prima
                dell&apos;invio. Punti e proposte degli altri compaiono solo dopo aver inviato il
                proprio. Il totale in centesimi esclude
                le domande senza risposta. Se l&apos;esercizio
                include una domanda <strong>Codebase</strong> (repository Git o
                archivio ZIP), viene sempre presentata al termine delle altre
                domande come seconda fase pratica con un proprio timer
                indipendente. Il link e le istruzioni arrivano al candidato solo
                quando preme <strong>Inizia fase pratica</strong>: da lì clona o
                scarica il progetto sul proprio computer. Questa fase è esclusa dalla valutazione AI e
                si valuta a mano nei riscontri.{" "}
                <strong>Termina la sessione</strong> si trova sia in Durante la
                call (porta direttamente ai Riscontri) sia nella pagina della
                sessione e nei Riscontri finché la sessione è in corso. Se il
                candidato non si presenta o la sessione salta,{" "}
                <strong>Non presentato</strong> (intervistatori della sessione,
                responsabile o Amministratore) e{" "}
                <strong>Annulla sessione</strong> (responsabile o
                Amministratore) riportano la fase a Da pianificare: la sessione resta nello
                storico e si può pianificarne un&apos;altra. Dopo un{" "}
                <strong>Non presentato</strong> la fermata della fase lo ricorda
                in alto.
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
                rivedi risposte e punti dell&apos;esercizio, rispondi a{" "}
                <strong>Com&apos;è andato l&apos;esercizio?</strong> (Positivo ·
                Parziale · Negativo · Non svolto), distinto dal punteggio, e ad{" "}
                <strong>Andresti avanti con questa persona?</strong> (Sì · Con
                dubbi · No), con il perché se vuoi. Sono
                le uniche risposte obbligatorie.{" "}
                <strong>I tuoi appunti</strong> riporta quello che hai scritto
                durante la call, da rileggere o correggere con{" "}
                <strong>Correggi</strong>; le{" "}
                <strong>Informazioni pratiche</strong> si aggiungono solo se
                sono emerse. Tutto si salva da solo. I riscontri non
                contengono nessuna decisione e diventano inviabili dopo{" "}
                <strong>Termina la sessione</strong>. Dopo <strong>Invia</strong>{" "}
                la pagina dice in alto chi manca ancora e mostra{" "}
                <strong>Il tuo riscontro</strong> da leggere, senza campi. Quando
                arrivano gli altri diventa{" "}
                <strong>Riscontri degli intervistatori</strong>: una colonna per
                persona (una sotto l&apos;altra se lo spazio è poco), con i punti
                dell&apos;esercizio di ciascuno e, se sono più di uno, la loro
                media (solo informativa). In{" "}
                <strong>Dettaglio dell&apos;esercizio</strong> ogni domanda si
                apre su risposta del candidato, punti di ciascuno e proposta
                dell&apos;AI. Le voci senza spunta restano visibili come{" "}
                <strong>Non verificato</strong> o <strong>Non fatta</strong>;
                quando tutti hanno inviato, <strong>Da chiarire</strong> conta
                quelle che nessuno ha coperto e le evidenzia; prima
                dell&apos;invio quelli degli altri non sono visibili, qualunque
                sia il tuo ruolo (anche il responsabile, se è nel panel). Chi
                non è nel panel, responsabili e amministratori, li legge man
                mano che arrivano; tutti vedono chi ha già inviato. Quando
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
