import { AppMap } from "@/components/guide/app-map";
import {
  GuideSection,
  GuideSubsection,
  GuideTable,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.mappa;

export function MappaSection() {
  return (
    <GuideSection meta={meta}>
      <AppMap />

      <GuideSubsection id="mappa-menu" title="Cosa trovo in ogni voce">
        <GuideTable
          head={["Voce di menu", "A cosa serve", "Cosa ci trovi dentro"]}
          rows={[
            [
              <strong key="1">Le mie azioni</strong>,
              "La homepage operativa: cosa aspetta te",
              "Il responsabile trova CV da valutare, fasi pronte per avanti o stop, candidati senza sessione, fasi da preparare, decisioni finali (e sessioni in arrivo o riscontri da scrivere quando partecipa a una sessione). L'intervistatore trova fasi da preparare (solo quelle di cui è intervistatore predefinito), sessioni in arrivo, riscontri da scrivere",
            ],
            [
              <strong key="2">Posizioni</strong>,
              "Preparare l'offerta e seguirla",
              "Il percorso delle fasi in alto, poi i tab Candidati · Percorso · Dettagli (l'intervistatore apre direttamente Percorso e Dettagli)",
            ],
            [
              <strong key="3">Candidati</strong>,
              "Anagrafica della persona (solo responsabile)",
              'Dati, CV, flag "Non ricontattare", elenco delle sue candidature',
            ],
            [
              <strong key="4">Agenda</strong>,
              "Le sessioni in calendario",
              'Sessioni pianificate e in corso per giorno; quelle con l\'orario passato e mai iniziate stanno per prime, in Da chiudere. Il responsabile le vede tutte, può filtrare con "Solo i miei" e in alto trova Da pianificare, le candidature delle sue posizioni ferme a una fase senza sessione. L\'intervistatore vede solo le sessioni in cui è indicato',
            ],
            [
              <strong key="5">Esercizi</strong>,
              "La libreria degli esercizi",
              "Gli esercizi delle fasi, con le loro domande e la generazione AI",
            ],
            [
              <strong key="6">Preset</strong>,
              "Modelli di generazione",
              "Parametri per la generazione delle domande degli esercizi",
            ],
            [
              <strong key="7">Dati di riferimento</strong>,
              "Gli elenchi dei moduli",
              "Linguaggi, framework, strumenti, soft skills, tipi di contratto, livelli di esperienza",
            ],
          ]}
        />
        <GuideText>
          Esercizi, Preset e Dati di riferimento stanno nel gruppo{" "}
          <strong>Libreria</strong> della <strong>sidebar</strong>, per il responsabile. Chi intervista vede solo Esercizi in questo gruppo. Dal form dell&apos;esercizio, il
          pannello dei preset AI ha il link <strong>Gestisci preset</strong>;
          dal form della posizione c&apos;è{" "}
          <strong>Gestisci dati di riferimento</strong>. Tutti creano nuovi
          preset e aggiungono dati di riferimento; modificarli, riordinarli ed
          eliminarli, come eliminare definitivamente un esercizio, spetta a un
          Amministratore. Una voce uguale a una già presente (maiuscole, spazi
          e punteggiatura a parte: C, C++ e C# restano diverse) non si
          aggiunge; un altro nome della stessa cosa (JS per JavaScript) o una
          grafia molto simile chiede conferma prima di aggiungerla. Modificare
          una domanda usata anche da altri esercizi ne crea una copia per
          questo esercizio: gli altri tengono la loro.
        </GuideText>
      </GuideSubsection>

      <GuideSubsection id="mappa-pagina" title="Come si legge una pagina">
        <GuideText>
          In alto, nella fascia bianca, il segno Spindox nel colore della sezione
          (lo stesso dell&apos;icona nella <strong>sidebar</strong>) con il
          nome del gruppo (nella pagina principale) o della sezione (nelle
          pagine interne); una riga sottile dello stesso colore chiude la
          fascia in basso. Seguono il
          titolo, il contesto (per esempio il nome del candidato e la
          posizione) e i pulsanti. I <strong>breadcrumbs</strong> riportano i
          nomi reali (Posizioni / Senior Frontend Developer / Percorso) e sono
          la navigazione all&apos;indietro: non c&apos;è freccia indietro. Ogni
          pagina ha <strong>un solo pulsante blu</strong>, il prossimo passo;
          gli altri sono outline. La pagina della candidatura è una{" "}
          <strong>storia di fermate</strong>: le concluse sono una riga con
          esito e &quot;Apri&quot;, quella corrente è aperta con l&apos;unico
          pulsante blu, le future sono tratteggiate con la condizione che le
          sblocca.
        </GuideText>
        <GuideText>
          Nella barra in alto, accanto al pulsante della <strong>sidebar</strong>{" "}
          (scorciatoia <strong>⌘B</strong> / <strong>Ctrl+B</strong>), trovi{" "}
          <strong>Cerca…</strong> (scorciatoia <strong>⌘K</strong> /{" "}
          <strong>Ctrl+K</strong>): apre la ricerca rapida per raggiungere
          direttamente posizioni, candidati, sessioni in programma, voci di
          menu, azioni rapide, cambio tema ed elenco delle scorciatoie da
          tastiera attive.
        </GuideText>
      </GuideSubsection>
    </GuideSection>
  );
}
