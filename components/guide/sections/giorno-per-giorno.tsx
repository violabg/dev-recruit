import {
  GuideDiagram,
  GuideSection,
  GuideTable,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION["giorno-per-giorno"];

const flow = `flowchart TD
    A["<b>Le mie azioni</b><br/>cosa aspetta me"]:::entity --> B{"Tipo di lavoro"}:::step
    B -->|CV da valutare| C["<b>Triage</b><br/>in selezione o scarta"]:::step
    B -->|Senza sessione| D["<b>Pianifica sessione</b>"]:::step
    B -->|Fase da preparare| E["<b>Checklist · Intervistatori</b>"]:::step
    B -->|Riscontri da scrivere| G["<b>Scrivi i riscontri</b>"]:::step
    B -->|Sessioni in arrivo| F["<b>Apri la sessione</b>"]:::step
    B -->|In attesa di riscontri| J["<b>Vedi chi manca</b>"]:::step
    B -->|Pronte per avanti/stop| H["<b>Avanti o stop</b>"]:::step
    B -->|Decisioni finali| I["<b>Decidi</b>"]:::outcome
    B -->|Candidati da avvisare| K["<b>Scrivi l'esito</b>"]:::step
    B -->|Nuovi CV ricevuti| L["<b>Usa o scarta il CV</b>"]:::step
    C --> D
    D --> F
    F --> G
    G --> H
    H --> I
    I --> K`;

export function GiornoPerGiornoSection() {
  return (
    <GuideSection meta={meta}>
      <GuideDiagram chart={flow} title="Le code di Le mie azioni" />

      <GuideText>
        <strong>Da dove partire, e per cosa:</strong>
      </GuideText>

      <GuideTable
        head={["Se devo…", "Parto da", "Poi"]}
        rows={[
          [
            "Sapere cosa fare adesso",
            <strong key="a">Le mie azioni</strong>,
            "Ogni riga porta all'azione",
          ],
          [
            "Vedere una posizione e le sue candidature",
            <strong key="b">Posizioni → Candidati</strong>,
            "Board per fase; ogni card dice a chi tocca, \"Tocca a te\" se aspetta te",
          ],
          [
            "Preparare una fase",
            <strong key="c">Posizioni → Percorso</strong>,
            "Prepara la fase: checklist, domande, intervistatori, esercizio. Si apre anche dalla pagina della sessione, con Modifica la preparazione o Prepara la fase",
          ],
          [
            "Gestire la giornata di sessioni",
            <strong key="d">Agenda</strong>,
            'Apri la sessione; "Solo i miei" per il responsabile',
          ],
          [
            "Consultare o modificare gli esercizi",
            <strong key="e">Libreria → Esercizi</strong>,
            "Gli esercizi si creano dalla preparazione della fase (Posizioni → Percorso)",
          ],
        ]}
      />

      <GuideText>
        In <strong>Le mie azioni</strong> ogni coda è una fermata, con le righe
        e il pulsante dell&apos;azione; in alto i numeri di ogni coda (un clic
        porta alla coda). Il primo pulsante è l&apos;unico blu della pagina. Una
        coda vuota è una riga verde. Il <strong>responsabile</strong> trova: CV
        da valutare, Pronte per avanti/stop, Senza sessione, Fasi da preparare,
        Decisioni finali, più <strong>In attesa di riscontri</strong> (quando
        una sessione conclusa sulle sue posizioni aspetta ancora il riscontro
        di uno o più intervistatori), <strong>Riscontri da scrivere</strong> e{" "}
        <strong>Sessioni in arrivo</strong> quando partecipa a una sessione
        come intervistatore, <strong>Candidati da avvisare</strong> (candidature
        chiuse il cui candidato non sa ancora l&apos;esito) e{" "}
        <strong>Nuovi CV ricevuti</strong> (chi si è ricandidato con un altro
        CV) quando ce ne sono, e in cima gli eventuali avvisi di{" "}
        <strong>Correzioni dell&apos;amministratore</strong> sulle sue
        candidature finché non li segna con <strong>Visto</strong>.
        L&apos;<strong>intervistatore</strong> trova: Fasi
        da preparare (solo quelle di cui è intervistatore predefinito), Riscontri da scrivere e Sessioni
        in arrivo (tutti i suoi colloqui in corso e pianificati, dai più vicini
        in poi).
      </GuideText>
    </GuideSection>
  );
}
