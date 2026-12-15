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
        dati della selezione (attività in sospeso, posizioni, candidature e
        sessioni) e opera direttamente sull&apos;interfaccia al posto tuo. Un
        clic fuori dal pannello lo chiude, ma la conversazione e
        l&apos;eventuale richiesta in corso restano: riaprendolo le ritrovi. Il
        cestino svuota la conversazione; se l&apos;assistente sta ancora
        lavorando chiede prima conferma, perché annulla anche la richiesta in
        corso. Le modifiche manuali non vengono allegate automaticamente ai messaggi.
        Cambiando utente la conversazione si azzera. Per passare in selezione,
        avanzare o inviare i riscontri tramite assistente devi confermare.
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
          <strong>@</strong> per citare un controllo visibile nella pagina —
          oppure premere{" "}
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
              '"Quali fasi devo ancora preparare? Aprine una per creare l\'esercizio" oppure, nella modifica di un esercizio, "Genera con AI una domanda snippet di codice su TypeScript"',
              "Filtra la libreria degli esercizi, porta alla preparazione della fase dove si crea un esercizio nuovo e, nella modifica, usa Genera domanda con AI, Rigenera domanda con AI e Genera un nuovo esercizio con AI",
            ],
            [
              <strong key="feedback">Riscontro sessione</strong>,
              '"Compila il riscontro: solido su React, da verificare SQL; preavviso 1 mese, modalità ibrida"',
              "Popola le note, le voci della checklist e le informazioni pratiche del riscontro (anche partendo da dettatura vocale) o riassume prima la preparazione della sessione",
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
          che copre più passaggi consecutivi — per esempio creare e pubblicare una
          posizione, assegnare un intervistatore a una fase, cercare un candidato per
          nome e associarlo alla posizione, passarlo in selezione, pianificare una
          sessione o aggiungere domande personalizzate a una sessione pianificata —
          l&apos;assistente cerca prima persone, posizioni e modelli di percorso nel
          sistema e, se manca un dato essenziale o un nome è ambiguo, ti fa una
          domanda breve prima di procedere.
        </GuideText>
        <GuideText>
          Appena tutto è chiaro propone una scheda con i passaggi numerati e
          risolti (segnalando eventuali avvisi come <em>Non ricontattare</em>).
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
          <strong>Annulla (N)</strong> (scorciatoia <strong>⌘Z</strong> /{" "}
          <strong>Ctrl+Z</strong> fuori dai campi di testo) torna indietro di
          una richiesta alla volta, mentre il pulsante <strong>Ripeti</strong> (
          <strong>⌘⇧Z</strong> / <strong>Ctrl+Shift+Z</strong>) riapplica il
          passo appena annullato. Le modifiche che fai tu a mano restano tue.
        </GuideText>

        <GuideCallout title="Azioni protette da conferma">
          Eliminazioni, stop di una candidatura e registrazione della decisione
          finale aprono sempre una finestra di conferma dedicata (
          <strong>Rifiuta</strong> / <strong>Conferma</strong>) prima che
          l&apos;assistente possa premere il pulsante.
        </GuideCallout>
      </GuideSubsection>
    </GuideSection>
  );
}
