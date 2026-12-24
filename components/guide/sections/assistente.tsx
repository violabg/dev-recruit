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
        <strong>Ctrl+J</strong>). Apre un pannello laterale da cui
        l&apos;assistente legge i controlli visibili, consulta in sola lettura i
        dati della selezione (attività in sospeso, posizioni, preparazioni di
        fase, candidature, candidati, sessioni attive e storiche, stato dei
        riscontri, esercizi, preset e motivi) e opera direttamente
        sull&apos;interfaccia al posto tuo. Un clic fuori dal pannello lo
        chiude, ma la conversazione e l&apos;eventuale richiesta in corso
        restano: riaprendolo le ritrovi. Il cestino svuota la conversazione; se
        l&apos;assistente sta ancora lavorando chiede prima conferma, perché
        annulla anche la richiesta in corso. Le modifiche manuali che fai sui
        controlli della pagina tra un turno e l&apos;altro vengono segnalate
        automaticamente al messaggio successivo, così l&apos;assistente resta
        allineato. Per passare in selezione, avanzare, chiudere una posizione,
        terminare una sessione o inviare i riscontri tramite assistente devi
        sempre confermare.
      </GuideText>

      <GuideSubsection
        id="assistente-come-si-usa"
        title="Prompt rapidi, testo o dettatura a voce"
      >
        <GuideText>
          Quando la conversazione è vuota il pannello propone{" "}
          <strong>suggerimenti rapidi contestuali</strong> calibrati sui
          controlli disponibili nella pagina aperta; lo stesso avviene dopo ogni
          risposta e subito quando cambi pagina (per esempio seguendo un link o
          dopo una navigazione eseguita dall&apos;assistente), con fino a tre{" "}
          <strong>prossimi passi</strong> basati sui dati appena letti e sulle
          azioni disponibili in quel punto. I suggerimenti con bordo continuo si
          avviano subito al clic; quelli con bordo tratteggiato e icona matita
          contengono segnaposto tra parentesi quadre e vengono inseriti nel
          campo messaggio già pronti da personalizzare prima dell&apos;invio. In
          alternativa puoi scrivere nel riquadro in basso — digitando{" "}
          <strong>/</strong> all&apos;inizio per i comandi rapidi o{" "}
          <strong>@</strong> per citare un controllo visibile nella pagina come
          etichetta rimovibile — oppure premere{" "}
          l&apos;icona del <strong>microfono</strong> per parlare (l&apos;icona
          di stop la ferma): la voce viene
          trascritta in testo, così puoi controllarla prima di spedirla con{" "}
          <strong>Invio</strong> o <strong>Invia</strong>. Durante
          l&apos;esecuzione i <strong>badge</strong> mostrano ogni passaggio
          (lettura pagina, consultazione dati, anteprima suggerimenti, azione UI
          o navigazione) con accanto cosa ha chiesto (per esempio i filtri
          della ricerca o i campi da compilare): un clic sul <strong>badge</strong>{" "}
          mostra il risultato, e un <strong>badge</strong> rosso segnala un
          passaggio non riuscito con il motivo. <strong>Ferma</strong>{" "}
          interrompe la richiesta in qualsiasi momento. Sotto ogni risposta
          compare il modello AI che l&apos;ha prodotta; se è un modello di
          riserva, la riga è evidenziata e dice perché il modello principale
          non era disponibile. Quando il modello lo fornisce, il blocco{" "}
          <strong>Ragionamento</strong> mostra cosa sta pensando l&apos;assistente:
          resta aperto durante l&apos;elaborazione e si chiude da solo a
          risposta pronta, ma puoi riaprirlo con un clic.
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
              '"Cosa devo fare oggi?" oppure "Apri la posizione Backend" o "Quali sessioni ho in programma?"',
              "Interroga in sola lettura code, posizioni, preparazioni, candidature, candidati, sessioni (attive e passate), stato riscontri, esercizi e preset (rispettando la regola di indipendenza e senza mai esporre email, punteggi numerici o link CV grezzi) e naviga direttamente alla scheda richiesta",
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
              '"Quali fasi devo ancora preparare? Aprine una per creare l\'esercizio" oppure, nella modifica di un esercizio, "Genera con AI una domanda snippet di codice su TypeScript"',
              "Filtra la libreria degli esercizi, porta alla preparazione della fase dove si crea un esercizio nuovo e, nella modifica, usa Genera domanda con AI, Rigenera domanda con AI e Genera un nuovo esercizio con AI",
            ],
            [
              <strong key="feedback">Riscontro sessione</strong>,
              '"Compila il riscontro: solido su React, da verificare SQL; preavviso 1 mese, modalità ibrida"',
              "Scrive note, voci della checklist e informazioni pratiche direttamente nella bozza del riscontro, che si salva da sola (anche partendo da dettatura vocale), o riassume prima la preparazione della sessione. Il parere, l'esito dell'esercizio e i punti li compila solo se glieli dici tu",
            ],
            [
              <strong key="fase">Preparazione della fase</strong>,
              '"Modifica la preparazione di questa fase: aggiungi una voce sui test automatici"',
              "Apre la modifica, compila checklist, domande e intervistatori in anteprima e, se lo chiedi, salva la preparazione",
            ],
            [
              <strong key="candidatura">Candidatura</strong>,
              '"Qual è il prossimo passo per questa candidatura?" oppure "Ho avvisato il candidato: segnalo come avvisato"',
              "Riassume il percorso, dice chi ha già inviato i riscontri (senza mostrarti quelli dei colleghi finché non invii il tuo), se il candidato va ancora avvisato e se c'è un nuovo CV da guardare: fino alla tua scelta legge quello attuale",
            ],
            [
              <strong key="decisione">Decisione finale</strong>,
              '"Riassumi i riscontri della candidatura" oppure "Precompila la decisione finale in anteprima"',
              "Riepiloga la candidatura e imposta esito e dettagli del modulo; la conferma definitiva richiede comunque la tua approvazione esplicita",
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
        id="assistente-piani"
        title="Piani operativi multi-passaggio"
      >
        <GuideText>
          Quando descrivi (a testo o con il <strong>microfono</strong>) un&apos;attività
          che copre più passaggi consecutivi — per esempio creare, aggiornare,
          pubblicare, chiudere o riaprire una posizione, aggiungere o rinominare
          fasi, preparare una fase con checklist, domande e intervistatori,
          creare o aggiornare un candidato, associarlo a una posizione aperta,
          passarlo in selezione, aggiornare le informazioni pratiche, segnare un
          candidato come avvisato, pianificare
          o riprogrammare una sessione (ciò che non chiedi di cambiare resta
          com&apos;è), aggiungere domande personalizzate, o
          creare preset e dati di riferimento — l&apos;assistente cerca prima
          persone, posizioni e modelli di percorso nel sistema e, se manca un
          dato essenziale o un nome è ambiguo, ti fa una domanda breve prima di
          procedere.
        </GuideText>
        <GuideText>
          Appena tutto è chiaro propone una scheda con i passaggi numerati e
          risolti, con gli eventuali avvisi: <em>Non ricontattare</em>, oppure un
          intervistatore che a quell&apos;ora ha già un&apos;altra sessione. Puoi
          pianificare lo stesso.
          Nessuna modifica viene salvata finché non premi{" "}
          <strong>Avvia piano</strong> (esegue tutti i passaggi in sequenza e apre
          il risultato) oppure <strong>Un passo</strong> (esegue un solo passaggio
          alla volta). Se un passaggio incontra un errore o premi{" "}
          <strong>Ferma</strong>, i passaggi già completati restano salvati e puoi
          riprendere in seguito. Le azioni definitive (<em>Scarta</em>,{" "}
          <em>Stop</em>, <em>Decisione finale</em>, invio dei <em>Riscontri</em>)
          non entrano mai in un piano automatico.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection
        id="assistente-anteprima-annulla"
        title="Anteprima, Annulla AI selettivo e conferme"
      >
        <GuideText>
          Quando l&apos;assistente propone valori su uno o più campi, li applica
          in modalità <strong>Anteprima AI</strong> evidenziando i controlli
          toccati con un bordo blu. Dalla fascia in alto del pannello puoi
          scegliere <strong>Mantieni</strong> per confermare,{" "}
          <strong>Ripristina</strong> / <strong>Ripristina ultima</strong> per
          annullare solo l&apos;ultima richiesta, oppure{" "}
          <strong>Ripristina tutte</strong> se hai accumulato più proposte. Nel
          riscontro e nella sessione live, che si salvano da soli, la fascia dice{" "}
          <strong>Compilato dall&apos;AI, già nella bozza</strong>: puoi sempre
          ripristinare, e l&apos;invio resta tuo.
        </GuideText>
        <GuideText>
          Nell&apos;intestazione del pannello il pulsante{" "}
          <strong>Annulla AI (N)</strong> (scorciatoia <strong>⌘Z</strong> /{" "}
          <strong>Ctrl+Z</strong> fuori dai campi di testo) annulla in modo
          selettivo solo le modifiche fatte dall&apos;assistente e preserva le
          modifiche che hai fatto tu a mano dopo; passando sul pulsante il{" "}
          <strong>tooltip</strong> mostra il riepilogo delle ultime azioni AI.
        </GuideText>

        <GuideCallout title="Azioni protette da conferma">
          Eliminazioni, chiusura di una posizione, termine di una sessione in
          corso, stop di una candidatura e registrazione della decisione finale
          aprono sempre una finestra di conferma dedicata (
          <strong>Rifiuta</strong> / <strong>Conferma</strong>) prima che
          l&apos;assistente possa premere il pulsante.
        </GuideCallout>
      </GuideSubsection>
    </GuideSection>
  );
}
