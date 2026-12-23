import {
  GuideSection,
  GuideTable,
  GuideText,
} from "@/components/guide/guide-blocks";
import { GuideFlow } from "@/components/guide/guide-flow";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.concetto;

export function ConcettoSection() {
  return (
    <GuideSection meta={meta}>
      <GuideText>
        L&apos;applicazione porta una <strong>posizione aperta</strong> a una{" "}
        <strong>decisione di assunzione</strong> attraverso un{" "}
        <strong>percorso a fasi</strong>: per ogni candidatura c&apos;è un
        triage, poi una sessione dal vivo per ogni fase, i riscontri di chi ha
        condotto la sessione e, alla fine di ogni fase, la scelta del
        responsabile di andare avanti o fermarsi. Ogni schermata dice qual è il
        prossimo passo.
      </GuideText>

      <GuideFlow
        title="Dalla posizione all'esito"
        stages={[
          [
            {
              title: "Posizione",
              detail: "percorso di fasi, preparazione di ogni fase",
              tone: "entity",
            },
          ],
          [
            {
              title: "Candidatura",
              detail: "una per candidato × posizione",
              tone: "entity",
            },
          ],
          [{ title: "Triage", detail: "in selezione o scartato", tone: "step" }],
          [
            {
              title: "Fasi",
              detail: "sessione, riscontri, avanti o stop",
              tone: "step",
            },
          ],
          [
            {
              title: "Decisione finale",
              detail: "dopo l'ultima fase",
              tone: "entity",
            },
          ],
          [
            {
              title: "Esito",
              detail: "Assunzione · Ingaggio · Non prosegue",
              tone: "outcome",
            },
          ],
        ]}
      />

      <GuideTable
        head={["Entità", "In una frase", "Dove si gestisce"]}
        rows={[
          [
            <strong key="p">Posizione</strong>,
            "L'offerta di lavoro: dettagli, percorso di fasi e preparazione di ogni fase",
            <code key="ph">/dashboard/positions</code>,
          ],
          [
            <strong key="c">Candidatura</strong>,
            "Il percorso di una persona per una posizione: triage, fasi, decisione finale",
            <span key="ch">
              dalla posizione (tab Candidati) o da <code>/dashboard/candidates</code>
            </span>,
          ],
          [
            <strong key="e">Esercizio</strong>,
            "Le domande che il candidato svolge online durante la sessione di una fase",
            <code key="eh">/dashboard/exercises</code>,
          ],
        ]}
      />

      <GuideTable
        head={["Chi", "Cosa fa nel flusso"]}
        rows={[
          [
            <strong key="r">Responsabile della posizione</strong>,
            "Crea la posizione, fa il triage, pianifica le sessioni, legge i riscontri, decide avanti o stop e registra la decisione finale",
          ],
          [
            <strong key="i">Intervistatore</strong>,
            "Prepara le fasi di cui è intervistatore predefinito (checklist, domande, esercizio), conduce la sessione di una fase, da solo o con altri, e scrive i propri riscontri. Non decide",
          ],
          [
            <strong key="k">Candidato</strong>,
            "Si candida dal modulo pubblico; durante la sessione apre il link dell'esercizio, se la fase ne ha uno",
          ],
        ]}
      />

      <GuideText>
        La stessa persona può avere <strong>più candidature</strong>, una per
        posizione, ognuna con il suo percorso.
      </GuideText>
    </GuideSection>
  );
}
