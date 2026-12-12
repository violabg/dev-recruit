import {
  GuideCallout,
  GuideSection,
  GuideSubsection,
  GuideTable,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.ai;

export function AiSection() {
  return (
    <GuideSection meta={meta}>
      <GuideTable
        head={["Momento", "Cosa propone l'AI", "Cosa fa la persona"]}
        rows={[
          ["Descrizione posizione", "Testo della job description", "Modifica e salva"],
          [
            "Preparazione della fase",
            "Checklist e domande dal testo della posizione",
            "Controlla, modifica, salva la preparazione",
          ],
          [
            "Esercizio",
            "Le domande dell'esercizio, con i preset (escluso il tipo manuale Codebase)",
            "Rivede, modifica, salva",
          ],
          [
            "Triage",
            "Sintesi AI del CV: punteggio di idoneità, punti di forza e aspetti da verificare",
            "Legge e sceglie In selezione o Scarta",
          ],
          [
            "Sessione",
            "Domande personalizzate, solo dal CV e dalle sue lacune",
            "Le rivede e le modifica prima della call",
          ],
          [
            "Svolgimento dell'esercizio",
            "Valutazione delle risposte aperte e di codice (la fase Codebase è sempre manuale)",
            "La corregge a mano e scrive l'esito nei riscontri",
          ],
          [
            "Note e riscontri",
            "Trascrizione vocale della dettatura",
            "Corregge il testo prima di salvarlo",
          ],
          [
            "Assistente DevRecruit (⌘J, in dashboard)",
            "Precompilazione di form, filtri, navigazione e dettatura vocale dei comandi",
            "Mantiene o ripristina l'anteprima, annulla passo passo e conferma le azioni critiche",
          ],
          [
            "Assistente (Claude, fuori dall'app)",
            "Bozza di posizione, anteprima dell'esercizio, preparazione della fase, domande personalizzate, modulo di sessione",
            "Conferma nel riquadro dell'assistente o dalla dashboard",
          ],
        ]}
      />

      <GuideCallout title="Regola costante">
        L&apos;AI <strong>non decide mai</strong>: triage, avanti o stop e
        decisione finale sono sempre del responsabile. Nell&apos;app ogni
        proposta passa da una conferma umana e le proposte non confermate non
        compaiono nelle altre pagine. L&apos;assistente esterno (Claude con il
        plugin dev-recruit) può preparare bozze: restano in attesa finché una
        persona non le conferma.
      </GuideCallout>

      <GuideSubsection id="ai-assistente-esterno" title="L'assistente esterno">
        <GuideText>
          Oltre all&apos;AI dentro l&apos;app, un assistente esterno — Claude con
          il plugin dev-recruit, oppure VS Code Copilot — può leggere gli stessi
          dati e preparare bozze da fuori. È un canale facoltativo: l&apos;app
          resta il posto dove si conferma, si salva e si decide.
        </GuideText>

        <GuideTable
          head={["Cosa può fare", "Cosa prepara", "Cosa confermi tu"]}
          rows={[
            [
              "Leggere",
              "Le mie azioni, posizioni, candidature, sessioni, preparazioni delle fasi",
              "Niente: la lettura non modifica nulla",
            ],
            [
              "Posizione",
              "Una bozza o il modulo precompilato con i campi della posizione",
              "Pubblica la posizione, dal riquadro o dalla pagina",
            ],
            [
              "Esercizio",
              "I parametri di generazione e l'anteprima delle domande, per una fase",
              "Salva l'esercizio dal riquadro",
            ],
            [
              "Preparazione della fase",
              "Una proposta di checklist, domande e intervistatori",
              "Salva la preparazione, dal riquadro o dalla pagina della fase",
            ],
            [
              "Sessione",
              "Il modulo di pianificazione precompilato con data, durata e intervistatori; domande personalizzate dal CV",
              "Pianifica, dal riquadro o dalla pagina; salva le domande",
            ],
          ]}
        />

        <GuideText>
          L&apos;assistente risponde in base a chi lo usa: un intervistatore
          riceve le proprie code e solo il materiale che l&apos;indipendenza
          consente (non vede stato o esito della candidatura). Una proposta di
          sessione non invia email: crea la sessione solo dopo la tua conferma.
        </GuideText>

        <GuideCallout title="Cosa resta nella dashboard">
          Triage, avanti o stop, decisione finale, eliminazioni e messaggi ai
          candidati si fanno solo nell&apos;app. L&apos;assistente non può
          confermare le proprie bozze da solo: il pulsante lo premi tu.
        </GuideCallout>
      </GuideSubsection>
    </GuideSection>
  );
}
